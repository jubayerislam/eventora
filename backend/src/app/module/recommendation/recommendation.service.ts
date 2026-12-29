/**
 * B1: recommendation service. Scores are pre-computed into the `recommendation` table (nightly by the scheduler,
 * or by an admin), and computed live when no pre-computed rows exist yet. Availability and weather (B2) are applied
 * at read time because they change during the day.
 */
import { Prisma } from "../../../generated/prisma/client.js";
import {
    BookingStatus,
    RecommendationKind,
    Role,
    SafetyAlertStatus,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { publicEventSelect, publicEventWhere } from "../event/event.service.js";
import { withSlotSummary } from "../slot/slot.service.js";
import {
    applyLiveAdjustments,
    buildEngine,
    evaluateHoldout,
    type Engine,
    type PopularityStat,
    type RecBooking,
    type RecEvent,
    type SafetyLevelLike,
    type ScoredItem,
    recommendForCustomer,
    recommendPopular,
    recommendSimilar,
} from "./recommendation.engine.js";

/** Bookings that show real interest (holds that expired or were cancelled are ignored) */
const SIGNAL_STATUSES = [BookingStatus.PAYMENT_SUBMITTED, BookingStatus.CONFIRMED, BookingStatus.COMPLETED];
const ACTIVE_STATUSES = [BookingStatus.PENDING, BookingStatus.PAYMENT_SUBMITTED, BookingStatus.CONFIRMED];
const POPULARITY_WINDOW_DAYS = 30;
const GLOBAL_SUBJECT = "global";
/** Stored per subject; extra head-room because full / past events are dropped at read time */
const STORE_USER = 30;
const STORE_SIMILAR = 20;
const STORE_POPULAR = 50;
export const MAX_RECOMMENDATIONS = 24;

const recEventSelect = {
    id: true,
    category_id: true,
    tags: true,
    per_person_price: true,
    latitude: true,
    longitude: true,
    location: true,
    average_rating: true,
    total_reviews: true,
} satisfies Prisma.EventSelect;

const loadEngine = async (now = new Date()): Promise<Engine> => {
    const since = new Date(now.getTime() - POPULARITY_WINDOW_DAYS * 86_400_000);
    const [events, bookings, recent] = await Promise.all([
        prisma.event.findMany({ where: publicEventWhere, select: recEventSelect }),
        prisma.booking.findMany({
            where: { status: { in: SIGNAL_STATUSES } },
            select: { customer_id: true, event_id: true, createdAt: true },
        }),
        prisma.booking.groupBy({
            by: ["event_id"],
            where: { status: { in: SIGNAL_STATUSES }, createdAt: { gte: since } },
            _count: { _all: true },
        }),
    ]);
    const recentByEvent = new Map(recent.map((r) => [r.event_id, r._count._all]));
    const popularity: PopularityStat[] = events.map((e) => ({
        event_id: e.id,
        recent_bookings: recentByEvent.get(e.id) ?? 0,
        average_rating: e.average_rating,
        total_reviews: e.total_reviews,
    }));
    return buildEngine({ events: events as RecEvent[], bookings: bookings as RecBooking[], popularity, now });
};

const toRows = (kind: RecommendationKind, subjectId: string, items: ScoredItem[], computedAt: Date) =>
    items.map((item, index) => ({
        kind,
        subject_id: subjectId,
        event_id: item.event_id,
        score: item.score,
        rank: index + 1,
        components: item.components,
        reasons: item.reasons,
        computed_at: computedAt,
    }));

/** Rebuilds every pre-computed recommendation (nightly job / admin "recompute"). */
const recomputeAll = async () => {
    const started = Date.now();
    const now = new Date();
    const engine = await loadEngine(now);

    const rows: Prisma.RecommendationCreateManyInput[] = [];
    rows.push(...toRows(RecommendationKind.POPULAR, GLOBAL_SUBJECT, recommendPopular(engine, STORE_POPULAR), now));
    for (const eventId of engine.eventIds) {
        rows.push(...toRows(RecommendationKind.SIMILAR, eventId, recommendSimilar(engine, eventId, STORE_SIMILAR), now));
    }
    let customers = 0;
    for (const customerId of engine.byCustomer.keys()) {
        const items = recommendForCustomer(engine, customerId, STORE_USER);
        if (items.length === 0) continue;
        customers++;
        rows.push(...toRows(RecommendationKind.USER, customerId, items, now));
    }

    await prisma.$transaction(
        async (tx) => {
            await tx.recommendation.deleteMany({});
            for (let i = 0; i < rows.length; i += 1000) {
                await tx.recommendation.createMany({ data: rows.slice(i, i + 1000) });
            }
        },
        { timeout: 60_000 },
    );

    return {
        events: engine.eventIds.length,
        customers,
        bookings: engine.bookings.length,
        rows: rows.length,
        computed_at: now,
        duration_ms: Date.now() - started,
    };
};

/** Scheduler helper: recompute when nothing was computed in the last `maxAgeHours`. */
const recomputeIfStale = async (maxAgeHours = 24) => {
    const latest = await prisma.recommendation.findFirst({
        orderBy: { computed_at: "desc" },
        select: { computed_at: true },
    });
    if (latest && Date.now() - latest.computed_at.getTime() < maxAgeHours * 3_600_000) return null;
    return recomputeAll();
};

type StoredItem = Pick<ScoredItem, "event_id" | "score" | "reasons">;

const storedItems = async (kind: RecommendationKind, subjectId: string): Promise<StoredItem[]> =>
    prisma.recommendation.findMany({
        where: { kind, subject_id: subjectId },
        orderBy: { rank: "asc" },
        select: { event_id: true, score: true, reasons: true },
    });

/**
 * Loads the public events, drops full / past ones, pushes weather-risky ones down (B2) and returns the top `limit`.
 */
const hydrate = async (items: StoredItem[], limit: number, exclude: Set<string> = new Set()) => {
    const candidates = items.filter((item) => !exclude.has(item.event_id));
    if (candidates.length === 0) return [];

    const events = await prisma.event.findMany({
        where: { AND: [{ id: { in: candidates.map((c) => c.event_id) } }, publicEventWhere] },
        select: publicEventSelect,
    });
    const withSummary = await withSlotSummary(events);

    const nextSlotIds = withSummary.map((e) => e.next_slot_id).filter((id): id is string => Boolean(id));
    const alerts = nextSlotIds.length
        ? await prisma.safetyAlert.findMany({
              where: { slot_id: { in: nextSlotIds }, status: { not: SafetyAlertStatus.CANCELLED } },
              select: { slot_id: true, level: true },
          })
        : [];
    const levelBySlot = new Map(alerts.map((a) => [a.slot_id, a.level as SafetyLevelLike]));
    const byId = new Map(withSummary.map((e) => [e.id, e]));

    const result = [];
    for (const item of candidates) {
        const event = byId.get(item.event_id);
        if (!event) continue;
        const safety = event.next_slot_id ? (levelBySlot.get(event.next_slot_id) ?? null) : null;
        const score = applyLiveAdjustments(item.score, {
            available: Boolean(event.next_slot_id) && event.upcoming_remaining_seats > 0,
            safety,
        });
        if (score === null) continue;
        result.push({ ...event, recommendation: { score, reasons: item.reasons, safety_level: safety } });
    }
    return result.sort((a, b) => b.recommendation.score - a.recommendation.score).slice(0, limit);
};

/**
 * "Recommended for you". Logged-in customers with bookings get personal results (content + collaborative +
 * popularity); everyone else the popularity fallback.
 */
const getForYou = async (user: { id: string; role: Role } | undefined, limit: number) => {
    if (user?.role === Role.CUSTOMER) {
        const customer = await prisma.customer.findUnique({ where: { user_id: user.id }, select: { id: true } });
        if (customer) {
            const [booked, active] = await Promise.all([
                prisma.booking.count({ where: { customer_id: customer.id, status: { in: SIGNAL_STATUSES } } }),
                prisma.booking.findMany({
                    where: { customer_id: customer.id, status: { in: ACTIVE_STATUSES } },
                    select: { event_id: true },
                    distinct: ["event_id"],
                }),
            ]);
            if (booked > 0) {
                let items: StoredItem[] = await storedItems(RecommendationKind.USER, customer.id);
                if (items.length === 0) {
                    // booked after the last nightly run → compute live
                    items = recommendForCustomer(await loadEngine(), customer.id, STORE_USER);
                }
                const data = await hydrate(items, limit, new Set(active.map((b) => b.event_id)));
                if (data.length > 0) return { strategy: "personal" as const, data };
            }
        }
    }

    let items: StoredItem[] = await storedItems(RecommendationKind.POPULAR, GLOBAL_SUBJECT);
    if (items.length === 0) items = recommendPopular(await loadEngine(), STORE_POPULAR);
    return { strategy: "popular" as const, data: await hydrate(items, limit) };
};

/** "People who booked this also booked" for an event page. */
const getSimilar = async (eventId: string, limit: number) => {
    let items: StoredItem[] = await storedItems(RecommendationKind.SIMILAR, eventId);
    if (items.length === 0) {
        const engine = await loadEngine();
        if (!engine.vectors.has(eventId)) return [];
        items = recommendSimilar(engine, eventId, STORE_SIMILAR);
    }
    return hydrate(items, limit, new Set([eventId]));
};

/** Admin: offline evaluation (newest 20% of bookings held out) + table status. */
const evaluate = async (k: number) => {
    const [events, bookings] = await Promise.all([
        prisma.event.findMany({ where: { isDeleted: false }, select: recEventSelect }),
        prisma.booking.findMany({
            where: { status: { in: SIGNAL_STATUSES } },
            select: { customer_id: true, event_id: true, createdAt: true },
        }),
    ]);
    return evaluateHoldout(events as RecEvent[], bookings as RecBooking[], k);
};

const getStatus = async () => {
    const [groups, latest] = await Promise.all([
        prisma.recommendation.groupBy({ by: ["kind"], _count: { _all: true } }),
        prisma.recommendation.findFirst({ orderBy: { computed_at: "desc" }, select: { computed_at: true } }),
    ]);
    const counts = Object.fromEntries(Object.values(RecommendationKind).map((k) => [k, 0])) as Record<
        RecommendationKind,
        number
    >;
    for (const g of groups) counts[g.kind] = g._count._all;
    return { counts, computed_at: latest?.computed_at ?? null };
};

export const recommendationService = { recomputeAll, recomputeIfStale, getForYou, getSimilar, evaluate, getStatus };
