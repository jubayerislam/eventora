/**
 * B5 demand forecast + B8 owner insights assistant.
 *
 *   SQL (Prisma) → numbers (bookings, revenue, cancellations, occupancy, ratings)
 *     → B5 forecast (forecastMath.ts) + B4 open price suggestions (pricing.service.ts)
 *     → text: template (insightsTemplate.ts) or, if an LLM provider is registered, the LLM rewrites the same
 *       numbers (zod-validated, one retry, template fallback). Logged to AiLog (agent "insights").
 *   Questions ("Which event earned the most last month?") are matched to a fixed set of intents and answered
 *   from the asking owner's own data only.
 *   Weekly report: every Monday 09:00 (Asia/Dhaka) the summary is e-mailed to every approved owner.
 */
import { z } from "zod";
import { PriceSuggestionStatus, ReviewStatus } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { envVars } from "../../config/env.js";
import { roundMoney } from "../../utils/money.js";
import { sendEmail } from "../../utils/email.js";
import { writeAiLog } from "../ai/aiLog.service.js";
import { getLlmProvider } from "../ai/llmProvider.js";
import {
    busiestPattern,
    buildWeeklySeries,
    dhakaWeekStart,
    forecastWeekly,
    MONTH_LABELS,
    occupancyOf,
    WEEKDAY_LABELS_BN,
    WEEKDAY_NAMES,
    weekdayProfile,
} from "./forecastMath.js";
import {
    DAY_MS,
    IBookingRow,
    IInsightsActor,
    IInsightsScope,
    isPaid,
    isPersonCancelled,
    loadBookings,
    loadSlots,
    resolveScope,
    scopeEventWhere,
} from "./insightsData.js";
import { buildSummaryText, ISummaryNumbers, ISummaryText, parseQuestion, PERIOD_LABEL, SUGGESTED_QUESTIONS, TPeriodKey } from "./insightsTemplate.js";
import { ensureSuggestions } from "./pricing.service.js";
import { bn, pct, taka, takaBn } from "./pricingRules.js";

export const AGENT = "insights";
const WEEK_MS = 7 * DAY_MS;
const OFFSET_MS = 6 * 60 * 60 * 1000;

/* --------------------------------- Periods --------------------------------- */

/** Calendar periods in Asia/Dhaka. Exported for tests. */
export const periodRange = (key: TPeriodKey, now: Date = new Date()): { from: Date; to: Date } => {
    const local = new Date(now.getTime() + OFFSET_MS);
    const monthStart = (y: number, m: number) => new Date(Date.UTC(y, m, 1) - OFFSET_MS);
    const y = local.getUTCFullYear();
    const m = local.getUTCMonth();
    switch (key) {
        case "this_week":
            return { from: dhakaWeekStart(now), to: now };
        case "last_week": {
            const start = dhakaWeekStart(now);
            return { from: new Date(start.getTime() - WEEK_MS), to: start };
        }
        case "this_month":
            return { from: monthStart(y, m), to: now };
        case "last_month":
            return { from: monthStart(y, m - 1), to: monthStart(y, m) };
        case "this_year":
            return { from: monthStart(y, 0), to: now };
        default:
            return { from: new Date(now.getTime() - 30 * DAY_MS), to: now };
    }
};

const inRange = (d: Date, from: Date, to: Date) => d.getTime() >= from.getTime() && d.getTime() < to.getTime();

interface IPeriodStats {
    bookings: number;
    seats: number;
    revenue: number;
    cancellations: number;
    byEvent: Map<string, { bookings: number; revenue: number }>;
}

const periodStats = (rows: IBookingRow[], from: Date, to: Date): IPeriodStats => {
    const out: IPeriodStats = { bookings: 0, seats: 0, revenue: 0, cancellations: 0, byEvent: new Map() };
    for (const r of rows) {
        if (!inRange(r.createdAt, from, to)) continue;
        out.bookings++;
        out.seats += r.seats;
        const e = out.byEvent.get(r.event_id) ?? { bookings: 0, revenue: 0 };
        e.bookings++;
        if (isPaid(r)) {
            out.revenue += r.total_amount;
            e.revenue += r.total_amount;
        }
        if (isPersonCancelled(r)) out.cancellations++;
        out.byEvent.set(r.event_id, e);
    }
    out.revenue = roundMoney(out.revenue);
    return out;
};

const eventTitles = async (ids: string[]) => {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await prisma.event.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } });
    return new Map(rows.map((r) => [r.id, r.title]));
};

const topEvents = async (stats: IPeriodStats, by: "bookings" | "revenue", take = 3) => {
    const sorted = [...stats.byEvent.entries()].sort((a, b) => b[1][by] - a[1][by] || b[1].bookings - a[1].bookings).slice(0, take);
    const titles = await eventTitles(sorted.map(([id]) => id));
    return sorted.map(([id, v]) => ({ event_id: id, title: titles.get(id) ?? "Event", bookings: v.bookings, revenue: roundMoney(v.revenue) }));
};

/* --------------------------------- Forecast -------------------------------- */

const computeForecast = async (scope: IInsightsScope, options: { eventId?: string | undefined; historyWeeks?: number | undefined; now?: Date | undefined } = {}) => {
    const now = options.now ?? new Date();
    const t = now.getTime();
    const historyWeeks = options.historyWeeks ?? 26;
    const since = new Date(dhakaWeekStart(now).getTime() - 52 * WEEK_MS);
    const [bookings, pastSlots, upcomingSlots] = await Promise.all([
        loadBookings(scope, since, options.eventId),
        loadSlots(scope, new Date(t - 84 * DAY_MS), now, options.eventId),
        loadSlots(scope, now, new Date(t + 28 * DAY_MS), options.eventId),
    ]);
    const { series, current } = buildWeeklySeries(
        bookings.map((b) => ({ at: b.createdAt, seats: b.seats })),
        52,
        now,
    );
    const forecast = forecastWeekly(series, now, { horizon: 4, currentSoFar: current.bookings });
    const profile = weekdayProfile(pastSlots);
    const busiest = busiestPattern(pastSlots);

    return {
        history: series.slice(-historyWeeks).map(({ week_start, bookings: b, seats }) => ({ week_start, bookings: b, seats })),
        current_week: { week_start: current.week_start, bookings_so_far: current.bookings, seats_so_far: current.seats },
        forecast: forecast.points,
        totals: {
            expected: Math.round(forecast.points.reduce((s, p) => s + p.expected, 0) * 10) / 10,
            low: forecast.points.reduce((s, p) => s + p.low, 0),
            high: forecast.points.reduce((s, p) => s + p.high, 0),
        },
        model: {
            method: forecast.method,
            level: forecast.level,
            trend: forecast.trend,
            error_sd: forecast.error_sd,
            weeks_of_history: forecast.weeks_of_history,
            data_quality: forecast.data_quality,
        },
        seasonality: forecast.seasonal_index.map((index, m) => ({ month: MONTH_LABELS[m], index })),
        weekdays: profile,
        busiest,
        upcoming: { slots: upcomingSlots.length, occupancy: occupancyOf(upcomingSlots), days: 28 },
        note:
            forecast.data_quality === "insufficient"
                ? "Not enough booking history yet for a forecast. It improves automatically as bookings come in."
                : forecast.data_quality === "weak"
                  ? "Little booking history: treat the forecast as a rough guide."
                  : "Statistical estimate from your past bookings (moving average with seasonality). Demo data sets contain generated history.",
    };
};

const getForecast = async (actor: IInsightsActor, query: { owner_id?: string | undefined; event_id?: string | undefined; history_weeks?: number | undefined }) => {
    const scope = await resolveScope(actor, query.owner_id);
    const started = Date.now();
    const result = await computeForecast(scope, { eventId: query.event_id, historyWeeks: query.history_weeks });
    void writeAiLog({
        agent: AGENT,
        action: "forecast",
        provider: "rules",
        ref_type: query.event_id ? "event" : scope.ownerId ? "owner" : "platform",
        ref_id: query.event_id ?? scope.ownerId,
        output: { totals: result.totals, data_quality: result.model.data_quality },
        duration_ms: Date.now() - started,
        actor_id: actor.id,
    });
    return result;
};

/* ---------------------------------- Summary --------------------------------- */

const llmSummarySchema = z.object({
    lines_en: z.array(z.string().trim().min(3).max(280)).min(3).max(8),
    lines_bn: z.array(z.string().trim().min(3).max(400)).min(3).max(8),
});

/** Optional LLM rewrite of the template (numbers only, no personal data). Falls back to the template. */
const writeText = async (numbers: ISummaryNumbers, template: ISummaryText, scope: IInsightsScope, actorId: string | null) => {
    const provider = getLlmProvider();
    if (!provider) {
        return { ...template, generated_by: "template" as const };
    }
    const system =
        "You write a short weekly business summary for a tour/activity owner in Cox's Bazar. Use ONLY the numbers in the JSON. " +
        'Answer with JSON {"lines_en": string[], "lines_bn": string[]} — 5 to 6 short lines each, simple language, Bangla in Bangla script.';
    const prompt = JSON.stringify({ numbers, draft_lines: template.lines_en });
    for (let attempt = 1; attempt <= 2; attempt++) {
        const started = Date.now();
        try {
            const res = await provider.complete({ system, prompt, json: true, maxTokens: 700 });
            const parsed = llmSummarySchema.safeParse(JSON.parse(res.text));
            await writeAiLog({
                agent: AGENT,
                action: "write_summary",
                provider: provider.name,
                model: provider.model,
                ref_type: scope.ownerId ? "owner" : "platform",
                ref_id: scope.ownerId,
                input: { attempt },
                output: parsed.success ? parsed.data : { invalid: true },
                success: parsed.success,
                error: parsed.success ? null : "Output failed validation",
                tokens_in: res.tokensIn ?? null,
                tokens_out: res.tokensOut ?? null,
                cost_usd: res.costUsd ?? null,
                duration_ms: Date.now() - started,
                actor_id: actorId,
            });
            if (parsed.success) return { ...template, ...parsed.data, generated_by: provider.name };
        } catch (error) {
            await writeAiLog({
                agent: AGENT,
                action: "write_summary",
                provider: provider.name,
                model: provider.model,
                ref_type: scope.ownerId ? "owner" : "platform",
                ref_id: scope.ownerId,
                success: false,
                error: (error as Error)?.message ?? "LLM call failed",
                duration_ms: Date.now() - started,
                actor_id: actorId,
            });
        }
    }
    return { ...template, generated_by: "template" as const };
};

export const computeSummary = async (scope: IInsightsScope, options: { periodDays?: number | undefined; now?: Date | undefined; actorId?: string | null | undefined } = {}) => {
    const now = options.now ?? new Date();
    const t = now.getTime();
    const days = options.periodDays ?? 7;
    const from = new Date(t - days * DAY_MS);
    const prevFrom = new Date(t - 2 * days * DAY_MS);

    const [rows, recentSlots, upcomingSlots, ratingAgg, reviewsInPeriod, lowReviews, forecast] = await Promise.all([
        loadBookings(scope, prevFrom),
        loadSlots(scope, new Date(t - 56 * DAY_MS), now),
        loadSlots(scope, now, new Date(t + 14 * DAY_MS)),
        prisma.review.aggregate({ where: { status: ReviewStatus.APPROVED, event: scopeEventWhere(scope) }, _avg: { rating: true }, _count: { _all: true } }),
        prisma.review.count({ where: { createdAt: { gte: from }, event: scopeEventWhere(scope) } }),
        prisma.review.count({ where: { createdAt: { gte: from }, rating: { lte: 2 }, event: scopeEventWhere(scope) } }),
        computeForecast(scope, { now, historyWeeks: 12 }),
    ]);
    await ensureSuggestions(scope, { now, actorId: options.actorId ?? undefined });
    const openSuggestions = await prisma.priceSuggestion.findMany({
        where: { status: PriceSuggestionStatus.OPEN, change_percent: { not: 0 }, event: { ...scopeEventWhere(scope), isActive: true } },
        orderBy: { expected_revenue_change_percent: "desc" },
        select: { id: true, current_price: true, suggested_price: true, expected_revenue_change_percent: true, event: { select: { title: true } } },
    });

    const cur = periodStats(rows, from, now);
    const prev = periodStats(rows, prevFrom, from);
    const top = await topEvents(cur, "bookings");
    const busiest = busiestPattern(recentSlots);
    const best = openSuggestions[0];

    const numbers: ISummaryNumbers = {
        period_days: days,
        bookings: cur.bookings,
        bookings_prev: prev.bookings,
        seats: cur.seats,
        revenue: cur.revenue,
        revenue_prev: prev.revenue,
        cancellations: cur.cancellations,
        cancellation_rate: cur.bookings > 0 ? Math.round((cur.cancellations / cur.bookings) * 1000) / 1000 : null,
        top_events: top.map(({ title, bookings, revenue }) => ({ title, bookings, revenue })),
        busiest,
        upcoming_occupancy: occupancyOf(upcomingSlots),
        upcoming_slots: upcomingSlots.length,
        avg_rating: ratingAgg._count._all > 0 && ratingAgg._avg.rating !== null ? Math.round(ratingAgg._avg.rating * 10) / 10 : null,
        reviews: reviewsInPeriod,
        low_reviews: lowReviews,
        forecast: {
            expected: forecast.totals.expected,
            low: forecast.totals.low,
            high: forecast.totals.high,
            weeks: forecast.forecast.length,
            season: forecast.forecast[0]?.season ?? "shoulder",
        },
        data_quality: forecast.model.data_quality,
        pricing: {
            open: openSuggestions.length,
            top: best
                ? { title: best.event.title, current: best.current_price, suggested: best.suggested_price, revenue_change: best.expected_revenue_change_percent }
                : null,
        },
    };
    const template = buildSummaryText(numbers);
    const text = await writeText(numbers, template, scope, options.actorId ?? null);

    return {
        scope: { owner_id: scope.ownerId, name: scope.ownerName ?? (scope.ownerId ? null : "All businesses") },
        period: { days, from, to: now },
        kpis: {
            bookings: cur.bookings,
            bookings_change_percent: prev.bookings > 0 ? Math.round(((cur.bookings - prev.bookings) / prev.bookings) * 100) : null,
            seats: cur.seats,
            revenue: cur.revenue,
            revenue_change_percent: prev.revenue > 0 ? Math.round(((cur.revenue - prev.revenue) / prev.revenue) * 100) : null,
            cancellations: cur.cancellations,
            cancellation_rate: numbers.cancellation_rate,
            avg_rating: numbers.avg_rating,
            reviews: reviewsInPeriod,
            upcoming_occupancy: numbers.upcoming_occupancy,
            upcoming_slots: numbers.upcoming_slots,
        },
        top_events: top,
        busiest,
        forecast: { totals: forecast.totals, weeks: forecast.forecast, data_quality: forecast.model.data_quality },
        pricing: { open: openSuggestions.length, top: numbers.pricing.top },
        lines_en: text.lines_en,
        lines_bn: text.lines_bn,
        suggestions: text.suggestions,
        generated_by: text.generated_by,
        generated_at: now,
    };
};

const getSummary = async (actor: IInsightsActor, query: { owner_id?: string | undefined; period?: "7d" | "30d" | undefined }) => {
    const scope = await resolveScope(actor, query.owner_id);
    const started = Date.now();
    const summary = await computeSummary(scope, { periodDays: query.period === "30d" ? 30 : 7, actorId: actor.id });
    void writeAiLog({
        agent: AGENT,
        action: "summary",
        provider: summary.generated_by === "template" ? "template" : summary.generated_by,
        ref_type: scope.ownerId ? "owner" : "platform",
        ref_id: scope.ownerId,
        output: { lines: summary.lines_en.length, bookings: summary.kpis.bookings },
        duration_ms: Date.now() - started,
        actor_id: actor.id,
    });
    return summary;
};

/* ------------------------------ Questions (Q&A) ----------------------------- */

const ask = async (actor: IInsightsActor, payload: { question: string; owner_id?: string | undefined }) => {
    const scope = await resolveScope(actor, payload.owner_id);
    const started = Date.now();
    const parsed = parseQuestion(payload.question);
    const now = new Date();
    const { from, to } = periodRange(parsed.period, now);
    const label = PERIOD_LABEL[parsed.period];
    let answer_en: string;
    let answer_bn: string;
    let data: unknown = null;

    const statsFor = async () => periodStats(await loadBookings(scope, from), from, to);

    switch (parsed.intent) {
        case "top_revenue_event":
        case "top_booked_event": {
            const by = parsed.intent === "top_revenue_event" ? "revenue" : "bookings";
            const top = await topEvents(await statsFor(), by, 5);
            data = top;
            const first = top[0];
            if (!first || first[by] === 0) {
                answer_en = `No ${by === "revenue" ? "paid revenue" : "bookings"} ${label.en}.`;
                answer_bn = `${label.bn} কোনো ${by === "revenue" ? "পরিশোধিত আয়" : "বুকিং"} নেই।`;
            } else if (by === "revenue") {
                answer_en = `${first.title} earned the most ${label.en}: ${taka(first.revenue)} from ${first.bookings} booking(s).`;
                answer_bn = `${label.bn} সবচেয়ে বেশি আয় ${first.title}-এ: ${takaBn(first.revenue)} (${bn(first.bookings)}টি বুকিং)।`;
            } else {
                answer_en = `${first.title} had the most bookings ${label.en}: ${first.bookings} (${taka(first.revenue)}).`;
                answer_bn = `${label.bn} সবচেয়ে বেশি বুকিং ${first.title}-এ: ${bn(first.bookings)}টি (${takaBn(first.revenue)})।`;
            }
            break;
        }
        case "revenue_total":
        case "bookings_total": {
            const s = await statsFor();
            data = { bookings: s.bookings, seats: s.seats, revenue: s.revenue };
            answer_en = `${label.en.charAt(0).toUpperCase()}${label.en.slice(1)}: ${s.bookings} booking(s), ${s.seats} seat(s), ${taka(s.revenue)} paid revenue.`;
            answer_bn = `${label.bn}: ${bn(s.bookings)}টি বুকিং, ${bn(s.seats)} সিট, পরিশোধিত আয় ${takaBn(s.revenue)}।`;
            break;
        }
        case "cancellation_rate": {
            const s = await statsFor();
            const rate = s.bookings > 0 ? s.cancellations / s.bookings : 0;
            data = { bookings: s.bookings, cancellations: s.cancellations, rate };
            answer_en = s.bookings ? `Cancellation rate ${label.en}: ${pct(rate)}% (${s.cancellations} of ${s.bookings}).` : `No bookings ${label.en}.`;
            answer_bn = s.bookings ? `${label.bn} বাতিলের হার ${bn(pct(rate))}% (${bn(s.bookings)}টির মধ্যে ${bn(s.cancellations)}টি)।` : `${label.bn} কোনো বুকিং নেই।`;
            break;
        }
        case "busiest_day": {
            const slots = await loadSlots(scope, new Date(now.getTime() - 84 * DAY_MS), now);
            const profile = weekdayProfile(slots).filter((d) => d.occupancy !== null && d.slots > 0);
            profile.sort((a, b) => (b.occupancy ?? 0) - (a.occupancy ?? 0));
            data = profile;
            const best = profile[0];
            answer_en = best ? `${WEEKDAY_NAMES[best.dow]} is the busiest day (last 12 weeks): slots ${pct(best.occupancy ?? 0)}% full on average.` : "No past slots in the last 12 weeks.";
            answer_bn = best ? `${WEEKDAY_LABELS_BN[best.dow]} সবচেয়ে ব্যস্ত দিন (গত ১২ সপ্তাহ): স্লট গড়ে ${bn(pct(best.occupancy ?? 0))}% ভরা।` : "গত ১২ সপ্তাহে কোনো স্লট নেই।";
            break;
        }
        case "forecast": {
            const f = await computeForecast(scope, { now, historyWeeks: 8 });
            data = { totals: f.totals, weeks: f.forecast, data_quality: f.model.data_quality };
            answer_en =
                f.model.data_quality === "insufficient"
                    ? "There is not enough booking history for a forecast yet."
                    : `Next 4 weeks: about ${Math.round(f.totals.expected)} bookings expected (range ${f.totals.low}–${f.totals.high}).`;
            answer_bn =
                f.model.data_quality === "insufficient"
                    ? "পূর্বাভাসের জন্য এখনো যথেষ্ট বুকিংয়ের ইতিহাস নেই।"
                    : `আগামী ৪ সপ্তাহে আনুমানিক ${bn(Math.round(f.totals.expected))}টি বুকিং (${bn(f.totals.low)}–${bn(f.totals.high)})।`;
            break;
        }
        case "rating": {
            const where = { status: ReviewStatus.APPROVED, createdAt: { gte: from, lt: to }, event: scopeEventWhere(scope) };
            const agg = await prisma.review.aggregate({ where, _avg: { rating: true }, _count: { _all: true } });
            const avg = agg._avg.rating === null ? null : Math.round(agg._avg.rating * 10) / 10;
            data = { reviews: agg._count._all, avg_rating: avg };
            answer_en = agg._count._all ? `${agg._count._all} approved review(s) ${label.en}, average ${avg?.toFixed(1)}★.` : `No approved reviews ${label.en}.`;
            answer_bn = agg._count._all ? `${label.bn} ${bn(agg._count._all)}টি অনুমোদিত রিভিউ, গড় ${bn(avg?.toFixed(1) ?? "0")}★।` : `${label.bn} কোনো অনুমোদিত রিভিউ নেই।`;
            break;
        }
        case "pricing": {
            await ensureSuggestions(scope, { now, actorId: actor.id });
            const open = await prisma.priceSuggestion.findMany({
                where: { status: PriceSuggestionStatus.OPEN, change_percent: { not: 0 }, event: { ...scopeEventWhere(scope), isActive: true } },
                orderBy: { expected_revenue_change_percent: "desc" },
                select: { current_price: true, suggested_price: true, expected_revenue_change_percent: true, event: { select: { title: true } } },
                take: 5,
            });
            data = open;
            const first = open[0];
            answer_en = first
                ? `${open.length} price suggestion(s). Best: ${first.event.title} ${taka(first.current_price)} → ${taka(first.suggested_price)} (est. revenue ${first.expected_revenue_change_percent > 0 ? "+" : ""}${first.expected_revenue_change_percent}%). Nothing changes until you accept.`
                : "No price changes suggested right now — your prices fit the current demand.";
            answer_bn = first
                ? `${bn(open.length)}টি দামের পরামর্শ। সেরা: ${first.event.title} ${takaBn(first.current_price)} → ${takaBn(first.suggested_price)} (আনুমানিক আয় ${bn(first.expected_revenue_change_percent)}%)। আপনি গ্রহণ না করলে কিছু বদলাবে না।`
                : "এই মুহূর্তে দাম বদলের কোনো পরামর্শ নেই — আপনার দাম চাহিদার সাথে মানানসই।";
            break;
        }
        default:
            answer_en = "I can answer questions about your revenue, bookings, cancellations, busiest days, ratings, prices and the forecast. Try one of the examples.";
            answer_bn = "আমি আপনার আয়, বুকিং, বাতিল, ব্যস্ত দিন, রেটিং, দাম আর পূর্বাভাস নিয়ে প্রশ্নের উত্তর দিতে পারি। উদাহরণগুলো চেষ্টা করুন।";
    }

    void writeAiLog({
        agent: AGENT,
        action: "answer_question",
        provider: "rules",
        ref_type: scope.ownerId ? "owner" : "platform",
        ref_id: scope.ownerId,
        input: { question: payload.question.slice(0, 200), intent: parsed.intent, period: parsed.period },
        output: { answer: answer_en },
        duration_ms: Date.now() - started,
        actor_id: actor.id,
    });

    return {
        question: payload.question,
        intent: parsed.intent,
        period: { key: parsed.period, label: label.en, from, to },
        answer_en,
        answer_bn,
        data,
        suggested_questions: SUGGESTED_QUESTIONS,
    };
};

/* ------------------------------- Weekly report ------------------------------ */

/** Monday job: e-mails the 7-day summary to every approved owner (errors are logged, never thrown). */
export const sendWeeklyReports = async (now: Date = new Date()) => {
    const owners = await prisma.owner.findMany({
        where: { isApproved: true, isDeleted: false, events: { some: { isDeleted: false } } },
        select: { id: true, name: true, email: true, business_name: true },
    });
    let sent = 0;
    let failed = 0;
    for (const owner of owners) {
        const scope: IInsightsScope = { ownerId: owner.id, ownerName: owner.business_name ?? owner.name };
        const started = Date.now();
        try {
            const summary = await computeSummary(scope, { periodDays: 7, now });
            const body = [...summary.lines_en, "", ...summary.lines_bn, ...(summary.suggestions.length ? ["", "Suggestions:", ...summary.suggestions.map((s) => `• ${s.en}`)] : [])].join("\n");
            await sendEmail({
                to: owner.email,
                subject: "Your weekly Eventora insights",
                templateName: "notification",
                templateData: { title: "Your week at a glance", name: owner.name, body, url: `${envVars.FRONTEND_URL}/owner-dashboard/insights` },
            });
            sent++;
            await writeAiLog({ agent: AGENT, action: "weekly_report", provider: summary.generated_by, ref_type: "owner", ref_id: owner.id, output: { lines: summary.lines_en }, duration_ms: Date.now() - started });
        } catch (error) {
            failed++;
            await writeAiLog({ agent: AGENT, action: "weekly_report", provider: "template", ref_type: "owner", ref_id: owner.id, success: false, error: (error as Error)?.message ?? "failed", duration_ms: Date.now() - started });
        }
    }
    return { owners: owners.length, sent, failed };
};

export const insightsService = { getForecast, getSummary, ask, computeForecast, computeSummary, sendWeeklyReports };
