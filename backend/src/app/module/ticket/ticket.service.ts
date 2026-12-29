/**
 * A3: QR e-tickets (customer) and check-in (owner / admin).
 *
 * - A ticket code is issued lazily the first time the customer opens the ticket of a CONFIRMED + PAID (or free)
 *   booking, so every confirmation path (Stripe webhook, QR payment verification, free booking) gets one.
 * - The QR code carries only the signed token (see utils/ticket.ts). Check-in verifies the signature first,
 *   then the event owner (403), the booking status and the slot's time window.
 * - Check-in is atomic (`checked_in_at IS NULL` in the update), so a second scan returns 409 with the time.
 */
import status from "http-status";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { envVars } from "../../config/env.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { BookingStatus, Role } from "../../../generated/prisma/enums.js";
import {
    alreadyCheckedInMessage,
    deriveTicketSecret,
    evaluateCheckIn,
    evaluateNoShow,
    formatTicketToken,
    generateTicketCode,
    isTicketEligible,
    signTicketToken,
    verifyTicketToken,
} from "../../utils/ticket.js";
import { dhakaDateKey, dhakaLocalToUtc } from "../../utils/slotSchedule.js";
import { TAttendanceAction, TCheckInSlotsQuery } from "./ticket.validation.js";
import { canManageEventOf, managedOwnerUserId } from "../staff/staff.permissions.js";

export interface IActor {
    id: string;
    role: Role;
    /** C5: STAFF act for this owner's events */
    ownerUserId?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

let cachedSecret: string | undefined;
const ticketSecret = () => (cachedSecret ??= deriveTicketSecret(envVars.TICKET_SECRET, envVars.BETTER_AUTH_SECRET));

const userNames = async (ids: (string | null | undefined)[]): Promise<Map<string, string>> => {
    const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    if (unique.length === 0) return new Map();
    const users = await prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } });
    return new Map(users.map((u) => [u.id, u.name]));
};

// ---- customer: the ticket ----------------------------------------------------------------------------

/** Stores a fresh random ticket code unless the booking already has one (returns the stored code). */
const issueTicketCode = async (bookingId: string): Promise<string> => {
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const result = await prisma.booking.updateMany({
                where: { id: bookingId, ticket_code: null },
                data: { ticket_code: generateTicketCode(), ticket_issued_at: new Date() },
            });
            const current = await prisma.booking.findUnique({ where: { id: bookingId }, select: { ticket_code: true } });
            if (current?.ticket_code) return current.ticket_code;
            if (result.count === 0) break;
        } catch (error) {
            // a 60-bit code collision is practically impossible; retry with a new one
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
            throw error;
        }
    }
    throw new AppError(status.INTERNAL_SERVER_ERROR, "Could not issue the ticket, please try again");
};

const getCustomerTicket = async (bookingId: string, userId: string) => {
    const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
            id: true,
            status: true,
            payment_status: true,
            total_amount: true,
            seats: true,
            payment_reference: true,
            ticket_code: true,
            ticket_issued_at: true,
            checked_in_at: true,
            no_show_at: true,
            customer: { select: { user_id: true, name: true } },
            event: {
                select: {
                    id: true,
                    title: true,
                    location: true,
                    images: true,
                    owner: { select: { name: true, business_name: true, phone_number: true } },
                },
            },
            slot: { select: { id: true, start_at: true, end_at: true, status: true } },
        },
    });

    if (!booking || booking.customer.user_id !== userId) throw new AppError(status.NOT_FOUND, "Booking not found");

    if (!isTicketEligible(booking)) {
        const reason =
            booking.status === BookingStatus.CANCELLED
                ? "This booking was cancelled, so it has no ticket"
                : "Your ticket is issued once the booking is confirmed and paid";
        throw new AppError(status.BAD_REQUEST, reason);
    }

    const code = booking.ticket_code ?? (await issueTicketCode(booking.id));
    const token = signTicketToken(code, ticketSecret());
    const { customer, ticket_code: _code, ...rest } = booking;
    const issuedAt = booking.ticket_issued_at ?? new Date();

    return {
        ...rest,
        ticket_issued_at: issuedAt,
        customer_name: customer.name,
        token,
        display_code: formatTicketToken(token),
    };
};

// ---- owner / admin: check-in -------------------------------------------------------------------------

const checkInSelect = {
    id: true,
    status: true,
    payment_status: true,
    total_amount: true,
    seats: true,
    payment_reference: true,
    checked_in_at: true,
    checked_in_by: true,
    no_show_at: true,
    customer: { select: { name: true, phone_number: true } },
    event: { select: { id: true, title: true, owner: { select: { user_id: true } } } },
    slot: { select: { id: true, start_at: true, end_at: true, status: true } },
} satisfies Prisma.BookingSelect;

type CheckInBooking = Prisma.BookingGetPayload<{ select: typeof checkInSelect }>;

const assertCanManage = (actor: IActor, booking: CheckInBooking) => {
    if (!canManageEventOf(actor, booking.event.owner.user_id)) {
        throw new AppError(status.FORBIDDEN, "This ticket is for another organiser's event");
    }
};

const summarize = (booking: CheckInBooking, names: Map<string, string>) => ({
    booking_id: booking.id,
    reference: booking.payment_reference,
    customer_name: booking.customer.name,
    seats: booking.seats,
    status: booking.status,
    event: { id: booking.event.id, title: booking.event.title },
    slot: booking.slot,
    checked_in_at: booking.checked_in_at,
    checked_in_by_name: booking.checked_in_by ? (names.get(booking.checked_in_by) ?? null) : null,
    no_show_at: booking.no_show_at,
});

const alreadyCheckedIn = async (booking: { checked_in_at: Date | null; checked_in_by: string | null }) => {
    const names = await userNames([booking.checked_in_by]);
    return new AppError(
        status.CONFLICT,
        alreadyCheckedInMessage(booking.checked_in_at!, booking.checked_in_by ? names.get(booking.checked_in_by) : null),
    );
};

const performCheckIn = async (actor: IActor, booking: CheckInBooking) => {
    const now = new Date();
    const decision = evaluateCheckIn(booking, now);
    if (!decision.allowed) {
        if (decision.status === 409) throw await alreadyCheckedIn(booking);
        throw new AppError(decision.status, decision.reason);
    }

    const result = await prisma.booking.updateMany({
        where: { id: booking.id, checked_in_at: null, status: BookingStatus.CONFIRMED },
        data: { checked_in_at: now, checked_in_by: actor.id, no_show_at: null, no_show_by: null },
    });

    const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, select: checkInSelect });
    if (result.count !== 1) {
        if (updated.checked_in_at) throw await alreadyCheckedIn(updated);
        throw new AppError(status.CONFLICT, "The booking changed while checking in, please scan again");
    }
    return summarize(updated, await userNames([updated.checked_in_by]));
};

/** Scan / typed code → check-in. */
const checkInByToken = async (actor: IActor, token: string) => {
    const verified = verifyTicketToken(token, ticketSecret());
    if (!verified.valid) throw new AppError(status.BAD_REQUEST, verified.reason);

    const booking = await prisma.booking.findUnique({ where: { ticket_code: verified.code }, select: checkInSelect });
    if (!booking) throw new AppError(status.NOT_FOUND, "Ticket not found");

    assertCanManage(actor, booking);
    return performCheckIn(actor, booking);
};

const loadManagedBooking = async (actor: IActor, bookingId: string) => {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, select: checkInSelect });
    if (!booking) throw new AppError(status.NOT_FOUND, "Booking not found");
    assertCanManage(actor, booking);
    return booking;
};

/** From the check-in list: check in by hand, record a no-show, or undo either. */
const markAttendance = async (actor: IActor, bookingId: string, action: TAttendanceAction) => {
    const booking = await loadManagedBooking(actor, bookingId);

    if (action === "CHECK_IN") return performCheckIn(actor, booking);

    if (action === "NO_SHOW") {
        if (booking.no_show_at) return summarize(booking, new Map());
        const decision = evaluateNoShow(booking);
        if (!decision.allowed) {
            if (decision.status === 409) throw await alreadyCheckedIn(booking);
            throw new AppError(decision.status, decision.reason);
        }
        const result = await prisma.booking.updateMany({
            where: { id: booking.id, checked_in_at: null },
            data: { no_show_at: new Date(), no_show_by: actor.id },
        });
        const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, select: checkInSelect });
        if (result.count !== 1 && updated.checked_in_at) throw await alreadyCheckedIn(updated);
        return summarize(updated, new Map());
    }

    // UNDO
    if (!booking.checked_in_at && !booking.no_show_at) throw new AppError(status.BAD_REQUEST, "Nothing to undo");
    if (booking.status === BookingStatus.CANCELLED) throw new AppError(status.BAD_REQUEST, "This booking was cancelled");
    const updated = await prisma.booking.update({
        where: { id: booking.id },
        data: { checked_in_at: null, checked_in_by: null, no_show_at: null, no_show_by: null },
        select: checkInSelect,
    });
    return summarize(updated, new Map());
};

// ---- owner / admin: lists ----------------------------------------------------------------------------

const ACTIVE_STATUSES: BookingStatus[] = [
    BookingStatus.PENDING,
    BookingStatus.PAYMENT_SUBMITTED,
    BookingStatus.CONFIRMED,
    BookingStatus.COMPLETED,
];

const slotScope = (actor: IActor): Prisma.EventSlotWhereInput => {
    const ownerUserId = managedOwnerUserId(actor);
    return ownerUserId === null ? {} : { event: { owner: { user_id: ownerUserId } } };
};

/** C5: staff only see today's guest lists (Asia/Dhaka). */
const assertStaffDay = (actor: IActor, date: string) => {
    if (actor.role === Role.STAFF && date !== dhakaDateKey(new Date())) {
        throw new AppError(status.FORBIDDEN, "Staff can only see today's guest list");
    }
};

/** Slots of one local day (Asia/Dhaka, default today) with ticket / check-in counts. */
const listSlots = async (actor: IActor, query: TCheckInSlotsQuery) => {
    const date = query.date ?? dhakaDateKey(new Date());
    assertStaffDay(actor, date);
    const dayStart = dhakaLocalToUtc(date, "00:00");
    const dayEnd = new Date(dayStart.getTime() + DAY_MS);

    const slots = await prisma.eventSlot.findMany({
        where: { ...slotScope(actor), start_at: { gte: dayStart, lt: dayEnd } },
        select: {
            id: true,
            start_at: true,
            end_at: true,
            status: true,
            capacity: true,
            event: { select: { id: true, title: true, location: true } },
            bookings: {
                where: { status: { in: ACTIVE_STATUSES } },
                select: { status: true, payment_status: true, total_amount: true, seats: true, checked_in_at: true, no_show_at: true },
            },
        },
        orderBy: [{ start_at: "asc" }, { id: "asc" }],
    });

    const now = Date.now();
    const rows = slots.map(({ bookings, ...slot }) => {
        const ticketed = bookings.filter(isTicketEligible);
        const checkedIn = ticketed.filter((b) => b.checked_in_at);
        return {
            ...slot,
            phase: now < slot.start_at.getTime() ? "UPCOMING" : now > slot.end_at.getTime() ? "ENDED" : "LIVE",
            bookings: ticketed.length,
            guests: ticketed.reduce((sum, b) => sum + b.seats, 0),
            checked_in_bookings: checkedIn.length,
            checked_in_guests: checkedIn.reduce((sum, b) => sum + b.seats, 0),
            no_shows: ticketed.filter((b) => b.no_show_at).length,
            unpaid_bookings: bookings.length - ticketed.length,
        };
    });

    return {
        date,
        slots: rows,
        totals: {
            slots: rows.length,
            guests: rows.reduce((sum, r) => sum + r.guests, 0),
            checked_in_guests: rows.reduce((sum, r) => sum + r.checked_in_guests, 0),
            no_shows: rows.reduce((sum, r) => sum + r.no_shows, 0),
        },
    };
};

/** Guest list of one slot (every booking that is not cancelled). */
const listSlotBookings = async (actor: IActor, slotId: string) => {
    const slot = await prisma.eventSlot.findUnique({
        where: { id: slotId },
        select: {
            id: true,
            start_at: true,
            end_at: true,
            status: true,
            capacity: true,
            event: { select: { id: true, title: true, location: true, owner: { select: { user_id: true } } } },
        },
    });
    if (!slot) throw new AppError(status.NOT_FOUND, "Slot not found");
    if (!canManageEventOf(actor, slot.event.owner.user_id)) {
        throw new AppError(status.FORBIDDEN, "This slot belongs to another organiser's event");
    }
    assertStaffDay(actor, dhakaDateKey(slot.start_at));

    const bookings = await prisma.booking.findMany({
        where: { slot_id: slotId, status: { in: ACTIVE_STATUSES } },
        select: { ...checkInSelect, ticket_issued_at: true, customer: { select: { name: true, phone_number: true, email: true } } },
        orderBy: [{ createdAt: "asc" }],
    });
    const names = await userNames(bookings.map((b) => b.checked_in_by));
    const now = new Date();

    const rows = bookings.map((b) => {
        const checkIn = evaluateCheckIn(b, now);
        const noShow = evaluateNoShow(b, now);
        return {
            id: b.id,
            reference: b.payment_reference,
            customer: b.customer,
            seats: b.seats,
            status: b.status,
            payment_status: b.payment_status,
            total_amount: b.total_amount,
            has_ticket: isTicketEligible(b),
            ticket_issued_at: b.ticket_issued_at,
            checked_in_at: b.checked_in_at,
            checked_in_by_name: b.checked_in_by ? (names.get(b.checked_in_by) ?? null) : null,
            no_show_at: b.no_show_at,
            can_check_in: checkIn.allowed,
            check_in_blocker: checkIn.allowed ? null : checkIn.reason,
            can_mark_no_show: noShow.allowed && !b.no_show_at,
        };
    });

    const ticketed = rows.filter((r) => r.has_ticket);
    const { owner: _owner, ...event } = slot.event;
    return {
        slot: { ...slot, event },
        bookings: rows,
        summary: {
            bookings: ticketed.length,
            guests: ticketed.reduce((sum, r) => sum + r.seats, 0),
            checked_in_guests: ticketed.filter((r) => r.checked_in_at).reduce((sum, r) => sum + r.seats, 0),
            no_shows: ticketed.filter((r) => r.no_show_at).length,
        },
    };
};

export const ticketService = {
    getCustomerTicket,
    checkInByToken,
    markAttendance,
    listSlots,
    listSlotBookings,
};
