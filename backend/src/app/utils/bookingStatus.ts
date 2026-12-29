import { BookingStatus, PaymentReceiver, PaymentStatus, Role } from "../../generated/prisma/enums.js";

/**
 * Which flow requests the change:
 * - `status_endpoint`: PATCH /booking/:id/status (and admin delete / cron);
 * - `payment_submission`: the customer submits a mobile-banking TrxID (A2);
 * - `payment_verification`: the receiver confirms / rejects a submitted TrxID (A2).
 */
export type TransitionVia = "status_endpoint" | "payment_submission" | "payment_verification";

export interface IBookingTransitionInput {
    role: Role;
    from: BookingStatus;
    to: BookingStatus;
    paymentStatus: PaymentStatus;
    /** The acting user is the customer who made the booking */
    isBookingCustomer: boolean;
    /** The acting user owns the event of the booking */
    isEventOwner: boolean;
    /** Defaults to `status_endpoint` */
    via?: TransitionVia;
    /** Who receives the booking's QR payment. PLATFORM payments are verified by the admin only. */
    receiver?: PaymentReceiver | null;
}

export type TransitionResult =
    | { allowed: true; releaseSeats: boolean; refund: boolean }
    | { allowed: false; status: 400 | 403; reason: string };

const TERMINAL: BookingStatus[] = [BookingStatus.CANCELLED, BookingStatus.COMPLETED];

/** Allowed edges of the booking state machine (independent of role). */
export const BOOKING_EDGES: Record<BookingStatus, BookingStatus[]> = {
    [BookingStatus.PENDING]: [BookingStatus.PAYMENT_SUBMITTED, BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
    [BookingStatus.PAYMENT_SUBMITTED]: [BookingStatus.CONFIRMED, BookingStatus.PENDING, BookingStatus.CANCELLED],
    [BookingStatus.CONFIRMED]: [BookingStatus.COMPLETED, BookingStatus.CANCELLED],
    [BookingStatus.COMPLETED]: [],
    [BookingStatus.CANCELLED]: [],
};

/** Statuses that hold seats on the slot. */
export const SEAT_HOLDING_STATUSES: BookingStatus[] = [
    BookingStatus.PENDING,
    BookingStatus.PAYMENT_SUBMITTED,
    BookingStatus.CONFIRMED,
];

const deny = (status: 400 | 403, reason: string): TransitionResult => ({ allowed: false, status, reason });

/**
 * Booking status state machine.
 * - CANCELLED / COMPLETED are terminal.
 * - CUSTOMER: may cancel their own PENDING/CONFIRMED booking and submit a TrxID (PENDING → PAYMENT_SUBMITTED).
 * - OWNER: only bookings of their own events; ADMIN: any booking.
 * - PAYMENT_SUBMITTED is left only through payment verification by the receiver: CONFIRMED (payment accepted),
 *   PENDING (rejected, the customer may retry) or CANCELLED (rejected, seats released). The customer cannot
 *   cancel while their payment is being verified. Payments to the PLATFORM account are verified by the admin only.
 * - CONFIRMED (via the status endpoint) requires the booking to be PAID.
 * - COMPLETED only from CONFIRMED and does NOT release seats (the seats were used).
 * - CANCELLED releases the seats; a PAID booking is refunded (amount by the refund policy, see refundPolicy.ts).
 */
export const evaluateBookingTransition = (input: IBookingTransitionInput): TransitionResult => {
    const { role, from, to, paymentStatus, isBookingCustomer, isEventOwner } = input;
    const via: TransitionVia = input.via ?? "status_endpoint";

    if (role === Role.CUSTOMER && !isBookingCustomer) return deny(403, "You do not have access to this booking");
    if (role === Role.OWNER && !isEventOwner) return deny(403, "You do not have access to this booking");
    if (role !== Role.CUSTOMER && role !== Role.OWNER && role !== Role.ADMIN) return deny(403, "Invalid user role");

    if (TERMINAL.includes(from)) return deny(400, `Booking is ${from.toLowerCase()} and cannot be updated`);
    if (from === to) return deny(400, `Booking is already ${from}`);
    if (!BOOKING_EDGES[from].includes(to)) return deny(400, `Cannot change booking status from ${from} to ${to}`);

    // --- A2: customer submits a TrxID -------------------------------------------------------------
    if (to === BookingStatus.PAYMENT_SUBMITTED || via === "payment_submission") {
        if (via !== "payment_submission" || to !== BookingStatus.PAYMENT_SUBMITTED) {
            return deny(400, "A payment is submitted from the checkout page");
        }
        if (role !== Role.CUSTOMER) return deny(403, "Only the customer can submit a payment");
        if (paymentStatus === PaymentStatus.PAID || paymentStatus === PaymentStatus.REFUNDED) {
            return deny(400, "This booking is already paid");
        }
        return { allowed: true, releaseSeats: false, refund: false };
    }

    // --- A2: receiver verifies a submitted TrxID ---------------------------------------------------
    if (from === BookingStatus.PAYMENT_SUBMITTED || via === "payment_verification") {
        if (from !== BookingStatus.PAYMENT_SUBMITTED) return deny(400, "There is no payment waiting for verification");
        if (via !== "payment_verification") {
            return deny(400, "A payment is waiting for verification. Confirm or reject it first.");
        }
        if (role === Role.CUSTOMER) return deny(403, "Only the owner or an admin can verify payments");
        if (role === Role.OWNER && input.receiver === PaymentReceiver.PLATFORM) {
            return deny(403, "Payments to the platform account are verified by the admin");
        }
        return { allowed: true, releaseSeats: to === BookingStatus.CANCELLED, refund: false };
    }

    if (role === Role.CUSTOMER && to !== BookingStatus.CANCELLED) return deny(403, "Customer can only cancel bookings");

    if (to === BookingStatus.PENDING) return deny(400, `Cannot change booking status from ${from} to ${to}`);

    if (to === BookingStatus.CONFIRMED && paymentStatus !== PaymentStatus.PAID) {
        return deny(400, "Booking cannot be confirmed before it is paid");
    }

    const releaseSeats = to === BookingStatus.CANCELLED;
    const refund = to === BookingStatus.CANCELLED && paymentStatus === PaymentStatus.PAID;

    return { allowed: true, releaseSeats, refund };
};
