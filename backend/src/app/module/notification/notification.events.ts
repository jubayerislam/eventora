import { BookingStatus, Role } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { formatSlotLabel } from "../../utils/slotSchedule.js";
import { dispatchMany, dispatchNotification, IDispatchOptions, INotificationMessage } from "./notification.dispatcher.js";

/**
 * A5: the business events that send notifications (FEATURE_SPEC A5 table). Each helper loads what it needs,
 * builds the messages and hands them to the dispatcher. Every helper is safe to call after the business
 * action succeeded: it never throws (errors are logged).
 */
export const NotificationType = {
    BOOKING_CONFIRMED: "BOOKING_CONFIRMED",
    NEW_BOOKING: "NEW_BOOKING",
    PAYMENT_VERIFIED: "PAYMENT_VERIFIED",
    PAYMENT_REJECTED: "PAYMENT_REJECTED",
    BOOKING_CANCELLED: "BOOKING_CANCELLED",
    SLOT_CANCELLED: "SLOT_CANCELLED",
    REFUND_DONE: "REFUND_DONE",
    BOOKING_REMINDER: "BOOKING_REMINDER",
    EVENT_PENDING: "EVENT_PENDING",
    EVENT_APPROVED: "EVENT_APPROVED",
    EVENT_REJECTED: "EVENT_REJECTED",
    REVIEW_FLAGGED: "REVIEW_FLAGGED",
} as const;

const CUSTOMER_BOOKINGS = "/customer-dashboard/booking";
const OWNER_BOOKINGS = "/owner-dashboard/booking";
const OWNER_REFUNDS = "/owner-dashboard/refunds";

const money = (amount: number | null | undefined) => `৳${Math.round(Number(amount ?? 0)).toLocaleString("en-US")}`;

const safely = async <T>(label: string, fn: () => Promise<T>): Promise<T | null> => {
    try {
        return await fn();
    } catch (error) {
        console.error(`[notify] ${label} failed:`, (error as Error)?.message ?? error);
        return null;
    }
};

const loadBooking = (bookingId: string) =>
    prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
            id: true,
            seats: true,
            total_amount: true,
            status: true,
            refund_amount: true,
            refund_status: true,
            refund_trx_id: true,
            customer: { select: { user_id: true, name: true, email: true, phone_number: true } },
            event: { select: { id: true, title: true, owner: { select: { user_id: true, name: true, email: true } } } },
            slot: { select: { start_at: true } },
        },
    });

type BookingInfo = NonNullable<Awaited<ReturnType<typeof loadBooking>>>;

const describe = (b: BookingInfo) => `${b.event.title} · ${formatSlotLabel(b.slot.start_at)} · ${b.seats} seat(s)`;

const customerMessage = (b: BookingInfo, m: Omit<INotificationMessage, "userId" | "email" | "sms">, sms: boolean): INotificationMessage => ({
    ...m,
    userId: b.customer.user_id,
    link: m.link ?? CUSTOMER_BOOKINGS,
    data: { booking_id: b.id, event_id: b.event.id, ...(m.data ?? {}) },
    email: { to: b.customer.email, name: b.customer.name },
    sms: sms ? { to: b.customer.phone_number } : null,
});

const ownerMessage = (b: BookingInfo, m: Omit<INotificationMessage, "userId" | "email" | "sms">): INotificationMessage => ({
    ...m,
    userId: b.event.owner.user_id,
    link: m.link ?? OWNER_BOOKINGS,
    data: { booking_id: b.id, event_id: b.event.id, ...(m.data ?? {}) },
});

/** Booking confirmed (free booking, Stripe paid, QR payment verified, owner/admin confirmed). */
const bookingConfirmed = (bookingId: string, via: "free" | "stripe" | "manual" | "status" = "status", options?: IDispatchOptions) =>
    safely("bookingConfirmed", async () => {
        const b = await loadBooking(bookingId);
        if (!b) return null;
        const verified = via === "manual";
        return dispatchMany(
            [
                customerMessage(
                    b,
                    {
                        type: verified ? NotificationType.PAYMENT_VERIFIED : NotificationType.BOOKING_CONFIRMED,
                        title: verified ? "Payment verified, booking confirmed" : "Booking confirmed",
                        body: `${describe(b)}. Total ${money(b.total_amount)}. Your QR e-ticket is ready in your dashboard.`,
                        data: { via },
                    },
                    true,
                ),
                ownerMessage(b, {
                    type: NotificationType.NEW_BOOKING,
                    title: "New confirmed booking",
                    body: `${b.customer.name} booked ${describe(b)} (${money(b.total_amount)}).`,
                    data: { via },
                }),
            ],
            options,
        );
    });

/** QR payment rejected by the owner/admin. `cancelled`: the booking was cancelled instead of re-opened. */
const paymentRejected = (bookingId: string, reason: string | null | undefined, cancelled: boolean, options?: IDispatchOptions) =>
    safely("paymentRejected", async () => {
        const b = await loadBooking(bookingId);
        if (!b) return null;
        const why = reason ? ` Reason: ${reason}.` : "";
        return dispatchNotification(
            customerMessage(
                b,
                {
                    type: NotificationType.PAYMENT_REJECTED,
                    title: "Payment could not be verified",
                    body: cancelled
                        ? `Your payment for ${describe(b)} was rejected and the booking was cancelled.${why}`
                        : `Your payment for ${describe(b)} was rejected.${why} You can submit the correct TrxID again before your hold expires.`,
                    link: cancelled ? CUSTOMER_BOOKINGS : `/booking/checkout/${b.id}`,
                    data: { reason: reason ?? null, cancelled },
                },
                true,
            ),
            options,
        );
    });

/** Booking cancelled (by customer, owner, admin, system or because the slot was cancelled). */
const bookingCancelled = (bookingId: string, reason: string, options?: IDispatchOptions) =>
    safely("bookingCancelled", async () => {
        const b = await loadBooking(bookingId);
        if (!b) return null;
        const slot = reason === "slot_cancelled";
        const refund =
            b.refund_amount && b.refund_amount > 0
                ? b.refund_status === "PENDING"
                    ? ` A refund of ${money(b.refund_amount)} is due and will be sent to you.`
                    : ` A refund of ${money(b.refund_amount)} has been issued.`
                : "";
        const type = slot ? NotificationType.SLOT_CANCELLED : NotificationType.BOOKING_CANCELLED;
        return dispatchMany(
            [
                customerMessage(
                    b,
                    {
                        type,
                        title: slot ? "Your time slot was cancelled" : "Booking cancelled",
                        body: slot
                            ? `The organiser cancelled ${describe(b)}. Your booking was cancelled.${refund}`
                            : `Your booking for ${describe(b)} was cancelled.${refund}`,
                        data: { reason, refund_amount: b.refund_amount ?? 0 },
                    },
                    true,
                ),
                ownerMessage(b, {
                    type,
                    title: slot ? "Slot cancelled: booking cancelled" : "Booking cancelled",
                    body: `${b.customer.name}'s booking for ${describe(b)} was cancelled.${b.refund_status === "PENDING" ? ` Refund due: ${money(b.refund_amount)}.` : ""}`,
                    link: b.refund_status === "PENDING" ? OWNER_REFUNDS : OWNER_BOOKINGS,
                    data: { reason },
                }),
            ],
            options,
        );
    });

/** A manual (QR) refund was sent and marked refunded. */
const refundDone = (bookingId: string, options?: IDispatchOptions) =>
    safely("refundDone", async () => {
        const b = await loadBooking(bookingId);
        if (!b) return null;
        return dispatchMany(
            [
                customerMessage(
                    b,
                    {
                        type: NotificationType.REFUND_DONE,
                        title: "Refund sent",
                        body: `${money(b.refund_amount)} for ${describe(b)} has been refunded${b.refund_trx_id ? ` (TrxID ${b.refund_trx_id})` : ""}.`,
                    },
                    true,
                ),
                ownerMessage(b, {
                    type: NotificationType.REFUND_DONE,
                    title: "Refund marked as sent",
                    body: `Refund of ${money(b.refund_amount)} to ${b.customer.name} for ${describe(b)} is recorded.`,
                    link: OWNER_REFUNDS,
                }),
            ],
            options,
        );
    });

const activeAdmins = () =>
    prisma.user.findMany({
        where: { role: Role.ADMIN, isDeleted: false, status: "ACTIVE" },
        select: { id: true, email: true, name: true },
    });

/** A new event is waiting for approval → admins (in-app + email). */
const eventPending = (eventId: string, options?: IDispatchOptions) =>
    safely("eventPending", async () => {
        const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, title: true, owner: { select: { name: true } } } });
        if (!event) return null;
        const admins = await activeAdmins();
        return dispatchMany(
            admins.map((a) => ({
                userId: a.id,
                type: NotificationType.EVENT_PENDING,
                title: "New event waiting for approval",
                body: `${event.owner.name} submitted "${event.title}".`,
                link: "/admin-dashboard/event",
                data: { event_id: event.id },
                email: { to: a.email, name: a.name },
            })),
            options,
        );
    });

/** Event approved or rejected → owner (email + in-app). */
const eventStatusChanged = (eventId: string, status: string, options?: IDispatchOptions) =>
    safely("eventStatusChanged", async () => {
        if (status !== "APPROVED" && status !== "REJECTED") return null;
        const event = await prisma.event.findUnique({
            where: { id: eventId },
            select: { id: true, title: true, owner: { select: { user_id: true, email: true, name: true } } },
        });
        if (!event) return null;
        const approved = status === "APPROVED";
        return dispatchNotification(
            {
                userId: event.owner.user_id,
                type: approved ? NotificationType.EVENT_APPROVED : NotificationType.EVENT_REJECTED,
                title: approved ? "Event approved" : "Event rejected",
                body: approved
                    ? `"${event.title}" is approved and visible to customers once it is active.`
                    : `"${event.title}" was not approved. Please review the details and contact support if needed.`,
                link: "/owner-dashboard/event",
                data: { event_id: event.id, status },
                email: { to: event.owner.email, name: event.owner.name },
            },
            options,
        );
    });

/** B3: a review the moderation agent wants a human to look at → admins (in-app only). */
const reviewFlagged = (reviewId: string, suggestion: string, summary: string, options?: IDispatchOptions) =>
    safely("reviewFlagged", async () => {
        const admins = await activeAdmins();
        return dispatchMany(
            admins.map((a) => ({
                userId: a.id,
                type: NotificationType.REVIEW_FLAGGED,
                title: suggestion === "REJECT" ? "Review flagged: reject suggested" : "Review needs a look",
                body: summary,
                link: "/admin-dashboard/review",
                data: { review_id: reviewId, suggestion },
                dedupeKey: `review-flag:${reviewId}:${a.id}:${suggestion}`,
            })),
            options,
        );
    });

/**
 * Scheduler: "24 hours before" reminders (email + SMS + in-app) for CONFIRMED bookings whose slot starts within
 * the next 24 hours. One reminder per booking (dedupe key), so running it often is safe.
 */
const sendDueReminders = async (now = new Date(), batchSize = 100) => {
    const result = await safely("sendDueReminders", async () => {
        const bookings = await prisma.booking.findMany({
            where: {
                status: BookingStatus.CONFIRMED,
                slot: { start_at: { gt: now, lte: new Date(now.getTime() + 24 * 60 * 60 * 1000) } },
            },
            select: { id: true },
            orderBy: { createdAt: "asc" },
            take: batchSize * 5,
        });
        if (bookings.length === 0) return 0;
        const keys = bookings.map((b) => `reminder:${b.id}`);
        const sent = new Set(
            (await prisma.notification.findMany({ where: { dedupe_key: { in: keys } }, select: { dedupe_key: true } })).map((n) => n.dedupe_key),
        );
        let count = 0;
        for (const { id } of bookings) {
            if (count >= batchSize) break;
            if (sent.has(`reminder:${id}`)) continue;
            const b = await loadBooking(id);
            if (!b) continue;
            const r = await dispatchNotification({
                ...customerMessage(
                    b,
                    {
                        type: NotificationType.BOOKING_REMINDER,
                        title: "Reminder: your trip is coming up",
                        body: `${describe(b)}. Please arrive 15 minutes early and keep your QR e-ticket ready.`,
                    },
                    true,
                ),
                dedupeKey: `reminder:${b.id}`,
            });
            if (!r.duplicate) count++;
        }
        return count;
    });
    return { reminded: result ?? 0 };
};

export const notify = {
    bookingConfirmed,
    paymentRejected,
    bookingCancelled,
    refundDone,
    eventPending,
    eventStatusChanged,
    reviewFlagged,
    sendDueReminders,
};
