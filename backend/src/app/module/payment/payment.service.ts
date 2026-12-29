import Stripe from "stripe";
import status from "http-status";
import { BookingStatus, PaymentStatus } from "../../../generated/prisma/enums.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { recordBookingLedger } from "../ledger/ledger.service.js";
import { stripe } from "../../config/stripe.config.js";
import { appUrl } from "../../config/env.js";
import AppError from "../../errorHelpers/AppError.js";
import { roundMoney, toMinorUnits } from "../../utils/money.js";
import { SEAT_HOLDING_STATUSES } from "../../utils/bookingStatus.js";
import { notify } from "../notification/notification.events.js";

export const STRIPE_CURRENCY = "bdt";

type Tx = Prisma.TransactionClient;

const toJson = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

const intentIdOf = (value: string | Stripe.PaymentIntent | null | undefined): string | null =>
    !value ? null : typeof value === "string" ? value : value.id;

/** URLs the web client handles. Query params: booking_id & payment_id. */
export const paymentReturnUrls = (bookingId: string, paymentId: string) => {
    const query = `booking_id=${encodeURIComponent(bookingId)}&payment_id=${encodeURIComponent(paymentId)}`;
    return {
        success_url: `${appUrl}/payment/payment-success?${query}`,
        cancel_url: `${appUrl}/payment/payment-failed?${query}`,
    };
};

/** Creates a Stripe Checkout Session. Must be called OUTSIDE any Prisma interactive transaction. */
export const createCheckoutSession = async (params: {
    bookingId: string;
    paymentId: string;
    amount: number;
    eventTitle: string;
    customerEmail?: string | null | undefined;
    expiresAt: Date;
}) => {
    const unitAmount = toMinorUnits(params.amount);
    if (unitAmount <= 0) {
        throw new AppError(status.BAD_REQUEST, "Free bookings do not require payment");
    }

    // Stripe requires 30 min .. 24 h; keep a small safety margin
    const minExpiry = Date.now() + 31 * 60 * 1000;
    const maxExpiry = Date.now() + 23.5 * 60 * 60 * 1000;
    const expiresAtMs = Math.min(Math.max(params.expiresAt.getTime(), minExpiry), maxExpiry);

    const metadata = { bookingId: params.bookingId, paymentId: params.paymentId };

    return stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        client_reference_id: params.bookingId,
        ...(params.customerEmail ? { customer_email: params.customerEmail } : {}),
        line_items: [
            {
                price_data: {
                    currency: STRIPE_CURRENCY,
                    product_data: { name: `Booking for ${params.eventTitle}`.slice(0, 250) },
                    unit_amount: unitAmount,
                },
                quantity: 1,
            },
        ],
        metadata,
        payment_intent_data: { metadata },
        expires_at: Math.floor(expiresAtMs / 1000),
        ...paymentReturnUrls(params.bookingId, params.paymentId),
    });
};

/** Best-effort: expires an open checkout session so it can no longer be paid. */
export const expireCheckoutSession = async (sessionId: string | null | undefined) => {
    if (!sessionId) return;
    try {
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (session.status === "open") await stripe.checkout.sessions.expire(sessionId);
    } catch (error) {
        console.error(`Could not expire checkout session ${sessionId}:`, (error as Error)?.message);
    }
};

/**
 * Cancels a booking (only if it is still in one of `fromStatuses`) and releases its seats back to its slot, atomically.
 * Returns false when another request already changed the booking (no double seat release).
 */
export const cancelBookingAndReleaseSeats = async (
    tx: Tx,
    booking: { id: string; slot_id: string; seats: number },
    fromStatuses: BookingStatus[] = SEAT_HOLDING_STATUSES,
) => {
    const result = await tx.booking.updateMany({
        where: { id: booking.id, status: { in: fromStatuses } },
        data: { status: BookingStatus.CANCELLED, expires_at: null },
    });

    if (result.count !== 1) return false;

    // Never release more than the slot's capacity (CHECK remaining_seats <= capacity), e.g. after a capacity edit
    await tx.$executeRaw`
        UPDATE "event_slot"
        SET "remaining_seats" = LEAST("capacity", "remaining_seats" + ${booking.seats}), "updatedAt" = NOW()
        WHERE "id" = ${booking.slot_id}`;
    return true;
};

/**
 * Refunds a PAID Stripe payment (fully, or `amount` major units for a partial refund by the refund policy)
 * and marks payment + booking REFUNDED (booking.refund_status = REFUNDED, refund_trx_id = Stripe refund id).
 * Idempotent: Stripe idempotency key per payment intent + amount, and a no-op if already refunded.
 */
export const refundPayment = async (paymentId: string, reason: string, amount?: number) => {
    const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new AppError(status.NOT_FOUND, "Payment not found");
    if (payment.status === PaymentStatus.REFUNDED) return payment;
    if (payment.status !== PaymentStatus.PAID) {
        throw new AppError(status.BAD_REQUEST, "Only paid payments can be refunded");
    }

    const refundAmount = amount === undefined ? payment.amount : Math.min(roundMoney(amount), payment.amount);
    const partial = toMinorUnits(refundAmount) < toMinorUnits(payment.amount);

    let paymentIntentId = payment.stripe_payment_intent_id;
    if (!paymentIntentId && payment.stripe_session_id) {
        const session = await stripe.checkout.sessions.retrieve(payment.stripe_session_id);
        paymentIntentId = intentIdOf(session.payment_intent);
    }

    let stripeRefundId: string | null = null;
    if (!paymentIntentId) {
        // Free / manually marked payments have nothing to refund at Stripe
        if (toMinorUnits(refundAmount) > 0) {
            throw new AppError(status.CONFLICT, "No Stripe payment found to refund — please refund manually");
        }
    } else if (toMinorUnits(refundAmount) > 0) {
        const refund = await stripe.refunds.create(
            {
                payment_intent: paymentIntentId,
                ...(partial ? { amount: toMinorUnits(refundAmount) } : {}),
                metadata: { paymentId: payment.id, bookingId: payment.booking_id, reason },
            },
            { idempotencyKey: `refund-${payment.id}-${paymentIntentId}-${toMinorUnits(refundAmount)}` },
        );
        stripeRefundId = refund.id;
    }

    const refunded = await prisma.$transaction(async (tx) => {
        await tx.booking.update({
            where: { id: payment.booking_id },
            data: {
                payment_status: PaymentStatus.REFUNDED,
                refund_status: "REFUNDED",
                refund_amount: refundAmount,
                refunded_at: new Date(),
                ...(stripeRefundId ? { refund_trx_id: stripeRefundId } : {}),
            },
        });
        return tx.payment.update({
            where: { id: payment.id },
            data: { status: PaymentStatus.REFUNDED, stripe_payment_intent_id: paymentIntentId },
        });
    });
    await recordBookingLedger(payment.booking_id); // C4: REFUND entry (never throws)
    return refunded;
};

const findPaymentForSession = async (session: Stripe.Checkout.Session) => {
    const bySession = await prisma.payment.findUnique({ where: { stripe_session_id: session.id } });
    if (bySession) return bySession;

    const paymentId = session.metadata?.paymentId;
    const bookingId = session.metadata?.bookingId;
    if (!paymentId || !bookingId) return null;

    const byMetadata = await prisma.payment.findUnique({ where: { id: paymentId } });
    return byMetadata && byMetadata.booking_id === bookingId ? byMetadata : null;
};

const handleCheckoutCompleted = async (event: Stripe.Event, session: Stripe.Checkout.Session) => {
    if (session.payment_status !== "paid") {
        // async payment methods: wait for checkout.session.async_payment_succeeded
        return { message: `Session ${session.id} not paid yet (${session.payment_status})` };
    }

    const payment = await findPaymentForSession(session);
    if (!payment) {
        console.error(`Webhook: no payment found for checkout session ${session.id}`);
        return { message: "Payment not found for session" };
    }

    const paymentIntentId = intentIdOf(session.payment_intent);

    // Amount / currency must match what we charged for
    if (session.amount_total !== toMinorUnits(payment.amount) || session.currency !== STRIPE_CURRENCY) {
        console.error(
            `Webhook: amount mismatch for payment ${payment.id} (expected ${toMinorUnits(payment.amount)} ${STRIPE_CURRENCY}, got ${session.amount_total} ${session.currency})`,
        );
        return { message: "Amount mismatch — payment not applied" };
    }

    if (payment.status === PaymentStatus.PAID || payment.status === PaymentStatus.REFUNDED) {
        // Already settled. A *different* payment intent means the customer paid twice → refund the duplicate.
        if (paymentIntentId && payment.stripe_payment_intent_id && paymentIntentId !== payment.stripe_payment_intent_id) {
            await stripe.refunds.create(
                { payment_intent: paymentIntentId, metadata: { paymentId: payment.id, reason: "duplicate_payment" } },
                { idempotencyKey: `refund-duplicate-${paymentIntentId}` },
            );
            console.warn(`Webhook: refunded duplicate payment ${paymentIntentId} for payment ${payment.id}`);
            return { message: "Duplicate payment refunded" };
        }
        return { message: `Payment ${payment.id} already processed` };
    }

    const outcome = await prisma.$transaction(async (tx) => {
        const updated = await tx.payment.updateMany({
            where: { id: payment.id, status: { in: [PaymentStatus.UNPAID, PaymentStatus.FAILED] } },
            data: {
                status: PaymentStatus.PAID,
                method: "STRIPE",
                receiver: "PLATFORM",
                stripe_event_id: event.id,
                stripe_session_id: session.id,
                stripe_payment_intent_id: paymentIntentId,
                payment_gateway_data: toJson(session),
            },
        });
        if (updated.count !== 1) return "already_processed" as const;

        const booking = await tx.booking.findUniqueOrThrow({ where: { id: payment.booking_id } });

        if (booking.status === BookingStatus.CANCELLED) {
            await tx.booking.update({ where: { id: booking.id }, data: { payment_status: PaymentStatus.PAID } });
            return "refund_cancelled" as const;
        }

        await tx.booking.update({
            where: { id: booking.id },
            data: {
                payment_status: PaymentStatus.PAID,
                status:
                    booking.status === BookingStatus.PENDING || booking.status === BookingStatus.PAYMENT_SUBMITTED
                        ? BookingStatus.CONFIRMED
                        : booking.status,
                expires_at: null,
            },
        });
        return "confirmed" as const;
    });

    if (outcome === "refund_cancelled") {
        // Paid after the booking was cancelled/expired (seats were already released) → give the money back
        await refundPayment(payment.id, "booking_cancelled_before_payment");
        return { message: `Booking ${payment.booking_id} was cancelled — payment refunded` };
    }

    if (outcome === "confirmed") await notify.bookingConfirmed(payment.booking_id, "stripe"); // A5
    if (outcome === "confirmed") await recordBookingLedger(payment.booking_id); // C4: SALE entry (never throws)

    if (outcome === "confirmed" && payment.stripe_session_id && payment.stripe_session_id !== session.id) {
        await expireCheckoutSession(payment.stripe_session_id);
    }

    return { message: `Payment ${payment.id}: ${outcome}` };
};

const handleCheckoutExpired = async (session: Stripe.Checkout.Session) => {
    // Only the booking's *current* session matters; older replaced sessions are ignored
    const payment = await prisma.payment.findUnique({
        where: { stripe_session_id: session.id },
        include: { booking: true },
    });
    if (!payment || payment.status === PaymentStatus.PAID || payment.status === PaymentStatus.REFUNDED) {
        return { message: "Nothing to do" };
    }

    const booking = payment.booking;
    const holdOver = !booking.expires_at || booking.expires_at.getTime() <= Date.now() + 60 * 1000;

    if (booking.status === BookingStatus.PENDING && booking.payment_status !== PaymentStatus.PAID && holdOver) {
        await prisma.$transaction(async (tx) => {
            const cancelled = await cancelBookingAndReleaseSeats(tx, booking, [BookingStatus.PENDING]);
            if (cancelled) {
                await tx.payment.update({
                    where: { id: payment.id },
                    data: { status: PaymentStatus.FAILED, stripe_session_id: null },
                });
                await tx.booking.update({ where: { id: booking.id }, data: { payment_status: PaymentStatus.FAILED } });
            }
        });
        return { message: `Booking ${booking.id} cancelled after checkout expiry` };
    }

    // Pay-later booking still inside its hold window: the customer can start a new checkout
    await prisma.payment.update({ where: { id: payment.id }, data: { stripe_session_id: null } });
    return { message: "Checkout session cleared" };
};

const handlePaymentFailed = async (intent: Stripe.PaymentIntent) => {
    const paymentId = intent.metadata?.paymentId;
    if (!paymentId) return { message: "No payment metadata" };

    await prisma.payment.updateMany({
        where: { id: paymentId, status: PaymentStatus.UNPAID },
        data: { status: PaymentStatus.FAILED },
    });
    return { message: `Payment ${paymentId} marked failed` };
};

const handleChargeRefunded = async (charge: Stripe.Charge) => {
    const paymentIntentId = intentIdOf(charge.payment_intent);
    if (!paymentIntentId || !charge.refunded) return { message: "Partial or unknown refund ignored" };

    const payment = await prisma.payment.findUnique({ where: { stripe_payment_intent_id: paymentIntentId } });
    if (!payment || payment.status === PaymentStatus.REFUNDED) return { message: "Nothing to do" };

    await prisma.$transaction([
        prisma.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.REFUNDED } }),
        prisma.booking.update({ where: { id: payment.booking_id }, data: { payment_status: PaymentStatus.REFUNDED } }),
    ]);
    await recordBookingLedger(payment.booking_id); // C4
    return { message: `Payment ${payment.id} marked refunded` };
};

const handlerStripeWebhookEvent = async (event: Stripe.Event) => {
    const alreadyProcessed = await prisma.payment.findFirst({
        where: { stripe_event_id: event.id },
        select: { id: true },
    });
    if (alreadyProcessed) {
        return { message: `Event ${event.id} already processed. Skipping` };
    }

    switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded":
            return handleCheckoutCompleted(event, event.data.object);
        case "checkout.session.expired":
            return handleCheckoutExpired(event.data.object);
        case "checkout.session.async_payment_failed": {
            const payment = await findPaymentForSession(event.data.object);
            if (payment) {
                await prisma.payment.updateMany({
                    where: { id: payment.id, status: PaymentStatus.UNPAID },
                    data: { status: PaymentStatus.FAILED },
                });
            }
            return { message: "Async payment failed recorded" };
        }
        case "payment_intent.payment_failed":
            return handlePaymentFailed(event.data.object);
        case "charge.refunded":
            return handleChargeRefunded(event.data.object);
        default:
            return { message: `Unhandled event type ${event.type}` };
    }
};

export const PaymentService = {
    handlerStripeWebhookEvent,
    refundPayment,
};
