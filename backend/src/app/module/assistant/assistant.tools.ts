/**
 * B6 tool registry — the ONLY functions the customer assistant (rule router or LLM) can run.
 *
 * Rules (FEATURE_SPEC §3 / B6):
 *  - every tool is read-only: only prisma findFirst / findMany / findUnique / count and the A4 search query.
 *    No create / update / delete / upsert — not even the "create settings row on first use" helpers;
 *  - the arguments are validated with a strict zod schema (unknown keys such as `user_id` are rejected);
 *  - the caller's identity comes from the session (IToolContext), never from the arguments, so
 *    get_my_bookings can only ever return the logged-in customer's own bookings;
 *  - results carry only what the answer needs (no phone numbers, e-mails, ticket codes or payment details).
 */
import { z } from "zod";
import { BookingStatus, CancellationPolicy, SafetyLevel, SlotStatus } from "../../../generated/prisma/enums.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { REFUND_POLICY_TIERS, REFUND_TIER_HOURS } from "../../utils/refundPolicy.js";
import { publicEventWhere, searchEventIds } from "../event/event.service.js";
import { singleBusinessOwnerId } from "../siteSettings/siteSettings.service.js";
import { searchFaq } from "./assistant.faq.js";
import { addDays, dhakaToday } from "./assistant.nlp.js";

export interface IToolContext {
    /** Logged-in user id (from the session), or null for guests */
    userId: string | null;
    now: Date;
}

export interface IAssistantTool<S extends z.ZodType = z.ZodType> {
    name: string;
    description: string;
    /** Always true: the registry refuses to register anything else */
    readOnly: true;
    input: S;
    run(args: z.infer<S>, ctx: IToolContext): Promise<unknown>;
}

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const DHAKA_OFFSET = "+06:00";
const dayStart = (d: string) => new Date(`${d}T00:00:00.000${DHAKA_OFFSET}`);
const dayEnd = (d: string) => new Date(`${d}T23:59:59.999${DHAKA_OFFSET}`);
const eventUrl = (id: string) => `/event/${id}`;
const bookUrl = (slotId: string) => `/booking?slot_id=${slotId}`;

/** C3 site mode, read without the "create on first use" upsert. */
const siteModeWhere = async (): Promise<Prisma.EventWhereInput> => {
    const settings = await prisma.siteSetting.findUnique({ where: { id: "default" }, select: { mode: true, single_owner_id: true } });
    const ownerId = settings ? singleBusinessOwnerId(settings) : null;
    return ownerId ? { owner_id: ownerId } : {};
};

const slotWindow = (now: Date, from?: string, to?: string): Prisma.DateTimeFilter<"EventSlot"> => {
    const start = from ? dayStart(from) : now;
    const filter: Prisma.DateTimeFilter<"EventSlot"> = { gt: start > now ? start : now };
    if (to) filter.lte = dayEnd(to);
    return filter;
};

/** Best public event for a free-text name (A4 full-text search), or null. */
const resolveEvent = async (query: string, extraWhere: Prisma.EventWhereInput) => {
    const ranks = await searchEventIds(query);
    if (ranks.size === 0) return { event: null, others: [] as string[] };
    const candidates = await prisma.event.findMany({
        where: { AND: [publicEventWhere, extraWhere, { id: { in: [...ranks.keys()] } }] },
        select: { id: true, title: true, location: true, per_person_price: true, cancellation_policy: true, average_rating: true },
        take: 50,
    });
    candidates.sort((a, b) => (ranks.get(b.id) ?? 0) - (ranks.get(a.id) ?? 0) || b.average_rating - a.average_rating);
    return { event: candidates[0] ?? null, others: candidates.slice(1, 4).map((e) => e.title) };
};

/* --------------------------------- Tools ------------------------------------ */

const searchEventsInput = z
    .object({
        query: z.string().trim().min(1).max(60).optional().describe("Activity or event name, e.g. 'surf', 'jet ski'"),
        date_from: DATE.optional().describe("First day (Asia/Dhaka)"),
        date_to: DATE.optional().describe("Last day (Asia/Dhaka)"),
        min_price: z.number().min(0).max(10_000_000).optional(),
        max_price: z.number().min(0).max(10_000_000).optional().describe("Max price per person in BDT"),
        guests: z.number().int().min(1).max(50).optional().describe("Seats needed in one slot"),
        category: z.string().regex(/^[a-z0-9-]{1,60}$/).optional().describe("Category slug, e.g. water-sports, island-tour"),
        location: z.string().trim().min(1).max(60).optional().describe("Place, e.g. Inani, St. Martin"),
        sort: z.enum(["relevance", "price", "rating"]).optional(),
        limit: z.number().int().min(1).max(5).optional(),
    })
    .strict();

const searchEvents: IAssistantTool<typeof searchEventsInput> = {
    name: "search_events",
    description: "Search public, bookable events that still have open seats (by text, date range, price, guests, category, location).",
    readOnly: true,
    input: searchEventsInput,
    async run(args, ctx) {
        const limit = args.limit ?? 5;
        const seats = args.guests ?? 1;
        const slotWhere: Prisma.EventSlotWhereInput = {
            status: SlotStatus.OPEN,
            start_at: slotWindow(ctx.now, args.date_from, args.date_to),
            remaining_seats: { gte: seats },
        };
        const and: Prisma.EventWhereInput[] = [publicEventWhere, await siteModeWhere(), { slots: { some: slotWhere } }];
        if (args.min_price !== undefined || args.max_price !== undefined) {
            and.push({ per_person_price: { ...(args.min_price !== undefined ? { gte: args.min_price } : {}), ...(args.max_price !== undefined ? { lte: args.max_price } : {}) } });
        }
        if (args.category) and.push({ category: { slug: args.category } });
        if (args.location) and.push({ location: { contains: args.location, mode: "insensitive" } });

        let ranks: Map<string, number> | null = null;
        if (args.query) {
            ranks = await searchEventIds(args.query);
            if (ranks.size === 0) return { total: 0, events: [], applied: args };
            and.push({ id: { in: [...ranks.keys()] } });
        }
        const where: Prisma.EventWhereInput = { AND: and };
        const sort = args.sort ?? (ranks ? "relevance" : "rating");
        const orderBy: Prisma.EventOrderByWithRelationInput[] =
            sort === "price" ? [{ per_person_price: "asc" }, { id: "asc" }] : [{ average_rating: "desc" }, { id: "asc" }];

        const [rows, total] = await Promise.all([
            prisma.event.findMany({
                where,
                orderBy,
                take: sort === "relevance" ? 50 : limit,
                select: {
                    id: true,
                    title: true,
                    location: true,
                    per_person_price: true,
                    average_rating: true,
                    total_reviews: true,
                    category: { select: { name: true, name_bn: true, slug: true } },
                    slots: {
                        where: slotWhere,
                        orderBy: { start_at: "asc" },
                        take: 3,
                        select: { id: true, start_at: true, end_at: true, remaining_seats: true },
                    },
                },
            }),
            prisma.event.count({ where }),
        ]);
        if (sort === "relevance" && ranks) rows.sort((a, b) => (ranks.get(b.id) ?? 0) - (ranks.get(a.id) ?? 0) || b.average_rating - a.average_rating);

        return {
            total,
            applied: args,
            events: rows.slice(0, limit).map((e) => ({
                id: e.id,
                title: e.title,
                location: e.location,
                price: e.per_person_price,
                rating: e.average_rating,
                reviews: e.total_reviews,
                category: e.category,
                url: eventUrl(e.id),
                next_slots: e.slots.map((s) => ({ id: s.id, start_at: s.start_at, end_at: s.end_at, remaining_seats: s.remaining_seats, book_url: bookUrl(s.id) })),
            })),
        };
    },
};

const eventSlotsInput = z
    .object({
        event_id: z.uuid().optional(),
        query: z.string().trim().min(1).max(60).optional().describe("Event name if the id is unknown"),
        date_from: DATE.optional(),
        date_to: DATE.optional(),
        guests: z.number().int().min(1).max(50).optional(),
    })
    .strict()
    .refine((v) => v.event_id || v.query, "event_id or query is required");

const getEventSlots: IAssistantTool<typeof eventSlotsInput> = {
    name: "get_event_slots",
    description: "Open date/time slots (with free seats) of one public event, found by id or by name.",
    readOnly: true,
    input: eventSlotsInput,
    async run(args, ctx) {
        const mode = await siteModeWhere();
        let event: { id: string; title: string; location: string | null; per_person_price: number } | null = null;
        let others: string[] = [];
        if (args.event_id) {
            event = await prisma.event.findFirst({
                where: { AND: [publicEventWhere, mode, { id: args.event_id }] },
                select: { id: true, title: true, location: true, per_person_price: true },
            });
        } else if (args.query) {
            const resolved = await resolveEvent(args.query, mode);
            event = resolved.event;
            others = resolved.others;
        }
        if (!event) return { event: null, slots: [] };

        const slots = await prisma.eventSlot.findMany({
            where: {
                event_id: event.id,
                status: SlotStatus.OPEN,
                start_at: slotWindow(ctx.now, args.date_from, args.date_to),
                remaining_seats: { gte: args.guests ?? 1 },
            },
            orderBy: { start_at: "asc" },
            take: 6,
            select: { id: true, start_at: true, end_at: true, remaining_seats: true, capacity: true },
        });
        return {
            event: { id: event.id, title: event.title, location: event.location, price: event.per_person_price, url: eventUrl(event.id) },
            other_matches: others,
            slots: slots.map((s) => ({ ...s, book_url: bookUrl(s.id) })),
        };
    },
};

const policyInput = z
    .object({
        event_id: z.uuid().optional(),
        query: z.string().trim().min(1).max(60).optional().describe("Event name, to get that event's policy"),
    })
    .strict();

const getPolicy: IAssistantTool<typeof policyInput> = {
    name: "get_policy",
    description: "Cancellation & refund policy (A6): the platform default, or one event's policy with its refund tiers.",
    readOnly: true,
    input: policyInput,
    async run(args) {
        const settings = await prisma.paymentSettings.findUnique({ where: { id: "default" }, select: { default_cancellation_policy: true } });
        const platformDefault = settings?.default_cancellation_policy ?? CancellationPolicy.MODERATE;
        let event: { id: string; title: string; cancellation_policy: CancellationPolicy | null } | null = null;
        if (args.event_id) {
            event = await prisma.event.findFirst({ where: { AND: [publicEventWhere, { id: args.event_id }] }, select: { id: true, title: true, cancellation_policy: true } });
        } else if (args.query) {
            const resolved = await resolveEvent(args.query, await siteModeWhere());
            event = resolved.event ? { id: resolved.event.id, title: resolved.event.title, cancellation_policy: resolved.event.cancellation_policy } : null;
        }
        const policy = event?.cancellation_policy ?? platformDefault;
        const tiers = (p: CancellationPolicy) => {
            const [early, middle, late] = REFUND_POLICY_TIERS[p];
            return { early_percent: early, middle_percent: middle, late_percent: late };
        };
        return {
            event: event ? { id: event.id, title: event.title, url: eventUrl(event.id) } : null,
            policy,
            tiers: tiers(policy),
            tier_hours: REFUND_TIER_HOURS,
            platform_default: platformDefault,
            all_policies: Object.fromEntries(Object.values(CancellationPolicy).map((p) => [p, tiers(p)])),
            organiser_cancel_percent: 100,
            after_start_percent: 0,
        };
    },
};

const faqInput = z.object({ query: z.string().trim().min(1).max(300) }).strict();

const getFaq: IAssistantTool<typeof faqInput> = {
    name: "get_faq",
    description: "Knowledge base: booking steps, payment (bKash/Nagad/Rocket/card), refunds, e-tickets, account, becoming an owner, contact.",
    readOnly: true,
    input: faqInput,
    async run(args) {
        return {
            results: searchFaq(args.query, 3).map(({ doc, score }) => ({
                id: doc.id,
                score,
                title_en: doc.title_en,
                title_bn: doc.title_bn,
                answer_en: doc.answer_en,
                answer_bn: doc.answer_bn,
                link: doc.link ?? null,
            })),
        };
    },
};

const weatherInput = z
    .object({
        date_from: DATE.optional(),
        date_to: DATE.optional(),
        event_id: z.uuid().optional(),
        query: z.string().trim().min(1).max(60).optional().describe("Event name to check"),
    })
    .strict();

const LEVEL_ORDER: Record<SafetyLevel, number> = { SAFE: 0, CAUTION: 1, UNSAFE: 2 };

const getWeatherRisk: IAssistantTool<typeof weatherInput> = {
    name: "get_weather_risk",
    description: "Sea-safety status (B2): the admin's port signal and the latest risk level of upcoming water-activity slots.",
    readOnly: true,
    input: weatherInput,
    async run(args, ctx) {
        const settings = await prisma.weatherSettings.findUnique({
            where: { id: "default" },
            select: { signal_level: true, signal_unsafe_level: true, signal_note: true, last_run_at: true, stale_after_minutes: true },
        });
        const today = dhakaToday(ctx.now);
        const from = args.date_from ?? today;
        const to = args.date_to ?? (args.date_from ? args.date_from : addDays(today, 2));
        // one event by id, or every event matching the name ("surf" → all surf events)
        let eventFilter: Prisma.SafetyAlertWhereInput = {};
        if (args.event_id) eventFilter = { event_id: args.event_id };
        else if (args.query) eventFilter = { event_id: { in: [...(await searchEventIds(args.query)).keys()].slice(0, 200) } };
        const alerts = await prisma.safetyAlert.findMany({
            where: {
                ...eventFilter,
                event: publicEventWhere,
                slot: { status: SlotStatus.OPEN, start_at: slotWindow(ctx.now, from, to) },
            },
            orderBy: { slot: { start_at: "asc" } },
            take: 200,
            select: {
                level: true,
                reasons: true,
                reasons_bn: true,
                stale: true,
                assessed_at: true,
                location_name: true,
                slot: { select: { id: true, start_at: true } },
                event: { select: { id: true, title: true } },
            },
        });
        const counts = { SAFE: 0, CAUTION: 0, UNSAFE: 0 };
        let worst: SafetyLevel | null = null;
        for (const a of alerts) {
            counts[a.level] += 1;
            if (worst === null || LEVEL_ORDER[a.level] > LEVEL_ORDER[worst]) worst = a.level;
        }
        const signal = settings?.signal_level ?? 0;
        const signalUnsafe = settings?.signal_unsafe_level ?? 3;
        return {
            range: { from, to },
            subject: args.query ?? (args.event_id ? (alerts[0]?.event.title ?? null) : null),
            signal_level: signal,
            signal_in_force: signal >= signalUnsafe,
            signal_note: settings?.signal_note ?? null,
            assessed_slots: alerts.length,
            counts,
            worst_level: signal >= signalUnsafe ? SafetyLevel.UNSAFE : worst,
            last_run_at: settings?.last_run_at ?? null,
            risky: alerts
                .filter((a) => a.level !== SafetyLevel.SAFE)
                .sort((a, b) => LEVEL_ORDER[b.level] - LEVEL_ORDER[a.level])
                .slice(0, 5)
                .map((a) => ({
                    event_title: a.event.title,
                    event_url: eventUrl(a.event.id),
                    start_at: a.slot.start_at,
                    level: a.level,
                    location: a.location_name,
                    reasons: a.reasons.slice(0, 2),
                    reasons_bn: a.reasons_bn.slice(0, 2),
                    stale: a.stale,
                })),
        };
    },
};

const myBookingsInput = z.object({}).strict();

const ACTIVE_STATUSES: BookingStatus[] = [BookingStatus.PENDING, BookingStatus.PAYMENT_SUBMITTED, BookingStatus.CONFIRMED];

const getMyBookings: IAssistantTool<typeof myBookingsInput> = {
    name: "get_my_bookings",
    description: "The logged-in customer's OWN upcoming bookings (takes no arguments; guests must log in).",
    readOnly: true,
    input: myBookingsInput,
    async run(_args, ctx) {
        if (!ctx.userId) return { requires_login: true, bookings: [] };
        const customer = await prisma.customer.findUnique({ where: { user_id: ctx.userId }, select: { id: true, isDeleted: true } });
        if (!customer || customer.isDeleted) return { requires_login: false, not_customer: true, bookings: [] };

        const select = {
            id: true,
            seats: true,
            total_amount: true,
            status: true,
            payment_status: true,
            ticket_issued_at: true,
            refund_status: true,
            event: { select: { title: true, location: true } },
            slot: { select: { start_at: true, end_at: true, status: true } },
        } satisfies Prisma.BookingSelect;

        let upcoming = true;
        let rows = await prisma.booking.findMany({
            where: { customer_id: customer.id, status: { in: ACTIVE_STATUSES }, slot: { start_at: { gt: ctx.now } } },
            orderBy: { slot: { start_at: "asc" } },
            take: 5,
            select,
        });
        if (rows.length === 0) {
            upcoming = false;
            rows = await prisma.booking.findMany({ where: { customer_id: customer.id }, orderBy: { createdAt: "desc" }, take: 3, select });
        }
        return {
            requires_login: false,
            upcoming,
            bookings: rows.map((b) => ({
                id: b.id,
                event_title: b.event.title,
                location: b.event.location,
                start_at: b.slot.start_at,
                end_at: b.slot.end_at,
                slot_cancelled: b.slot.status === SlotStatus.CANCELLED,
                seats: b.seats,
                total_amount: b.total_amount,
                status: b.status,
                payment_status: b.payment_status,
                refund_status: b.refund_status,
                has_ticket: Boolean(b.ticket_issued_at),
                url: `/customer-dashboard/booking/${b.id}`,
                ticket_url: b.ticket_issued_at ? `/customer-dashboard/booking/${b.id}/ticket` : null,
            })),
        };
    },
};

/* -------------------------------- Registry ---------------------------------- */

const buildRegistry = (tools: IAssistantTool[]) => {
    const map = new Map<string, IAssistantTool>();
    for (const tool of tools) {
        if (tool.readOnly !== true) throw new Error(`Assistant tool ${tool.name} must be read-only`);
        map.set(tool.name, Object.freeze(tool));
    }
    return map;
};

export const ASSISTANT_TOOLS: ReadonlyMap<string, IAssistantTool> = buildRegistry([
    searchEvents as unknown as IAssistantTool,
    getEventSlots as unknown as IAssistantTool,
    getPolicy as unknown as IAssistantTool,
    getFaq as unknown as IAssistantTool,
    getWeatherRisk as unknown as IAssistantTool,
    getMyBookings as unknown as IAssistantTool,
]);

export type TToolName = "search_events" | "get_event_slots" | "get_policy" | "get_faq" | "get_weather_risk" | "get_my_bookings";

export type TToolResult = { ok: true; tool: string; data: unknown } | { ok: false; tool: string; error: string };

/** Validates the arguments and runs a registered tool. Never throws. */
export const runTool = async (name: string, rawArgs: unknown, ctx: IToolContext): Promise<TToolResult> => {
    const tool = ASSISTANT_TOOLS.get(name);
    if (!tool) return { ok: false, tool: name, error: "unknown_tool" };
    const parsed = tool.input.safeParse(rawArgs ?? {});
    if (!parsed.success) return { ok: false, tool: name, error: `invalid_arguments: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"} ${i.message}`).join("; ").slice(0, 300)}` };
    try {
        return { ok: true, tool: name, data: await tool.run(parsed.data, ctx) };
    } catch (error) {
        console.error(`[assistant] tool ${name} failed:`, (error as Error)?.message ?? error);
        return { ok: false, tool: name, error: "tool_failed" };
    }
};

/** JSON-schema catalog for the LLM prompt. */
export const toolCatalog = () =>
    [...ASSISTANT_TOOLS.values()].map((t) => ({ name: t.name, description: t.description, parameters: z.toJSONSchema(t.input, { unrepresentable: "any" }) }));
