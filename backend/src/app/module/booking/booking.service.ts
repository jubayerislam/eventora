import status from "http-status";
import { v7 as uuidv7 } from "uuid";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { ICreateBooking, IBookingFilters } from "./booking.interface.js";
import { IPaginationOptions } from "../../interfaces/pagination.interface.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { Prisma } from "../../../generated/prisma/client.js";
import {
    BookingStatus,
    EventStatus,
    PaymentMethod,
    PaymentReceiver,
    PaymentStatus,
    PaymentSubmissionStatus,
    RefundStatus,
    Role,
    SlotStatus,
} from "../../../generated/prisma/enums.js";
import { stripe } from "../../config/stripe.config.js";
import { envVars } from "../../config/env.js";
import { calculateTotal, isFreeAmount } from "../../utils/money.js";
import { evaluateBookingTransition, SEAT_HOLDING_STATUSES } from "../../utils/bookingStatus.js";
import { calculateRefund, CancelActor, describePolicy } from "../../utils/refundPolicy.js";
import { generatePaymentReference, isQrMethod, METHOD_LABEL } from "../../utils/manualPayment.js";
import { formatSlotLabel, slotSeatGuard, slotUnavailableReason } from "../../utils/slotSchedule.js";
import { publicEventWhere, publicOwnerSelect } from "../event/event.service.js";
import { getPaymentSettings, getReceivingAccounts } from "../manualPayment/paymentSettings.service.js";
import { notify } from "../notification/notification.events.js";
import { riskService } from "../risk/risk.service.js";
import {
    cancelBookingAndReleaseSeats,
    createCheckoutSession,
    expireCheckoutSession,
    refundPayment,
} from "../payment/payment.service.js";

/** `slot_start` sorts by the booked slot's start time (the activity date). */
export const BOOKING_SORT_FIELDS = ["createdAt", "updatedAt", "total_amount", "seats", "status", "slot_start"] as const;

const MINUTE = 60 * 1000;

type BookingMode = "checkout" | "pay_later" | "qr";

interface IReserveOptions {
    /** Hold for QR bookings (admin setting) */
    holdMinutes?: number;
    method?: PaymentMethod;
    receiver?: PaymentReceiver;
}

const getActiveCustomer = async (userId: string) => {
    const customer = await prisma.customer.findUnique({ where: { user_id: userId } });
    if (!customer || customer.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Customer profile not found. Please complete profile setup.");
    }
    return customer;
};

/**
 * Resolves the slot to book. `slot_id` is the normal path; `event_id` alone is accepted for backward
 * compatibility only when the event has exactly one future OPEN slot.
 */
const resolveSlotId = async (payload: ICreateBooking): Promise<string> => {
    if (payload.slot_id) return payload.slot_id;

    const candidates = await prisma.eventSlot.findMany({
        where: {
            event_id: payload.event_id!,
            status: SlotStatus.OPEN,
            start_at: { gt: new Date() },
            event: publicEventWhere,
        },
        select: { id: true },
        take: 2,
    });

    if (candidates.length !== 1) {
        throw new AppError(status.BAD_REQUEST, "slot_id required: please choose a date and time for this event");
    }
    return candidates[0]!.id;
};

const slotUnavailableMessage: Record<NonNullable<ReturnType<typeof slotUnavailableReason>>, [number, string]> = {
    cancelled: [status.CONFLICT, "This time slot was cancelled. Please choose another time."],
    started: [status.BAD_REQUEST, "This time slot has already started and can no longer be booked"],
    sold_out: [status.CONFLICT, "This time slot is sold out"],
    not_enough_seats: [status.CONFLICT, "Not enough seats available for this time slot"],
};

/**
 * Creates booking + payment and reserves seats atomically on the SLOT:
 * the seat decrement is a guarded `updateMany ... WHERE remaining_seats >= seats AND status = OPEN
 * AND start_at > now AND event is bookable` inside the transaction, so concurrent requests can never overbook.
 * Stripe is called afterwards, outside the transaction.
 */
const reserveBooking = async (userId: string, payload: ICreateBooking, mode: BookingMode, options: IReserveOptions = {}) => {
    const customer = await getActiveCustomer(userId);
    // B7: more than 5 unpaid bookings in one hour → blocked + risk flag
    await riskService.assertCanBook(userId);
    const slotId = await resolveSlotId(payload);

    const holdMs =
        mode === "qr"
            ? (options.holdMinutes ?? 30) * MINUTE
            : mode === "checkout"
              ? envVars.UNPAID_BOOKING_TTL_MINUTES * MINUTE
              : envVars.PAY_LATER_HOLD_HOURS * 60 * MINUTE;

    const reserved = await prisma.$transaction(async (tx) => {
        const now = new Date();
        const slot = await tx.eventSlot.findFirst({
            where: { id: slotId, event: publicEventWhere },
            include: { event: true },
        });

        if (!slot || (payload.event_id && payload.event_id !== slot.event_id)) {
            throw new AppError(status.NOT_FOUND, "Time slot not found or not available for booking");
        }

        // Friendly error first; the guarded update below is what actually prevents overbooking
        const reason = slotUnavailableReason(slot, payload.seats, now);
        if (reason) {
            const [code, message] = slotUnavailableMessage[reason];
            throw new AppError(code, message);
        }

        const seatUpdate = await tx.eventSlot.updateMany({
            where: {
                ...slotSeatGuard(slot.id, payload.seats, now),
                event: { isActive: true, isDeleted: false, status: EventStatus.APPROVED },
            },
            data: { remaining_seats: { decrement: payload.seats } },
        });

        if (seatUpdate.count !== 1) {
            throw new AppError(status.CONFLICT, "Not enough seats available for this time slot");
        }

        const event = slot.event;
        const totalAmount = calculateTotal(event.per_person_price, payload.seats);
        const free = isFreeAmount(totalAmount);

        const booking = await tx.booking.create({
            data: {
                event_id: event.id,
                slot_id: slot.id,
                customer_id: customer.id,
                seats: payload.seats,
                total_amount: totalAmount,
                status: free ? BookingStatus.CONFIRMED : BookingStatus.PENDING,
                payment_status: free ? PaymentStatus.PAID : PaymentStatus.UNPAID,
                // an unpaid hold never outlives the slot start
                expires_at: free ? null : new Date(Math.min(Date.now() + holdMs, slot.start_at.getTime())),
                payment_reference: free ? null : generatePaymentReference(),
            },
        });

        const payment = await tx.payment.create({
            data: {
                booking_id: booking.id,
                amount: totalAmount,
                transaction_id: uuidv7(),
                status: free ? PaymentStatus.PAID : PaymentStatus.UNPAID,
                method: free ? null : (options.method ?? null),
                receiver: free ? null : (options.receiver ?? null),
            },
        });

        return { booking, payment, eventTitle: `${event.title} (${formatSlotLabel(slot.start_at)})`, free };
    });

    return { ...reserved, customerEmail: customer.email };
};

/** Undo a reservation when the payment provider call fails. */
const rollbackReservation = async (booking: { id: string; slot_id: string; seats: number }) => {
    await prisma.$transaction(async (tx) => {
        await cancelBookingAndReleaseSeats(tx, booking, [BookingStatus.PENDING]);
    });
};

/**
 * POST /booking. `payment_method`:
 * - BKASH / NAGAD / ROCKET → seats are held for the admin-configured minutes and the customer is sent to the
 *   QR checkout page (`checkoutUrl`) to pay and submit the TrxID (A2);
 * - STRIPE (default) → a Stripe Checkout Session is created (`paymentUrl`).
 * Free bookings are confirmed immediately whatever the method.
 */
const createBooking = async (userId: string, payload: ICreateBooking) => {
    const method = payload.payment_method ?? PaymentMethod.STRIPE;
    const settings = await getPaymentSettings();
    const slotId = await resolveSlotId(payload);
    const target = await prisma.eventSlot.findUnique({
        where: { id: slotId },
        select: { event: { select: { owner_id: true, per_person_price: true } } },
    });
    if (!target) throw new AppError(status.NOT_FOUND, "Time slot not found or not available for booking");
    const willBeFree = isFreeAmount(calculateTotal(target.event.per_person_price, payload.seats));

    if (!willBeFree && isQrMethod(method)) {
        if (!settings.enabled_methods.includes(method)) {
            throw new AppError(status.BAD_REQUEST, `${METHOD_LABEL[method]} payments are currently turned off`);
        }
        const accounts = await getReceivingAccounts(settings, target.event.owner_id);
        if (accounts.length === 0) {
            throw new AppError(
                status.BAD_REQUEST,
                "This organiser does not accept bKash / Nagad / Rocket payments yet. Please pay by card.",
            );
        }
        const chosen = accounts.find((a) => a.method === method) ?? accounts[0]!;
        const { booking, payment } = await reserveBooking(userId, { ...payload, slot_id: slotId }, "qr", {
            holdMinutes: settings.hold_minutes,
            method: chosen.method,
            receiver: settings.receiver_mode,
        });
        return { booking, payment, paymentUrl: null, checkoutUrl: `/booking/checkout/${booking.id}` };
    }

    if (!willBeFree && !settings.enabled_methods.includes(PaymentMethod.STRIPE)) {
        throw new AppError(status.BAD_REQUEST, "Card payments are currently turned off. Please choose bKash, Nagad or Rocket.");
    }

    const { booking, payment, eventTitle, free, customerEmail } = await reserveBooking(
        userId,
        { ...payload, slot_id: slotId },
        "checkout",
        { method: PaymentMethod.STRIPE, receiver: PaymentReceiver.PLATFORM },
    );

    if (free) {
        await notify.bookingConfirmed(booking.id, "free"); // A5
        return { booking, payment, paymentUrl: null, checkoutUrl: null };
    }

    let session;
    try {
        session = await createCheckoutSession({
            bookingId: booking.id,
            paymentId: payment.id,
            amount: booking.total_amount,
            eventTitle,
            customerEmail,
            expiresAt: booking.expires_at ?? new Date(Date.now() + envVars.UNPAID_BOOKING_TTL_MINUTES * MINUTE),
        });
    } catch (error) {
        await rollbackReservation(booking);
        throw error;
    }

    const updatedPayment = await prisma.payment.update({
        where: { id: payment.id },
        data: { stripe_session_id: session.id },
    });
    const updatedBooking = await prisma.booking.update({
        where: { id: booking.id },
        data: { expires_at: new Date(session.expires_at * 1000) },
    });

    return { booking: updatedBooking, payment: updatedPayment, paymentUrl: session.url, checkoutUrl: null };
};

const bookingWithPayLater = async (userId: string, payload: ICreateBooking) => {
    const { booking, payment } = await reserveBooking(userId, payload, "pay_later");
    return { booking, payment };
};

/**
 * Starts (or resumes) checkout for an unpaid booking. An open session is reused, so a booking never has
 * two payable sessions at the same time.
 */
const initiatePayment = async (bookingId: string, userId: string) => {
    const customer = await getActiveCustomer(userId);
    const settings = await getPaymentSettings();
    if (!settings.enabled_methods.includes(PaymentMethod.STRIPE)) {
        throw new AppError(status.BAD_REQUEST, "Card payments are currently turned off. Please choose bKash, Nagad or Rocket.");
    }

    const booking = await prisma.booking.findFirst({
        where: { id: bookingId, customer_id: customer.id },
        include: { event: true, payment: true, slot: true },
    });

    if (!booking) throw new AppError(status.NOT_FOUND, "Booking not found");
    const payment = booking.payment;
    if (!payment) throw new AppError(status.NOT_FOUND, "Payment data not found for this booking");

    if (payment.status === PaymentStatus.PAID || booking.payment_status === PaymentStatus.PAID) {
        throw new AppError(status.BAD_REQUEST, "Payment already completed for this booking");
    }
    if (payment.status === PaymentStatus.REFUNDED) {
        throw new AppError(status.BAD_REQUEST, "This booking was refunded");
    }
    if (booking.status === BookingStatus.PAYMENT_SUBMITTED) {
        throw new AppError(status.CONFLICT, "Your mobile payment is being verified. Please wait for the organiser.");
    }
    if (booking.status !== BookingStatus.PENDING) {
        throw new AppError(status.BAD_REQUEST, `Booking is ${booking.status.toLowerCase()} and cannot be paid`);
    }

    if (booking.expires_at && booking.expires_at.getTime() <= Date.now()) {
        await prisma.$transaction((tx) => cancelBookingAndReleaseSeats(tx, booking, [BookingStatus.PENDING]));
        throw new AppError(status.GONE, "This booking has expired. Please book again.");
    }
    if (booking.slot.status !== SlotStatus.OPEN || booking.slot.start_at.getTime() <= Date.now()) {
        await prisma.$transaction((tx) => cancelBookingAndReleaseSeats(tx, booking, [BookingStatus.PENDING]));
        throw new AppError(status.GONE, "This time slot has already started or was cancelled. Please book another time.");
    }

    // Reuse a still-open session
    if (payment.stripe_session_id) {
        const existing = await stripe.checkout.sessions.retrieve(payment.stripe_session_id);
        if (existing.status === "open" && existing.url) {
            return { paymentUrl: existing.url };
        }
        if (existing.status === "complete") {
            throw new AppError(status.CONFLICT, "Payment for this booking is already being processed");
        }
    }

    const session = await createCheckoutSession({
        bookingId: booking.id,
        paymentId: payment.id,
        amount: booking.total_amount,
        eventTitle: `${booking.event.title} (${formatSlotLabel(booking.slot.start_at)})`,
        customerEmail: customer.email,
        // At least the Stripe minimum; keeps the seats held while the customer is in checkout
        expiresAt: new Date(Date.now() + envVars.UNPAID_BOOKING_TTL_MINUTES * MINUTE),
    });

    const sessionExpiresAt = new Date(session.expires_at * 1000);

    // Compare-and-set so two parallel requests cannot both attach a session
    const swapped = await prisma.payment.updateMany({
        where: { id: payment.id, stripe_session_id: payment.stripe_session_id, status: { in: [PaymentStatus.UNPAID, PaymentStatus.FAILED] } },
        data: {
            stripe_session_id: session.id,
            status: PaymentStatus.UNPAID,
            method: PaymentMethod.STRIPE,
            receiver: PaymentReceiver.PLATFORM,
        },
    });

    if (swapped.count !== 1) {
        await expireCheckoutSession(session.id);
        throw new AppError(status.CONFLICT, "A payment for this booking is already in progress, please retry");
    }

    if (!booking.expires_at || booking.expires_at < sessionExpiresAt) {
        await prisma.booking.update({ where: { id: booking.id }, data: { expires_at: sessionExpiresAt } });
    }

    return { paymentUrl: session.url };
};

const bookingSlotSelect = { id: true, start_at: true, end_at: true, status: true } satisfies Prisma.EventSlotSelect;

/** A3: the ticket code is half of the QR ticket and only leaves the server signed (GET /booking/:id/ticket). */
const bookingOmit = { ticket_code: true } as const satisfies Prisma.BookingOmit;

const bookingInclude = (role: Role) =>
    ({
        customer: { select: { id: true, name: true, email: true, phone_number: true, profile_picture: true } },
        event: {
            select: {
                id: true,
                title: true,
                location: true,
                images: true,
                per_person_price: true,
                cancellation_policy: true,
                owner: { select: publicOwnerSelect },
            },
        },
        slot: { select: bookingSlotSelect },
        payment: {
            select: {
                id: true,
                amount: true,
                status: true,
                transaction_id: true,
                method: true,
                receiver: true,
                createdAt: true,
                updatedAt: true,
                ...(role === Role.ADMIN ? { stripe_session_id: true, stripe_payment_intent_id: true } : {}),
            },
        },
        payment_submissions: {
            select: {
                id: true,
                method: true,
                trx_id: true,
                sender_number: true,
                amount_claimed: true,
                screenshot_url: true,
                status: true,
                reject_reason: true,
                verified_at: true,
                createdAt: true,
            },
            orderBy: { createdAt: "desc" },
            take: 5,
        },
    }) satisfies Prisma.BookingInclude;

const getBookings = async (userId: string, role: Role, filters: IBookingFilters, options: IPaginationOptions) => {
    const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options, BOOKING_SORT_FIELDS);

    const andConditions: Prisma.BookingWhereInput[] = [];

    if (filters.status) andConditions.push({ status: filters.status });
    if (filters.payment_status) andConditions.push({ payment_status: filters.payment_status });

    const searchTerm = filters.searchTerm?.trim();
    if (searchTerm) {
        andConditions.push({
            OR: [
                { event: { title: { contains: searchTerm, mode: "insensitive" } } },
                { id: { contains: searchTerm, mode: "insensitive" } },
                { payment_reference: { contains: searchTerm, mode: "insensitive" } },
            ],
        });
    }

    if (role === Role.CUSTOMER) {
        andConditions.push({ customer: { user_id: userId } });
    } else if (role === Role.OWNER) {
        andConditions.push({ event: { owner: { user_id: userId } } });
    } else if (role !== Role.ADMIN) {
        throw new AppError(status.FORBIDDEN, "Invalid user role");
    }

    const whereCondition: Prisma.BookingWhereInput = andConditions.length > 0 ? { AND: andConditions } : {};

    const [bookings, total] = await Promise.all([
        prisma.booking.findMany({
            where: whereCondition,
            include: bookingInclude(role),
            omit: bookingOmit,
            skip,
            take: limit,
            orderBy: sortBy === "slot_start" ? { slot: { start_at: sortOrder } } : { [sortBy]: sortOrder },
        }),
        prisma.booking.count({ where: whereCondition }),
    ]);

    return {
        meta: { page, limit, total },
        data: bookings,
    };
};

const getBookingById = async (id: string, userId: string, role: Role) => {
    const booking = await prisma.booking.findUnique({
        where: { id },
        omit: bookingOmit,
        include: {
            ...bookingInclude(role),
            customer: { select: { id: true, user_id: true, name: true, email: true, phone_number: true, profile_picture: true } },
            event: {
                select: {
                    id: true,
                    title: true,
                    location: true,
                    images: true,
                    per_person_price: true,
                    cancellation_policy: true,
                    owner: { select: { ...publicOwnerSelect, user_id: true } },
                },
            },
        },
    });

    if (!booking) {
        throw new AppError(status.NOT_FOUND, "Booking not found");
    }

    if (role === Role.CUSTOMER && booking.customer.user_id !== userId) {
        throw new AppError(status.NOT_FOUND, "Booking not found");
    }
    if (role === Role.OWNER && booking.event.owner.user_id !== userId) {
        throw new AppError(status.NOT_FOUND, "Booking not found");
    }

    // strip internal user ids from the response
    const { user_id: _customerUserId, ...customer } = booking.customer;
    const { user_id: _ownerUserId, ...owner } = booking.event.owner;
    return { ...booking, customer, event: { ...booking.event, owner } };
};

/** True when the payment went through Stripe (refunds are automatic). */
const isStripePayment = (payment: {
    method: PaymentMethod | null;
    stripe_session_id: string | null;
    stripe_payment_intent_id: string | null;
}) =>
    payment.method === PaymentMethod.STRIPE ||
    (payment.method === null && Boolean(payment.stripe_payment_intent_id || payment.stripe_session_id));

const cancelInclude = {
    payment: true,
    slot: { select: { start_at: true } },
    event: { select: { cancellation_policy: true, owner: { select: { user_id: true } } } },
    customer: { select: { phone_number: true, user_id: true } },
    payment_submissions: {
        where: { status: { in: [PaymentSubmissionStatus.CONFIRMED, PaymentSubmissionStatus.SUBMITTED] } },
        orderBy: { createdAt: "desc" },
        take: 1,
    },
} satisfies Prisma.BookingInclude;

type CancelBookingRow = Prisma.BookingGetPayload<{ include: typeof cancelInclude }>;
type CancellationPolicyValue = Parameters<typeof calculateRefund>[0]["policy"];

/**
 * Refund a cancellation would give right now (A6). Paid = PAID payment amount; a payment still waiting for
 * verification (PAYMENT_SUBMITTED, cancelled by the organiser/system) is treated as received, so it is refunded.
 */
const computeRefund = (booking: CancelBookingRow, actor: CancelActor, policy: CancellationPolicyValue, now = new Date()) => {
    const paidAmount =
        booking.payment?.status === PaymentStatus.PAID
            ? booking.payment.amount
            : booking.status === BookingStatus.PAYMENT_SUBMITTED
              ? (booking.payment_submissions[0]?.amount_claimed ?? booking.total_amount)
              : 0;
    return calculateRefund({ paidAmount, policy, slotStartAt: booking.slot.start_at, cancelledBy: actor, now });
};

/**
 * Cancels a booking (A6): releases seats exactly once, computes the refund from the event's cancellation
 * policy and
 * - Stripe payments: refunds automatically through Stripe (partial amounts supported);
 * - QR (bKash/Nagad/Rocket) payments: records a "refund due" (refund_status = PENDING) that the receiver
 *   settles by sending the money back and marking it refunded with the refund TrxID;
 * - unpaid bookings: expires an open Stripe checkout.
 */
const cancelBooking = async (bookingId: string, reason: string, actor: CancelActor = "SYSTEM") => {
    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: cancelInclude });
    const settings = await getPaymentSettings();
    const policy = booking.event.cancellation_policy ?? settings.default_cancellation_policy;
    const refund = computeRefund(booking, actor, policy);

    const payment = booking.payment;
    const paid = payment?.status === PaymentStatus.PAID;
    const stripePaid = Boolean(paid && payment && isStripePayment(payment));
    const manualRefundDue = refund.amount > 0 && !stripePaid;
    const submission = booking.payment_submissions[0];

    const cancelled = await prisma.$transaction(async (tx) => {
        const ok = await cancelBookingAndReleaseSeats(tx, booking);
        if (!ok) return false;
        await tx.booking.update({
            where: { id: booking.id },
            data: {
                cancelled_at: new Date(),
                cancelled_by_role: actor === "SYSTEM" ? null : actor,
                refund_amount: refund.amount,
                refund_percent: refund.percent,
                refund_status: manualRefundDue ? RefundStatus.PENDING : null,
                refund_to_number: manualRefundDue ? (submission?.sender_number ?? booking.customer.phone_number ?? null) : null,
                refund_note:
                    booking.status === BookingStatus.PAYMENT_SUBMITTED
                        ? "Cancelled before the payment was verified: refund it if the money was received."
                        : null,
            },
        });
        if (submission && submission.status === PaymentSubmissionStatus.SUBMITTED) {
            await tx.paymentSubmission.updateMany({
                where: { id: submission.id, status: PaymentSubmissionStatus.SUBMITTED },
                data: { status: PaymentSubmissionStatus.REJECTED, reject_reason: "Booking cancelled before verification" },
            });
        }
        return true;
    });
    if (!cancelled) {
        throw new AppError(status.CONFLICT, "Booking was already updated by another request");
    }
    await notify.bookingCancelled(booking.id, reason); // A5 (customer + owner); never throws

    if (!payment) return refund;

    if (stripePaid) {
        if (refund.amount <= 0) return refund;
        try {
            await refundPayment(payment.id, reason, refund.amount);
        } catch (error) {
            console.error(`Refund failed for payment ${payment.id}:`, (error as Error)?.message);
            // keep it visible in the refunds list so it can be settled manually
            await prisma.booking.update({ where: { id: booking.id }, data: { refund_status: RefundStatus.PENDING } });
            throw new AppError(
                status.BAD_GATEWAY,
                "Booking cancelled, but the automatic refund failed. Our team has been notified and will refund you manually.",
            );
        }
    } else if (!paid) {
        await expireCheckoutSession(payment.stripe_session_id);
    }
    return refund;
};

/** GET /booking/:id/refund-preview — what cancelling now would refund (cancel dialog, A6). */
const getRefundPreview = async (id: string, userId: string, role: Role) => {
    const booking = await prisma.booking.findUnique({ where: { id }, include: cancelInclude });
    if (!booking) throw new AppError(status.NOT_FOUND, "Booking not found");
    if (role === Role.CUSTOMER && booking.customer.user_id !== userId) throw new AppError(status.NOT_FOUND, "Booking not found");
    if (role === Role.OWNER && booking.event.owner.user_id !== userId) throw new AppError(status.NOT_FOUND, "Booking not found");

    const settings = await getPaymentSettings();
    const policy = booking.event.cancellation_policy ?? settings.default_cancellation_policy;
    const refund = computeRefund(booking, role, policy);
    const decision = evaluateBookingTransition({
        role,
        from: booking.status,
        to: BookingStatus.CANCELLED,
        paymentStatus: booking.payment_status,
        isBookingCustomer: booking.customer.user_id === userId,
        isEventOwner: booking.event.owner.user_id === userId,
    });
    const payment = booking.payment;
    const paid = payment?.status === PaymentStatus.PAID;

    return {
        booking_id: booking.id,
        status: booking.status,
        can_cancel: decision.allowed,
        reason: decision.allowed ? null : decision.reason,
        paid_amount: paid ? payment!.amount : 0,
        refund_amount: refund.amount,
        refund_percent: refund.percent,
        tier: refund.tier,
        hours_before_start: refund.hoursBeforeStart,
        policy,
        tiers: describePolicy(policy),
        method: payment?.method ?? null,
        /** Stripe refunds are automatic; QR refunds are sent manually by whoever received the money */
        automatic: Boolean(paid && payment && isStripePayment(payment)),
    };
};

const updateBookingStatus = async (id: string, nextStatus: BookingStatus, userId: string, role: Role) => {
    const booking = await prisma.booking.findUnique({
        where: { id },
        include: { event: { include: { owner: true } }, customer: true },
    });

    if (!booking) {
        throw new AppError(status.NOT_FOUND, "Booking not found");
    }

    const decision = evaluateBookingTransition({
        role,
        from: booking.status,
        to: nextStatus,
        paymentStatus: booking.payment_status,
        isBookingCustomer: booking.customer.user_id === userId,
        isEventOwner: booking.event.owner.user_id === userId,
    });

    if (!decision.allowed) {
        throw new AppError(decision.status, decision.reason);
    }

    if (nextStatus === BookingStatus.CANCELLED) {
        await cancelBooking(booking.id, `cancelled_by_${role.toLowerCase()}`, role);
    } else {
        // CONFIRMED / COMPLETED: no seat changes (COMPLETED seats were used, not released)
        const result = await prisma.booking.updateMany({
            where: { id: booking.id, status: booking.status },
            data: { status: nextStatus, ...(nextStatus === BookingStatus.CONFIRMED ? { expires_at: null } : {}) },
        });
        if (result.count !== 1) {
            throw new AppError(status.CONFLICT, "Booking was already updated by another request");
        }
        if (nextStatus === BookingStatus.CONFIRMED) await notify.bookingConfirmed(booking.id, "status"); // A5
    }

    return prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: bookingInclude(role), omit: bookingOmit });
};

/**
 * Admin "delete": bookings are never hard-deleted (payment history is kept).
 * An open booking is cancelled (seats released, paid bookings refunded); a closed one is left untouched.
 */
const deleteBooking = async (id: string) => {
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) throw new AppError(status.NOT_FOUND, "Booking not found");

    if (SEAT_HOLDING_STATUSES.includes(booking.status)) {
        await cancelBooking(booking.id, "cancelled_by_admin", Role.ADMIN);
    }

    return prisma.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude(Role.ADMIN), omit: bookingOmit });
};

/**
 * Cancels unpaid bookings whose hold expired and releases their seats (run by the cron endpoint and the
 * in-process scheduler). QR bookings that already have a submitted TrxID (PAYMENT_SUBMITTED) never expire here.
 */
const releaseExpiredBookings = async (batchSize = 100) => {
    const expired = await prisma.booking.findMany({
        where: {
            status: BookingStatus.PENDING,
            payment_status: { in: [PaymentStatus.UNPAID, PaymentStatus.FAILED] },
            expires_at: { lte: new Date() },
        },
        include: { payment: { select: { id: true, stripe_session_id: true } } },
        take: batchSize,
        orderBy: { expires_at: "asc" },
    });

    let released = 0;
    for (const booking of expired) {
        const cancelled = await prisma.$transaction(async (tx) => {
            const ok = await cancelBookingAndReleaseSeats(tx, booking, [BookingStatus.PENDING]);
            if (ok) {
                await tx.booking.update({
                    where: { id: booking.id },
                    data: { cancelled_at: new Date(), refund_amount: 0, refund_percent: 0, refund_note: "Payment hold expired" },
                });
            }
            return ok;
        });
        if (cancelled) {
            released++;
            await expireCheckoutSession(booking.payment?.stripe_session_id);
        }
    }

    return { checked: expired.length, released };
};

/** Marks CONFIRMED bookings whose slot has ended as COMPLETED (run by the cron endpoint). */
const completeFinishedBookings = async () => {
    const result = await prisma.booking.updateMany({
        where: { status: BookingStatus.CONFIRMED, slot: { end_at: { lt: new Date() } } },
        data: { status: BookingStatus.COMPLETED },
    });
    return { completed: result.count };
};

export const bookingService = {
    createBooking,
    bookingWithPayLater,
    initiatePayment,
    getBookings,
    getBookingById,
    updateBookingStatus,
    deleteBooking,
    releaseExpiredBookings,
    completeFinishedBookings,
    getRefundPreview,
    /** Cancel + release seats + refund/expire checkout (used when an owner cancels a slot: SYSTEM → 100 % refund) */
    cancelBookingById: cancelBooking,
};
