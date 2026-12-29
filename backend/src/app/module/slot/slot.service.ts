import status from "http-status";
import { BookingStatus, Role, SlotStatus } from "../../../generated/prisma/enums.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import {
    bookedSeatsOf,
    dhakaDateKey,
    dhakaLocalToUtc,
    dhakaTimeKey,
    generateRecurringSlots,
    MAX_SLOTS_PER_REQUEST,
    planCapacityChange,
    SlotGenerationError,
} from "../../utils/slotSchedule.js";
import { publicEventWhere } from "../event/event.service.js";
import { bookingService } from "../booking/booking.service.js";
import { TListSlotsQuery, TRecurringSlotsInput, TSlotInput, TUpdateSlotInput } from "./slot.validation.js";

const MINUTE_MS = 60 * 1000;
const DEFAULT_SLOT_MINUTES = 120;
const MAX_SLOT_MS = 7 * 24 * 60 * MINUTE_MS;
/** Public calendars look at most this far ahead per request */
const PUBLIC_MAX_RANGE_DAYS = 180;
const ACTIVE_BOOKING_STATUSES = [BookingStatus.PENDING, BookingStatus.PAYMENT_SUBMITTED, BookingStatus.CONFIRMED];

export interface ISlotActor {
    id: string;
    role: Role;
}

export const slotSelect = {
    id: true,
    event_id: true,
    start_at: true,
    end_at: true,
    capacity: true,
    remaining_seats: true,
    status: true,
    createdAt: true,
    updatedAt: true,
} satisfies Prisma.EventSlotSelect;

type SlotRow = Prisma.EventSlotGetPayload<{ select: typeof slotSelect }>;

const withBooked = (slot: SlotRow) => ({ ...slot, booked_seats: bookedSeatsOf(slot) });

/** Event the actor may manage (owner of the event or admin). */
const getManageableEvent = async (eventId: string, actor: ISlotActor) => {
    const event = await prisma.event.findUnique({ where: { id: eventId }, include: { owner: true } });
    if (!event || event.isDeleted) throw new AppError(status.NOT_FOUND, "Event not found");
    if (actor.role !== Role.ADMIN && event.owner.user_id !== actor.id) {
        throw new AppError(status.FORBIDDEN, "You are not authorized to manage this event");
    }
    return event;
};

/** Slot (with its event) the actor may manage. */
const getManageableSlot = async (slotId: string, actor: ISlotActor) => {
    const slot = await prisma.eventSlot.findUnique({
        where: { id: slotId },
        include: { event: { include: { owner: true } } },
    });
    if (!slot || slot.event.isDeleted) throw new AppError(status.NOT_FOUND, "Slot not found");
    if (actor.role !== Role.ADMIN && slot.event.owner.user_id !== actor.id) {
        throw new AppError(status.FORBIDDEN, "You are not authorized to manage this slot");
    }
    return slot;
};

/** Normalises one slot input (local date/time in Asia/Dhaka, or ISO instants) into UTC start/end. */
const toInterval = (input: {
    date?: string | undefined;
    start_time?: string | undefined;
    end_time?: string | undefined;
    duration_minutes?: number | undefined;
    start_at?: string | undefined;
    end_at?: string | undefined;
}): { start_at: Date; end_at: Date } => {
    let start: Date;
    let end: Date;

    if (input.start_at && input.end_at) {
        start = new Date(input.start_at);
        end = new Date(input.end_at);
    } else if (input.date && input.start_time) {
        start = dhakaLocalToUtc(input.date, input.start_time);
        if (input.end_time) {
            end = dhakaLocalToUtc(input.date, input.end_time);
            // e.g. 22:00 → 01:00 ends on the next day
            if (end <= start) end = new Date(end.getTime() + 24 * 60 * MINUTE_MS);
        } else {
            end = new Date(start.getTime() + (input.duration_minutes ?? DEFAULT_SLOT_MINUTES) * MINUTE_MS);
        }
    } else {
        throw new AppError(status.BAD_REQUEST, "A slot needs date + start_time, or start_at + end_at");
    }

    if (end <= start) throw new AppError(status.BAD_REQUEST, "Slot end must be after its start");
    if (end.getTime() - start.getTime() > MAX_SLOT_MS) {
        throw new AppError(status.BAD_REQUEST, "A slot can be at most 7 days long");
    }
    return { start_at: start, end_at: end };
};

/**
 * POST /event/:id/slots — creates one or more slots. Past slots are rejected;
 * a slot whose start already exists for this event is skipped (idempotent re-submits).
 */
const createSlots = async (eventId: string, actor: ISlotActor, inputs: TSlotInput[]) => {
    const event = await getManageableEvent(eventId, actor);
    if (inputs.length > MAX_SLOTS_PER_REQUEST) {
        throw new AppError(status.BAD_REQUEST, `At most ${MAX_SLOTS_PER_REQUEST} slots per request`);
    }

    const now = Date.now();
    const intervals = inputs.map((input) => {
        const interval = toInterval(input);
        if (interval.start_at.getTime() <= now) {
            throw new AppError(status.BAD_REQUEST, "Slots must start in the future");
        }
        return { ...interval, capacity: input.capacity ?? event.capacity };
    });

    if (intervals.some((i) => i.capacity < 1)) {
        throw new AppError(status.BAD_REQUEST, "Slot capacity must be at least 1 (set it on the slot or on the event)");
    }

    const existing = await prisma.eventSlot.findMany({
        where: { event_id: eventId, start_at: { in: intervals.map((i) => i.start_at) } },
        select: { start_at: true },
    });
    const seen = new Set(existing.map((s) => s.start_at.getTime()));

    const toCreate: typeof intervals = [];
    for (const interval of intervals) {
        const key = interval.start_at.getTime();
        if (seen.has(key)) continue;
        seen.add(key);
        toCreate.push(interval);
    }

    const created = await prisma.eventSlot.createManyAndReturn({
        data: toCreate.map((i) => ({
            event_id: eventId,
            start_at: i.start_at,
            end_at: i.end_at,
            capacity: i.capacity,
            remaining_seats: i.capacity,
        })),
        select: slotSelect,
    });

    return {
        created: created.length,
        skipped_duplicates: intervals.length - created.length,
        slots: created.sort((a, b) => a.start_at.getTime() - b.start_at.getTime()).map(withBooked),
    };
};

/** POST /event/:id/slots/recurring — expands a weekly schedule (Asia/Dhaka) into slots. */
const createRecurringSlots = async (eventId: string, actor: ISlotActor, input: TRecurringSlotsInput) => {
    const event = await getManageableEvent(eventId, actor);
    const capacity = input.capacity ?? event.capacity;
    if (capacity < 1) {
        throw new AppError(status.BAD_REQUEST, "Slot capacity must be at least 1 (set it here or on the event)");
    }

    const existing = await prisma.eventSlot.findMany({
        where: {
            event_id: eventId,
            start_at: {
                gte: dhakaLocalToUtc(input.start_date, "00:00"),
                lt: new Date(dhakaLocalToUtc(input.end_date, "00:00").getTime() + 24 * 60 * MINUTE_MS),
            },
        },
        select: { start_at: true },
    });

    let generated;
    try {
        generated = generateRecurringSlots(input, { existingStarts: existing.map((s) => s.start_at.getTime()) });
    } catch (error) {
        if (error instanceof SlotGenerationError) throw new AppError(status.BAD_REQUEST, error.message);
        throw error;
    }

    const created =
        generated.slots.length === 0
            ? []
            : await prisma.eventSlot.createManyAndReturn({
                  data: generated.slots.map((s) => ({
                      event_id: eventId,
                      start_at: s.start_at,
                      end_at: s.end_at,
                      capacity,
                      remaining_seats: capacity,
                  })),
                  select: slotSelect,
              });

    return {
        created: created.length,
        skipped_duplicates: generated.skippedDuplicates,
        skipped_past: generated.skippedPast,
        slots: created.sort((a, b) => a.start_at.getTime() - b.start_at.getTime()).map(withBooked),
    };
};

const parseBound = (value: string | undefined, endOfDay: boolean): Date | undefined => {
    if (!value) return undefined;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const start = dhakaLocalToUtc(value, "00:00");
        return endOfDay ? new Date(start.getTime() + 24 * 60 * MINUTE_MS) : start;
    }
    return new Date(value);
};

/**
 * GET /event/:id/slots?from&to
 * - public / customers: only OPEN, future slots of publicly visible events (at most 180 days per request);
 * - the event's owner and admins: every slot (past, cancelled) in the range.
 * `to` given as a date (YYYY-MM-DD) is inclusive of that whole local day.
 */
const listSlots = async (eventId: string, actor: ISlotActor | undefined, query: TListSlotsQuery) => {
    const from = parseBound(query.from, false);
    const to = parseBound(query.to, true);

    let canManage = false;
    if (actor && (actor.role === Role.ADMIN || actor.role === Role.OWNER)) {
        const event = await prisma.event.findUnique({ where: { id: eventId }, select: { owner: { select: { user_id: true } } } });
        canManage = Boolean(event) && (actor.role === Role.ADMIN || event!.owner.user_id === actor.id);
    }

    if (canManage) {
        const slots = await prisma.eventSlot.findMany({
            where: {
                event_id: eventId,
                ...(from || to ? { start_at: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
            },
            select: {
                ...slotSelect,
                _count: { select: { bookings: { where: { status: { in: ACTIVE_BOOKING_STATUSES } } } } },
            },
            orderBy: { start_at: "asc" },
            take: 1000,
        });
        return slots.map(({ _count, ...slot }) => ({ ...withBooked(slot), active_bookings: _count.bookings }));
    }

    const event = await prisma.event.findFirst({ where: { AND: [{ id: eventId }, publicEventWhere] }, select: { id: true } });
    if (!event) throw new AppError(status.NOT_FOUND, "Event not found");

    const now = new Date();
    const lower = from && from > now ? from : now;
    const maxUpper = new Date(lower.getTime() + PUBLIC_MAX_RANGE_DAYS * 24 * 60 * MINUTE_MS);
    const upper = to && to < maxUpper ? to : maxUpper;

    const slots = await prisma.eventSlot.findMany({
        where: { event_id: eventId, status: SlotStatus.OPEN, start_at: { gt: lower, lt: upper } },
        select: { id: true, event_id: true, start_at: true, end_at: true, capacity: true, remaining_seats: true, status: true },
        orderBy: { start_at: "asc" },
        take: 1000,
    });
    return slots.map((slot) => ({ ...slot, booked_seats: bookedSeatsOf(slot) }));
};

/** GET /slots/:id — public details of a bookable slot (used by the booking page). */
const getSlotById = async (slotId: string) => {
    const slot = await prisma.eventSlot.findFirst({
        where: { id: slotId, event: publicEventWhere },
        select: {
            id: true,
            event_id: true,
            start_at: true,
            end_at: true,
            capacity: true,
            remaining_seats: true,
            status: true,
            event: { select: { id: true, title: true, location: true, images: true, per_person_price: true } },
        },
    });
    if (!slot) throw new AppError(status.NOT_FOUND, "Slot not found");
    return { ...slot, booked_seats: bookedSeatsOf(slot), bookable: slot.status === SlotStatus.OPEN && slot.start_at > new Date() };
};

/**
 * PATCH /slots/:id — change time and/or capacity.
 * - cancelled or already-started slots cannot be edited;
 * - the time can only move while the slot has no active bookings (customers booked that time);
 * - capacity can never go below the seats already booked (compare-and-set against concurrent bookings).
 */
const updateSlot = async (slotId: string, actor: ISlotActor, input: TUpdateSlotInput) => {
    const slot = await getManageableSlot(slotId, actor);

    if (slot.status !== SlotStatus.OPEN) throw new AppError(status.BAD_REQUEST, "A cancelled slot cannot be edited");
    if (slot.start_at.getTime() <= Date.now()) {
        throw new AppError(status.BAD_REQUEST, "This slot has already started and cannot be edited");
    }

    const data: Prisma.EventSlotUpdateManyMutationInput = {};

    const timeChange = Boolean(input.start_at || input.date || input.end_time || input.duration_minutes);
    if (timeChange) {
        let interval: { start_at: Date; end_at: Date };
        if (input.start_at || input.date) {
            interval = toInterval(input);
        } else {
            // only the end moves: keep the start
            const end = input.duration_minutes
                ? new Date(slot.start_at.getTime() + input.duration_minutes * MINUTE_MS)
                : toInterval({
                      date: dhakaDateKey(slot.start_at),
                      start_time: dhakaTimeKey(slot.start_at),
                      end_time: input.end_time,
                  }).end_at;
            interval = { start_at: slot.start_at, end_at: end };
            if (interval.end_at <= interval.start_at) throw new AppError(status.BAD_REQUEST, "Slot end must be after its start");
        }

        if (interval.start_at.getTime() <= Date.now()) {
            throw new AppError(status.BAD_REQUEST, "Slots must start in the future");
        }

        if (interval.start_at.getTime() !== slot.start_at.getTime()) {
            const activeBookings = await prisma.booking.count({
                where: { slot_id: slot.id, status: { in: ACTIVE_BOOKING_STATUSES } },
            });
            if (activeBookings > 0) {
                throw new AppError(
                    status.CONFLICT,
                    `This slot has ${activeBookings} active booking(s); its start time cannot be moved. Cancel the slot and create a new one instead.`,
                );
            }
            const clash = await prisma.eventSlot.findFirst({
                where: { event_id: slot.event_id, start_at: interval.start_at, id: { not: slot.id } },
                select: { id: true },
            });
            if (clash) throw new AppError(status.CONFLICT, "Another slot of this event already starts at that time");
        }

        data.start_at = interval.start_at;
        data.end_at = interval.end_at;
    }

    const where: Prisma.EventSlotWhereInput = { id: slot.id, status: SlotStatus.OPEN };

    if (input.capacity !== undefined) {
        const plan = planCapacityChange(slot, input.capacity);
        if (!plan.ok) {
            throw new AppError(status.BAD_REQUEST, `Capacity cannot be lower than the seats already booked (${plan.booked})`);
        }
        data.capacity = plan.capacity;
        data.remaining_seats = plan.remaining_seats;
        // compare-and-set: fails if a booking changed the seats meanwhile
        where.capacity = slot.capacity;
        where.remaining_seats = slot.remaining_seats;
    }

    const result = await prisma.eventSlot.updateMany({ where, data });
    if (result.count !== 1) {
        throw new AppError(status.CONFLICT, "The slot changed while updating (new booking?), please try again");
    }

    const updated = await prisma.eventSlot.findUniqueOrThrow({ where: { id: slot.id }, select: slotSelect });
    return withBooked(updated);
};

/**
 * DELETE /slots/:id
 * - a slot that never had any booking is deleted;
 * - otherwise it is cancelled (kept for booking history) and its active bookings are cancelled:
 *   seats released, open checkouts expired, paid Stripe bookings refunded (same logic as a normal cancel).
 */
const cancelSlot = async (slotId: string, actor: ISlotActor) => {
    const slot = await getManageableSlot(slotId, actor);

    const totalBookings = await prisma.booking.count({ where: { slot_id: slot.id } });
    if (totalBookings === 0) {
        try {
            await prisma.eventSlot.delete({ where: { id: slot.id } });
            return { slot_id: slot.id, deleted: true, cancelled: false, cancelled_bookings: 0, refund_failed: 0 };
        } catch (error) {
            // a booking was created concurrently → fall through to cancelling
            if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003")) throw error;
        }
    }

    if (slot.status !== SlotStatus.CANCELLED) {
        // Stops new bookings immediately (the booking seat guard requires status OPEN)
        await prisma.eventSlot.updateMany({ where: { id: slot.id }, data: { status: SlotStatus.CANCELLED } });
    }

    const active = await prisma.booking.findMany({
        where: { slot_id: slot.id, status: { in: ACTIVE_BOOKING_STATUSES } },
        select: { id: true },
    });

    let cancelledBookings = 0;
    let refundFailed = 0;
    for (const booking of active) {
        try {
            await bookingService.cancelBookingById(booking.id, "slot_cancelled");
            cancelledBookings++;
        } catch (error) {
            if (error instanceof AppError && error.statusCode === status.BAD_GATEWAY) {
                // cancelled, but the automatic refund failed (logged in cancelBooking)
                cancelledBookings++;
                refundFailed++;
            } else if (!(error instanceof AppError && error.statusCode === status.CONFLICT)) {
                throw error;
            }
        }
    }

    return { slot_id: slot.id, deleted: false, cancelled: true, cancelled_bookings: cancelledBookings, refund_failed: refundFailed };
};

/**
 * Seat summary over future OPEN slots for many events (listing cards, details pages).
 * `next_slot_at` is the next slot that still has seats.
 */
export const getSlotSummaries = async (eventIds: string[]) => {
    const summaries = new Map<
        string,
        { upcoming_slots: number; upcoming_remaining_seats: number; next_slot_at: Date | null; next_slot_id: string | null }
    >();
    if (eventIds.length === 0) return summaries;

    const now = new Date();
    const where = { event_id: { in: eventIds }, status: SlotStatus.OPEN, start_at: { gt: now } };

    const [totals, nextSlots] = await Promise.all([
        prisma.eventSlot.groupBy({ by: ["event_id"], where, _count: { _all: true }, _sum: { remaining_seats: true } }),
        prisma.eventSlot.findMany({
            where: { ...where, remaining_seats: { gt: 0 } },
            distinct: ["event_id"],
            orderBy: [{ event_id: "asc" }, { start_at: "asc" }],
            select: { id: true, event_id: true, start_at: true },
        }),
    ]);

    for (const id of eventIds) {
        summaries.set(id, { upcoming_slots: 0, upcoming_remaining_seats: 0, next_slot_at: null, next_slot_id: null });
    }
    for (const t of totals) {
        const entry = summaries.get(t.event_id)!;
        entry.upcoming_slots = t._count._all;
        entry.upcoming_remaining_seats = t._sum.remaining_seats ?? 0;
    }
    for (const n of nextSlots) {
        const entry = summaries.get(n.event_id)!;
        entry.next_slot_at = n.start_at;
        entry.next_slot_id = n.id;
    }
    return summaries;
};

/**
 * Adds the slot summary to events. `remaining_seats` is overwritten with the live total over future open slots,
 * so older clients keep showing a meaningful number (the column itself is legacy).
 */
export const withSlotSummary = async <T extends { id: string; remaining_seats: number }>(events: T[]) => {
    const summaries = await getSlotSummaries(events.map((e) => e.id));
    return events.map((event) => {
        const summary = summaries.get(event.id)!;
        return { ...event, ...summary, remaining_seats: summary.upcoming_remaining_seats };
    });
};

export const slotService = {
    createSlots,
    createRecurringSlots,
    listSlots,
    getSlotById,
    updateSlot,
    cancelSlot,
};
