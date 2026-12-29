/**
 * B8 — owner insights: template summary + rule-based question parsing (pure, no database).
 *
 * Every number comes from the database (insights.service.ts). This file only turns those numbers into
 * 5–7 short lines in English and Bangla. When an LLM provider is registered (ai/llmProvider.ts) the service
 * asks it to rewrite the same numbers more naturally and validates the answer; this template is the
 * fallback and the default.
 */
import { DAY_PART_BN, TDayPart, TDataQuality, TSeason, WEEKDAY_LABELS_BN, WEEKDAY_NAMES } from "./forecastMath.js";
import { bn, pct, taka, takaBn } from "./pricingRules.js";

export interface ISummaryNumbers {
    period_days: number;
    bookings: number;
    bookings_prev: number;
    seats: number;
    revenue: number;
    revenue_prev: number;
    cancellations: number;
    /** cancelled ÷ booked, null when nothing was booked */
    cancellation_rate: number | null;
    top_events: Array<{ title: string; bookings: number; revenue: number }>;
    busiest: { dow: number; day_part: TDayPart; occupancy: number; slots: number } | null;
    upcoming_occupancy: number | null;
    upcoming_slots: number;
    avg_rating: number | null;
    reviews: number;
    low_reviews: number;
    forecast: { expected: number; low: number; high: number; weeks: number; season: TSeason } | null;
    data_quality: TDataQuality;
    pricing: { open: number; top: { title: string; current: number; suggested: number; revenue_change: number } | null };
}

export interface ISummaryText {
    lines_en: string[];
    lines_bn: string[];
    suggestions: Array<{ en: string; bn: string }>;
}

export const HIGH_CANCELLATION_RATE = 0.15;
export const FULL_PATTERN_OCCUPANCY = 0.85;
export const LOW_UPCOMING_OCCUPANCY = 0.3;

const DAY_PART_EN: Record<TDayPart, string> = { morning: "morning", afternoon: "afternoon", evening: "evening" };
const SEASON_EN: Record<TSeason, string> = { peak: "peak season", shoulder: "shoulder season", off: "monsoon off-season" };
const SEASON_BN: Record<TSeason, string> = { peak: "পিক মৌসুম", shoulder: "মাঝারি মৌসুম", off: "বর্ষার অফ-সিজন" };

/** Percent change, null when there is no previous value. */
export const changePercent = (current: number, previous: number): number | null =>
    previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;

export const buildSummaryText = (s: ISummaryNumbers): ISummaryText => {
    const en: string[] = [];
    const bnl: string[] = [];
    const suggestions: ISummaryText["suggestions"] = [];
    const days = s.period_days;

    // 1. bookings + revenue
    if (s.bookings === 0) {
        en.push(`No new bookings in the last ${days} days${s.bookings_prev > 0 ? ` (${s.bookings_prev} in the ${days} days before)` : ""}.`);
        bnl.push(`গত ${bn(days)} দিনে কোনো নতুন বুকিং নেই${s.bookings_prev > 0 ? ` (আগের ${bn(days)} দিনে ${bn(s.bookings_prev)}টি)` : ""}।`);
    } else {
        const ch = changePercent(s.bookings, s.bookings_prev);
        en.push(
            `${s.bookings} booking${s.bookings === 1 ? "" : "s"} (${s.seats} seats) in the last ${days} days` +
                (ch === null ? "" : ` (${signed(ch)}% vs the ${days} days before)`) +
                `, ${taka(s.revenue)} paid revenue.`,
        );
        bnl.push(
            `গত ${bn(days)} দিনে ${bn(s.bookings)}টি বুকিং (${bn(s.seats)} সিট)` +
                (ch === null ? "" : ` (আগের ${bn(days)} দিনের চেয়ে ${bn(signed(ch))}%)`) +
                `, পরিশোধিত আয় ${takaBn(s.revenue)}।`,
        );
    }

    // 2. top event
    const top = s.top_events[0];
    if (top && top.bookings > 0) {
        en.push(`Most booked: ${top.title} — ${top.bookings} booking${top.bookings === 1 ? "" : "s"} (${taka(top.revenue)}).`);
        bnl.push(`সবচেয়ে বেশি বুকিং: ${top.title} — ${bn(top.bookings)}টি (${takaBn(top.revenue)})।`);
    }

    // 3. busiest slot pattern
    if (s.busiest) {
        const day = WEEKDAY_NAMES[s.busiest.dow]!;
        const dayBn = WEEKDAY_LABELS_BN[s.busiest.dow]!;
        const occ = pct(s.busiest.occupancy);
        if (s.busiest.occupancy >= FULL_PATTERN_OCCUPANCY) {
            en.push(`${day} ${DAY_PART_EN[s.busiest.day_part]} slots are almost always full (${occ}%) — consider adding another slot.`);
            bnl.push(`${dayBn} ${DAY_PART_BN[s.busiest.day_part]} স্লট প্রায় সবসময় ভরে যায় (${bn(occ)}%) — আরেকটা স্লট যোগ করার কথা ভাবুন।`);
            suggestions.push({ en: `Add another ${day} ${DAY_PART_EN[s.busiest.day_part]} slot.`, bn: `${dayBn} ${DAY_PART_BN[s.busiest.day_part]} আরেকটা স্লট যোগ করুন।` });
        } else {
            en.push(`Busiest: ${day} ${DAY_PART_EN[s.busiest.day_part]} slots (${occ}% full on average).`);
            bnl.push(`সবচেয়ে ব্যস্ত: ${dayBn} ${DAY_PART_BN[s.busiest.day_part]} স্লট (গড়ে ${bn(occ)}% ভরা)।`);
        }
    }

    // 4. cancellations
    if (s.cancellation_rate !== null && s.bookings > 0) {
        const rate = pct(s.cancellation_rate);
        if (s.cancellation_rate >= HIGH_CANCELLATION_RATE) {
            en.push(`Cancellation rate is high: ${rate}% (${s.cancellations} of ${s.bookings}).`);
            bnl.push(`বাতিলের হার বেশি: ${bn(rate)}% (${bn(s.bookings)}টির মধ্যে ${bn(s.cancellations)}টি)।`);
            suggestions.push({ en: "Look at why guests cancel (weather, timing, price) and remind them before the slot.", bn: "অতিথিরা কেন বাতিল করছে (আবহাওয়া, সময়, দাম) দেখুন এবং স্লটের আগে রিমাইন্ডার দিন।" });
        } else if (s.cancellations > 0) {
            en.push(`Cancellation rate ${rate}% (${s.cancellations} of ${s.bookings}).`);
            bnl.push(`বাতিলের হার ${bn(rate)}% (${bn(s.bookings)}টির মধ্যে ${bn(s.cancellations)}টি)।`);
        } else {
            en.push("No cancellations.");
            bnl.push("কোনো বাতিল হয়নি।");
        }
    }

    // 5. reviews
    if (s.reviews > 0) {
        const avg = s.avg_rating === null ? "" : `; average rating ${s.avg_rating.toFixed(1)}★`;
        const avgBn = s.avg_rating === null ? "" : `; গড় রেটিং ${bn(s.avg_rating.toFixed(1))}★`;
        en.push(`${s.reviews} new review${s.reviews === 1 ? "" : "s"}${avg}${s.low_reviews ? `, ${s.low_reviews} with 1–2 stars` : ""}.`);
        bnl.push(`${bn(s.reviews)}টি নতুন রিভিউ${avgBn}${s.low_reviews ? `, ${bn(s.low_reviews)}টি ১–২ স্টারের` : ""}।`);
        if (s.low_reviews) suggestions.push({ en: "Read and reply to the low-rated reviews.", bn: "কম রেটিংয়ের রিভিউগুলো পড়ে উত্তর দিন।" });
    }

    // 6. forecast
    if (s.forecast && s.data_quality !== "insufficient") {
        const f = s.forecast;
        en.push(
            `Next ${f.weeks} weeks: about ${Math.round(f.expected)} bookings expected (range ${f.low}–${f.high}, ${SEASON_EN[f.season]})` +
                (s.data_quality === "weak" ? " — little history, treat as a rough guide." : "."),
        );
        bnl.push(
            `আগামী ${bn(f.weeks)} সপ্তাহে আনুমানিক ${bn(Math.round(f.expected))}টি বুকিং (${bn(f.low)}–${bn(f.high)}, ${SEASON_BN[f.season]})` +
                (s.data_quality === "weak" ? " — ইতিহাস কম, মোটামুটি ধারণা হিসেবে নিন।" : "।"),
        );
    }

    // 7. upcoming occupancy / pricing
    if (s.upcoming_slots > 0 && s.upcoming_occupancy !== null && s.upcoming_occupancy < LOW_UPCOMING_OCCUPANCY) {
        suggestions.push({
            en: `Upcoming slots are only ${pct(s.upcoming_occupancy)}% booked — promote them or try a lower price.`,
            bn: `আগামী স্লটগুলোর মাত্র ${bn(pct(s.upcoming_occupancy))}% বুক হয়েছে — প্রচার করুন বা দাম একটু কমিয়ে দেখুন।`,
        });
    }
    if (s.pricing.open > 0 && s.pricing.top) {
        const p = s.pricing.top;
        en.push(
            `${s.pricing.open} price suggestion${s.pricing.open === 1 ? "" : "s"} waiting, e.g. ${p.title} ${taka(p.current)} → ${taka(p.suggested)} (est. revenue ${signed(p.revenue_change)}%).`,
        );
        bnl.push(`${bn(s.pricing.open)}টি দামের পরামর্শ অপেক্ষায়, যেমন ${p.title} ${takaBn(p.current)} → ${takaBn(p.suggested)} (আনুমানিক আয় ${bn(signed(p.revenue_change))}%)।`);
        suggestions.push({ en: "Review the price suggestions below (nothing changes until you accept).", bn: "নিচের দামের পরামর্শগুলো দেখুন (আপনি গ্রহণ না করলে কিছুই বদলাবে না)।" });
    }

    return { lines_en: en.slice(0, 7), lines_bn: bnl.slice(0, 7), suggestions };
};

/* ------------------------------ Question parsing ----------------------------- */

export type TInsightIntent =
    | "top_revenue_event"
    | "top_booked_event"
    | "revenue_total"
    | "bookings_total"
    | "cancellation_rate"
    | "busiest_day"
    | "forecast"
    | "rating"
    | "pricing"
    | "help";

export type TPeriodKey = "this_week" | "last_week" | "this_month" | "last_month" | "last_30_days" | "this_year";

export interface IParsedQuestion {
    intent: TInsightIntent;
    period: TPeriodKey;
}

const has = (q: string, words: string[]) => words.some((w) => q.includes(w));

export const parsePeriod = (q: string): TPeriodKey => {
    if (has(q, ["last month", "previous month", "গত মাস", "আগের মাস"])) return "last_month";
    if (has(q, ["this month", "এই মাস", "চলতি মাস"])) return "this_month";
    if (has(q, ["last week", "previous week", "গত সপ্তাহ", "আগের সপ্তাহ"])) return "last_week";
    if (has(q, ["this week", "এই সপ্তাহ", "চলতি সপ্তাহ"])) return "this_week";
    if (has(q, ["this year", "এই বছর", "year", "বছর"])) return "this_year";
    return "last_30_days";
};

/** Keyword intent matching (English + Bangla). */
export const parseQuestion = (raw: string): IParsedQuestion => {
    const q = raw.toLowerCase().replace(/\s+/g, " ").trim();
    const period = parsePeriod(q);
    const revenue = has(q, ["revenue", "earn", "income", "money", "sales", "আয়", "আয়", "টাকা", "ইনকাম", "বিক্রি"]);
    const event = has(q, ["event", "activity", "tour", "which", "ইভেন্ট", "কোন", "কোনটা"]);
    const most = has(q, ["most", "top", "best", "highest", "popular", "সবচেয়ে", "সবচেয়ে", "বেশি", "জনপ্রিয়", "জনপ্রিয়"]);

    let intent: TInsightIntent = "help";
    if (has(q, ["forecast", "predict", "expect", "next week", "next month", "upcoming demand", "পূর্বাভাস", "আগামী", "সামনে"])) intent = "forecast";
    else if (has(q, ["cancel", "বাতিল"])) intent = "cancellation_rate";
    else if (has(q, ["price", "pricing", "দাম", "মূল্য"])) intent = "pricing";
    else if (has(q, ["rating", "review", "star", "রেটিং", "রিভিউ"])) intent = "rating";
    else if (has(q, ["busiest", "busy", "which day", "weekday", "ব্যস্ত", "কোন দিন", "কোন বার"])) intent = "busiest_day";
    else if (revenue && (event || most)) intent = "top_revenue_event";
    else if (revenue) intent = "revenue_total";
    else if (has(q, ["booking", "booked", "বুকিং", "বুক"]) && (event || most)) intent = "top_booked_event";
    else if (most && event) intent = "top_booked_event";
    else if (has(q, ["booking", "how many", "বুকিং", "কতগুলো", "কয়টি", "কয়টি"])) intent = "bookings_total";
    return { intent, period };
};

export const PERIOD_LABEL: Record<TPeriodKey, { en: string; bn: string }> = {
    this_week: { en: "this week", bn: "এই সপ্তাহে" },
    last_week: { en: "last week", bn: "গত সপ্তাহে" },
    this_month: { en: "this month", bn: "এই মাসে" },
    last_month: { en: "last month", bn: "গত মাসে" },
    last_30_days: { en: "in the last 30 days", bn: "গত ৩০ দিনে" },
    this_year: { en: "this year", bn: "এই বছর" },
};

export const SUGGESTED_QUESTIONS = [
    "Which event earned the most last month?",
    "How many bookings this week?",
    "What is my cancellation rate this month?",
    "Which day is the busiest?",
    "What is the forecast for the next 4 weeks?",
    "গত মাসে কোন ইভেন্টে সবচেয়ে বেশি আয়?",
];
