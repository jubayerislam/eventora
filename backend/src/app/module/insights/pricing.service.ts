/**
 * B4 — dynamic pricing suggestions. The price NEVER changes by itself: suggestions are computed from the
 * booking / slot statistics (pricingRules.ts), stored as PriceSuggestion rows and shown to the owner, who
 * accepts (the event price is updated) or ignores them. Every generation and decision is written to AiLog.
 *
 * Suggestions are refreshed lazily (when the owner opens the page and the latest one is older than a day,
 * or the price was changed by hand) and on demand ("Refresh").
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { PriceSuggestionStatus, Role } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import { roundMoney } from "../../utils/money.js";
import { IAiLogEntry, writeAiLog, writeAiLogs } from "../ai/aiLog.service.js";
import { buildPickupCurve, dhakaDow, dhakaMonth, occupancyOf, projectedOccupancy, seasonOfMonth, WEEKDAY_LABELS_BN, WEEKDAY_NAMES, weekdayProfile } from "./forecastMath.js";
import { DAY_MS, IBookingRow, IInsightsActor, IInsightsScope, ISlotRow, loadBookings, loadSlots, pricedEventWhere, resolveScope } from "./insightsData.js";
import { IPricingInput, suggestPrice } from "./pricingRules.js";

export const AGENT = "pricing";
/** A suggestion is regenerated when older than this */
export const SUGGESTION_TTL_MS = DAY_MS;
/** An accepted / open suggestion older than this can no longer be applied */
export const ACCEPT_WINDOW_MS = 7 * DAY_MS;
/** After "ignore", the same suggested price is not proposed again for this long */
export const IGNORE_QUIET_MS = 7 * DAY_MS;
export const LOOKAHEAD_DAYS = 21;
export const DEFAULT_MAX_CHANGE_PERCENT = 20;

type EventRow = { id: string; title: string; per_person_price: number; capacity: number; pricing_setting: { max_change_percent: number; base_price: number | null } | null };

export interface IEventStats {
    bookings: IBookingRow[];
    pastSlots: ISlotRow[];
    upcomingSlots: ISlotRow[];
}

/** Turns one event's rows into the inputs of the pricing rules. Exported for tests. */
export const buildPricingInput = (event: EventRow, stats: IEventStats, now: Date): IPricingInput => {
    const upcoming = stats.upcomingSlots;
    const curve = buildPickupCurve(
        stats.bookings.filter((b) => b.status !== "CANCELLED").map((b) => ({ createdAt: b.createdAt, slotStart: b.slot.start_at, seats: b.seats })),
        now,
    );
    const upcomingOcc = projectedOccupancy(upcoming, curve, now);
    const next = upcoming[0];
    const midSlot = upcoming[Math.floor(upcoming.length / 2)];
    const season = seasonOfMonth(dhakaMonth(midSlot ? midSlot.start_at : now));
    const sameSeason = stats.pastSlots.filter((s) => seasonOfMonth(dhakaMonth(s.start_at)) === season);
    const t = now.getTime();
    const last14 = stats.bookings.filter((b) => b.createdAt.getTime() >= t - 14 * DAY_MS).length;
    const prev14 = stats.bookings.filter((b) => b.createdAt.getTime() >= t - 28 * DAY_MS && b.createdAt.getTime() < t - 14 * DAY_MS).length;

    // weekday that clearly fills better than average (last 12 weeks, at least 3 slots)
    const recent = stats.pastSlots.filter((s) => s.start_at.getTime() >= t - 84 * DAY_MS);
    const overall = occupancyOf(recent);
    const profile = weekdayProfile(recent).filter((d) => d.slots >= 3 && d.occupancy !== null);
    profile.sort((a, b) => (b.occupancy ?? 0) - (a.occupancy ?? 0));
    const best = profile[0];
    const strongDay =
        best && overall !== null && (best.occupancy ?? 0) >= overall + 0.1
            ? { name: WEEKDAY_NAMES[best.dow]!, name_bn: WEEKDAY_LABELS_BN[best.dow]!, occupancy: best.occupancy ?? 0 }
            : null;
    // only relevant when an upcoming slot falls on that weekday
    const strongDayUpcoming = strongDay && best && upcoming.some((s) => dhakaDow(s.start_at) === best.dow) ? strongDay : null;

    return {
        current_price: event.per_person_price,
        base_price: event.pricing_setting?.base_price ?? null,
        max_change_percent: event.pricing_setting?.max_change_percent ?? DEFAULT_MAX_CHANGE_PERCENT,
        upcoming_occupancy: upcomingOcc,
        upcoming_booked_share: occupancyOf(upcoming),
        upcoming_slots: upcoming.length,
        days_to_next_slot: next ? (next.start_at.getTime() - t) / DAY_MS : null,
        season,
        historical_occupancy: occupancyOf(sameSeason),
        pace_ratio: prev14 > 0 ? Math.round((last14 / prev14) * 100) / 100 : null,
        strong_day: strongDayUpcoming,
        history_bookings: stats.bookings.length,
    };
};

const suggestionSelect = {
    id: true,
    event_id: true,
    status: true,
    current_price: true,
    suggested_price: true,
    band_low: true,
    band_high: true,
    min_allowed: true,
    max_allowed: true,
    change_percent: true,
    expected_revenue_change_percent: true,
    confidence: true,
    reasons: true,
    reasons_bn: true,
    factors: true,
    generated_at: true,
    decided_by: true,
    decided_at: true,
    decision_note: true,
    applied_price: true,
} satisfies Prisma.PriceSuggestionSelect;

type SuggestionRow = Prisma.PriceSuggestionGetPayload<{ select: typeof suggestionSelect }>;

const actionOf = (s: Pick<SuggestionRow, "change_percent">) => (s.change_percent > 0 ? "RAISE" : s.change_percent < 0 ? "LOWER" : "HOLD");

const loadEvents = (scope: IInsightsScope, eventId?: string) =>
    prisma.event.findMany({
        where: pricedEventWhere(scope, eventId),
        select: { id: true, title: true, per_person_price: true, capacity: true, pricing_setting: { select: { max_change_percent: true, base_price: true } } },
        orderBy: { createdAt: "asc" },
    });

/**
 * Makes sure every event in scope has a fresh suggestion. `force` regenerates all (manual refresh).
 * Returns the number of new suggestions.
 */
export const ensureSuggestions = async (scope: IInsightsScope, options: { force?: boolean | undefined; eventId?: string | undefined; actorId?: string | undefined; now?: Date | undefined } = {}) => {
    const now = options.now ?? new Date();
    const t = now.getTime();
    const events = await loadEvents(scope, options.eventId);
    if (events.length === 0) return 0;
    const ids = events.map((e) => e.id);
    const latest = await prisma.priceSuggestion.findMany({
        where: { event_id: { in: ids } },
        orderBy: { generated_at: "desc" },
        distinct: ["event_id"],
        select: suggestionSelect,
    });
    const latestBy = new Map(latest.map((s) => [s.event_id, s]));

    const stale = events.filter((e) => {
        const last = latestBy.get(e.id);
        if (options.force || !last) return true;
        if (last.status === PriceSuggestionStatus.OPEN && last.current_price !== e.per_person_price) return true; // price changed by hand
        return t - last.generated_at.getTime() > SUGGESTION_TTL_MS;
    });
    if (stale.length === 0) return 0;

    const since = new Date(t - 365 * DAY_MS);
    const until = new Date(t + LOOKAHEAD_DAYS * DAY_MS);
    const staleIds = new Set(stale.map((e) => e.id));
    const [bookings, slots] = await Promise.all([loadBookings(scope, since, options.eventId), loadSlots(scope, since, until, options.eventId)]);
    const byEvent = new Map<string, IEventStats>();
    for (const id of staleIds) byEvent.set(id, { bookings: [], pastSlots: [], upcomingSlots: [] });
    for (const b of bookings) byEvent.get(b.event_id)?.bookings.push(b);
    for (const s of slots) {
        const stats = byEvent.get(s.event_id);
        if (!stats) continue;
        if (s.start_at.getTime() < t) stats.pastSlots.push(s);
        else stats.upcomingSlots.push(s);
    }

    const logs: IAiLogEntry[] = [];
    let created = 0;
    for (const event of stale) {
        const started = Date.now();
        const input = buildPricingInput(event, byEvent.get(event.id)!, now);
        const result = suggestPrice(input);
        const last = latestBy.get(event.id);
        const recentlyIgnored =
            !options.force &&
            last?.status === PriceSuggestionStatus.IGNORED &&
            last.suggested_price === result.suggested_price &&
            last.current_price === event.per_person_price &&
            t - (last.decided_at ?? last.generated_at).getTime() < IGNORE_QUIET_MS;
        if (recentlyIgnored) continue;

        await prisma.$transaction(async (tx) => {
            await tx.priceSuggestion.updateMany({
                where: { event_id: event.id, status: PriceSuggestionStatus.OPEN },
                data: { status: PriceSuggestionStatus.EXPIRED },
            });
            await tx.priceSuggestion.create({
                data: {
                    event_id: event.id,
                    current_price: result.current_price,
                    suggested_price: result.suggested_price,
                    band_low: result.band_low,
                    band_high: result.band_high,
                    min_allowed: result.min_allowed,
                    max_allowed: result.max_allowed,
                    change_percent: result.change_percent,
                    expected_revenue_change_percent: result.expected_revenue_change_percent,
                    confidence: result.confidence,
                    reasons: result.reasons,
                    reasons_bn: result.reasons_bn,
                    factors: JSON.parse(JSON.stringify({ ...input, adjustments: result.adjustments })) as Prisma.InputJsonValue,
                    generated_at: now,
                },
            });
        });
        created++;
        logs.push({
            agent: AGENT,
            action: "suggest_price",
            provider: "rules",
            ref_type: "event",
            ref_id: event.id,
            input,
            output: { action: result.action, suggested_price: result.suggested_price, change_percent: result.change_percent, revenue: result.expected_revenue_change_percent },
            duration_ms: Date.now() - started,
            actor_id: options.actorId ?? null,
        });
    }
    await writeAiLogs(logs);
    return created;
};

const listPricing = async (actor: IInsightsActor, query: { owner_id?: string | undefined; event_id?: string | undefined }) => {
    const scope = await resolveScope(actor, query.owner_id);
    await ensureSuggestions(scope, { eventId: query.event_id, actorId: actor.id });
    return pricingOverview(scope, query.event_id);
};

const pricingOverview = async (scope: IInsightsScope, eventId?: string) => {
    const events = await loadEvents(scope, eventId);
    const ids = events.map((e) => e.id);
    const [latest, history] = await Promise.all([
        prisma.priceSuggestion.findMany({ where: { event_id: { in: ids } }, orderBy: { generated_at: "desc" }, distinct: ["event_id"], select: suggestionSelect }),
        prisma.priceSuggestion.findMany({
            where: { event_id: { in: ids }, status: { in: [PriceSuggestionStatus.ACCEPTED, PriceSuggestionStatus.IGNORED] } },
            orderBy: { decided_at: "desc" },
            take: 10,
            select: { ...suggestionSelect, event: { select: { title: true } } },
        }),
    ]);
    const latestBy = new Map(latest.map((s) => [s.event_id, s]));
    const rows = events.map((e) => {
        const s = latestBy.get(e.id) ?? null;
        return {
            event: { id: e.id, title: e.title, per_person_price: e.per_person_price },
            settings: {
                max_change_percent: e.pricing_setting?.max_change_percent ?? DEFAULT_MAX_CHANGE_PERCENT,
                base_price: e.pricing_setting?.base_price ?? null,
            },
            suggestion: s ? { ...s, action: actionOf(s) } : null,
        };
    });
    const open = rows.filter((r) => r.suggestion?.status === PriceSuggestionStatus.OPEN && r.suggestion.action !== "HOLD");
    return {
        events: rows,
        summary: {
            events: rows.length,
            open: open.length,
            raise: open.filter((r) => r.suggestion!.action === "RAISE").length,
            lower: open.filter((r) => r.suggestion!.action === "LOWER").length,
        },
        recent_decisions: history.map((h) => ({ ...h, action: actionOf(h) })),
        note: "Suggestions are statistical estimates from your bookings and slots. Prices change only when you accept.",
    };
};

const refresh = async (actor: IInsightsActor, query: { owner_id?: string | undefined; event_id?: string | undefined }) => {
    const scope = await resolveScope(actor, query.owner_id);
    const created = await ensureSuggestions(scope, { force: true, eventId: query.event_id, actorId: actor.id });
    return { created, ...(await pricingOverview(scope, query.event_id)) };
};

const loadForDecision = async (id: string, actor: IInsightsActor) => {
    const suggestion = await prisma.priceSuggestion.findUnique({
        where: { id },
        select: { ...suggestionSelect, event: { select: { id: true, title: true, per_person_price: true, owner: { select: { user_id: true } } } } },
    });
    if (!suggestion) throw new AppError(status.NOT_FOUND, "Price suggestion not found");
    if (actor.role === Role.OWNER && suggestion.event.owner.user_id !== actor.id) throw new AppError(status.NOT_FOUND, "Price suggestion not found");
    if (suggestion.status !== PriceSuggestionStatus.OPEN) {
        throw new AppError(status.CONFLICT, `This suggestion was already ${suggestion.status.toLowerCase()}`);
    }
    return suggestion;
};

/** Owner/admin accepts: the event price becomes the suggested price (guarded against concurrent price edits). */
const accept = async (id: string, actor: IInsightsActor, note?: string | undefined, now: Date = new Date()) => {
    const s = await loadForDecision(id, actor);
    if (s.change_percent === 0 || s.suggested_price === s.current_price) {
        throw new AppError(status.BAD_REQUEST, "This suggestion keeps the current price — there is nothing to apply");
    }
    if (now.getTime() - s.generated_at.getTime() > ACCEPT_WINDOW_MS) {
        throw new AppError(status.CONFLICT, "This suggestion is out of date. Refresh the suggestions first.");
    }
    const price = roundMoney(s.suggested_price);
    await prisma.$transaction(async (tx) => {
        const moved = await tx.event.updateMany({ where: { id: s.event_id, per_person_price: s.current_price, isDeleted: false }, data: { per_person_price: price } });
        if (moved.count !== 1) throw new AppError(status.CONFLICT, "The price was changed since this suggestion was made. Refresh the suggestions first.");
        const marked = await tx.priceSuggestion.updateMany({
            where: { id: s.id, status: PriceSuggestionStatus.OPEN },
            data: { status: PriceSuggestionStatus.ACCEPTED, decided_by: actor.id, decided_at: now, decision_note: note ?? null, applied_price: price },
        });
        if (marked.count !== 1) throw new AppError(status.CONFLICT, "This suggestion was already decided by someone else");
    });
    await writeAiLog({
        agent: AGENT,
        action: "decision",
        provider: "human",
        ref_type: "price_suggestion",
        ref_id: s.id,
        input: { event_id: s.event_id, current_price: s.current_price, suggested_price: s.suggested_price },
        output: { decision: "ACCEPTED", applied_price: price, note: note ?? null },
        actor_id: actor.id,
    });
    return { id: s.id, status: PriceSuggestionStatus.ACCEPTED, event_id: s.event_id, event_title: s.event.title, old_price: s.current_price, new_price: price };
};

const ignore = async (id: string, actor: IInsightsActor, note?: string | undefined, now: Date = new Date()) => {
    const s = await loadForDecision(id, actor);
    const marked = await prisma.priceSuggestion.updateMany({
        where: { id: s.id, status: PriceSuggestionStatus.OPEN },
        data: { status: PriceSuggestionStatus.IGNORED, decided_by: actor.id, decided_at: now, decision_note: note ?? null },
    });
    if (marked.count !== 1) throw new AppError(status.CONFLICT, "This suggestion was already decided by someone else");
    await writeAiLog({
        agent: AGENT,
        action: "decision",
        provider: "human",
        ref_type: "price_suggestion",
        ref_id: s.id,
        input: { event_id: s.event_id, current_price: s.current_price, suggested_price: s.suggested_price },
        output: { decision: "IGNORED", note: note ?? null },
        actor_id: actor.id,
    });
    return { id: s.id, status: PriceSuggestionStatus.IGNORED, event_id: s.event_id };
};

/** Owner limits for one event (± percent around a base price). The open suggestion is recomputed. */
const updateSettings = async (eventId: string, actor: IInsightsActor, payload: { max_change_percent?: number | undefined; base_price?: number | null | undefined }) => {
    const event = await prisma.event.findFirst({
        where: { id: eventId, isDeleted: false, ...(actor.role === Role.OWNER ? { owner: { user_id: actor.id } } : {}) },
        select: { id: true, owner_id: true },
    });
    if (!event) throw new AppError(status.NOT_FOUND, "Event not found");
    const data = {
        ...(payload.max_change_percent !== undefined ? { max_change_percent: payload.max_change_percent } : {}),
        ...(payload.base_price !== undefined ? { base_price: payload.base_price === null ? null : roundMoney(payload.base_price) } : {}),
        updated_by: actor.id,
    };
    const setting = await prisma.eventPricingSetting.upsert({ where: { event_id: eventId }, create: { event_id: eventId, ...data }, update: data });
    await prisma.priceSuggestion.updateMany({ where: { event_id: eventId, status: PriceSuggestionStatus.OPEN }, data: { status: PriceSuggestionStatus.EXPIRED } });
    await ensureSuggestions({ ownerId: event.owner_id, ownerName: null }, { force: true, eventId, actorId: actor.id });
    return setting;
};

export const pricingService = { listPricing, refresh, accept, ignore, updateSettings, ensureSuggestions, pricingOverview };
