import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import {
    BookingStatus,
    PaymentMethod,
    PaymentReceiver,
    PaymentStatus,
    PaymentSubmissionStatus,
    Role,
    SlotStatus,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { recordBookingLedger } from "../ledger/ledger.service.js";
import AppError from "../../errorHelpers/AppError.js";
import { deleteFileFromCloudinary } from "../../config/cloudinary.config.js";
import { uploadedImageUrl } from "../../config/imageUpload.config.js";
import { evaluateBookingTransition } from "../../utils/bookingStatus.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import {
    generatePaymentReference,
    isValidTrxId,
    METHOD_LABEL,
    normalizeBdMobile,
    normalizeTrxId,
    paymentSteps,
    QrMethod,
} from "../../utils/manualPayment.js";
import { describePolicy } from "../../utils/refundPolicy.js";
import { cancelBookingAndReleaseSeats } from "../payment/payment.service.js";
import { getPaymentSettings, getReceivingAccounts, publicAccountSelect, receivingAccountWhere } from "./paymentSettings.service.js";
import { IActor } from "./paymentAccount.service.js";
import { notify } from "../notification/notification.events.js";
import { riskService } from "../risk/risk.service.js";
import { TListSubmissionsQuery, TSubmitPayment, TVerifyPayment } from "./manualPayment.validation.js";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
/** B7: QR payments are paused for a customer with this many rejected TrxIDs in the last 24 hours */
export const MAX_REJECTED_SUBMISSIONS_PER_DAY = 3;

const checkoutBookingInclude = {
    payment: true,
    slot: true,
    event: { select: { id: true, title: true, location: true, images: true, owner_id: true, cancellation_policy: true } },
    customer: { select: { id: true, user_id: true, name: true, phone_number: true } },
    payment_submissions: {
        orderBy: { createdAt: "desc" },
        take: 5,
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
    },
} satisfies Prisma.BookingInclude;

type CheckoutBooking = Prisma.BookingGetPayload<{ include: typeof checkoutBookingInclude }>;

/** The customer's own booking (404 for anybody else, so ids cannot be probed). */
const getCustomerBooking = async (bookingId: string, userId: string): Promise<CheckoutBooking> => {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: checkoutBookingInclude });
    if (!booking || booking.customer.user_id !== userId) throw new AppError(status.NOT_FOUND, "Booking not found");
    return booking;
};

/** Releases an unpaid PENDING booking whose hold is over (or whose slot started / was cancelled). */
const releaseIfExpired = async (booking: CheckoutBooking) => {
    if (booking.status !== BookingStatus.PENDING) return false;
    const now = Date.now();
    const holdOver = booking.expires_at !== null && booking.expires_at.getTime() <= now;
    const slotGone = booking.slot.status !== SlotStatus.OPEN || booking.slot.start_at.getTime() <= now;
    if (!holdOver && !slotGone) return false;
    await prisma.$transaction(async (tx) => {
        const ok = await cancelBookingAndReleaseSeats(tx, booking, [BookingStatus.PENDING]);
        if (ok) {
            await tx.booking.update({
                where: { id: booking.id },
                data: { cancelled_at: new Date(), refund_amount: 0, refund_percent: 0, refund_note: "Payment hold expired" },
            });
        }
    });
    return true;
};

/**
 * GET /booking/:id/payment-options — everything the QR checkout page needs, for the booking's customer only:
 * amount, reference (CW-XXXXXX), hold expiry, and per enabled method the receiving account (QR, number, type)
 * with step-by-step instructions.
 */
const getPaymentInstructions = async (bookingId: string, userId: string) => {
    let booking = await getCustomerBooking(bookingId, userId);

    if (await releaseIfExpired(booking)) {
        throw new AppError(status.GONE, "The payment time for this booking is over and the seats were released. Please book again.");
    }

    if (!booking.payment_reference && booking.status === BookingStatus.PENDING) {
        // bookings created before A2 get a reference on first use
        await prisma.booking.updateMany({
            where: { id: booking.id, payment_reference: null },
            data: { payment_reference: generatePaymentReference() },
        });
        booking = await getCustomerBooking(bookingId, userId);
    }

    const settings = await getPaymentSettings();
    const accounts = await getReceivingAccounts(settings, booking.event.owner_id);
    const reference = booking.payment_reference ?? "";
    const policy = booking.event.cancellation_policy ?? settings.default_cancellation_policy;

    return {
        booking: {
            id: booking.id,
            status: booking.status,
            payment_status: booking.payment_status,
            seats: booking.seats,
            total_amount: booking.total_amount,
            expires_at: booking.expires_at,
            payment_reference: booking.payment_reference,
            event: { id: booking.event.id, title: booking.event.title, location: booking.event.location, image: booking.event.images[0] ?? null },
            slot: { id: booking.slot.id, start_at: booking.slot.start_at, end_at: booking.slot.end_at },
        },
        amount: booking.total_amount,
        currency: "BDT",
        reference,
        expires_at: booking.expires_at,
        server_time: new Date(),
        receiver_mode: settings.receiver_mode,
        screenshot_required: settings.screenshot_required,
        instructions: settings.instructions,
        stripe_enabled: settings.enabled_methods.includes(PaymentMethod.STRIPE),
        preferred_method: booking.payment?.method ?? null,
        methods: accounts.map((account) => ({
            method: account.method,
            label: METHOD_LABEL[account.method],
            account,
            steps: paymentSteps(account.method as QrMethod, account.account_type, reference),
        })),
        submissions: booking.payment_submissions,
        cancellation_policy: policy,
        cancellation_tiers: describePolicy(policy),
    };
};

/** B7: blocks QR payments for a customer whose TrxIDs were rejected repeatedly. */
const assertNotBlocked = async (customerId: string) => {
    const rejected = await prisma.paymentSubmission.count({
        where: {
            status: PaymentSubmissionStatus.REJECTED,
            booking: { customer_id: customerId },
            verified_by: { not: null },
            verified_at: { gte: new Date(Date.now() - 24 * HOUR) },
        },
    });
    if (rejected >= MAX_REJECTED_SUBMISSIONS_PER_DAY) {
        void riskService.flagRepeatedRejections(customerId, rejected);
        throw new AppError(
            status.TOO_MANY_REQUESTS,
            "Several of your payments were rejected today, so mobile payments are paused for your account. Please contact support.",
        );
    }
};

/** The only unique constraint touched by the submission transaction is (method, trx_id). */
const isTrxConflict = (error: unknown) =>
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

const duplicateTrx = () =>
    new AppError(status.CONFLICT, "This TrxID has already been submitted. Please check the TrxID in your payment SMS.");

/**
 * POST /booking/:id/payment-submission — the customer submits TrxID + sender number (+ screenshot).
 * PENDING → PAYMENT_SUBMITTED (guarded update), TrxID unique per method (duplicate → 409).
 */
const submitPayment = async (
    bookingId: string,
    userId: string,
    payload: TSubmitPayment,
    file?: Express.Multer.File,
) => {
    const screenshot = uploadedImageUrl(file) ?? payload.screenshot_url ?? null;
    const cleanupUpload = () => deleteFileFromCloudinary(file?.path);

    try {
        const booking = await getCustomerBooking(bookingId, userId);
        const settings = await getPaymentSettings();

        if (booking.status === BookingStatus.PAYMENT_SUBMITTED) {
            throw new AppError(status.CONFLICT, "A payment for this booking is already being verified");
        }
        if (await releaseIfExpired(booking)) {
            throw new AppError(status.GONE, "The payment time for this booking is over and the seats were released. Please book again.");
        }

        const decision = evaluateBookingTransition({
            role: Role.CUSTOMER,
            from: booking.status,
            to: BookingStatus.PAYMENT_SUBMITTED,
            paymentStatus: booking.payment_status,
            isBookingCustomer: true,
            isEventOwner: false,
            via: "payment_submission",
        });
        if (!decision.allowed) throw new AppError(decision.status, decision.reason);

        await assertNotBlocked(booking.customer.id);

        if (!settings.enabled_methods.includes(payload.method)) {
            throw new AppError(status.BAD_REQUEST, `${METHOD_LABEL[payload.method]} payments are currently turned off`);
        }
        const account = await prisma.paymentAccount.findFirst({
            where: receivingAccountWhere(settings, booking.event.owner_id, payload.method),
            select: publicAccountSelect,
            orderBy: [{ reviewed_at: "desc" }, { createdAt: "desc" }],
        });
        if (!account) throw new AppError(status.BAD_REQUEST, `${METHOD_LABEL[payload.method]} is not available for this booking`);

        const trxId = normalizeTrxId(payload.trx_id);
        if (!isValidTrxId(trxId)) {
            throw new AppError(status.BAD_REQUEST, "That does not look like a valid TrxID (6–20 letters and digits, e.g. 9AB7C6D5E4)");
        }
        const sender = normalizeBdMobile(payload.sender_number, payload.method);
        if (!sender) throw new AppError(status.BAD_REQUEST, "Please enter the mobile number you paid from (01XXXXXXXXX)");
        if (settings.screenshot_required && !screenshot) {
            throw new AppError(status.BAD_REQUEST, "Please attach a screenshot of the payment");
        }

        // B7: a TrxID can be used once per method
        const existing = await prisma.paymentSubmission.findFirst({
            where: { method: payload.method, trx_id: trxId },
            select: { id: true, booking_id: true },
        });
        if (existing) {
            console.warn(`[B7] duplicate TrxID ${trxId} (${payload.method}) for booking ${booking.id}, first used on ${existing.booking_id}`);
            void riskService.flagDuplicateTrx({
                method: payload.method,
                trx_id: trxId,
                booking_id: booking.id,
                customer_id: booking.customer.id,
                first_booking_id: existing.booking_id,
            });
            throw duplicateTrx();
        }

        const submission = await prisma.$transaction(async (tx) => {
            const moved = await tx.booking.updateMany({
                where: {
                    id: booking.id,
                    status: BookingStatus.PENDING,
                    payment_status: { in: [PaymentStatus.UNPAID, PaymentStatus.FAILED] },
                    OR: [{ expires_at: null }, { expires_at: { gt: new Date() } }],
                },
                data: { status: BookingStatus.PAYMENT_SUBMITTED, expires_at: null },
            });
            if (moved.count !== 1) throw new AppError(status.CONFLICT, "Booking was already updated by another request");

            if (booking.payment) {
                await tx.payment.update({
                    where: { id: booking.payment.id },
                    data: {
                        method: payload.method,
                        receiver: settings.receiver_mode,
                    },
                });
            }

            return tx.paymentSubmission.create({
                data: {
                    booking_id: booking.id,
                    account_id: account.id,
                    method: payload.method,
                    trx_id: trxId,
                    sender_number: sender,
                    amount_claimed: booking.total_amount,
                    screenshot_url: screenshot,
                },
            });
        });

        return { submission, booking_status: BookingStatus.PAYMENT_SUBMITTED };
    } catch (error) {
        await cleanupUpload();
        if (isTrxConflict(error)) throw duplicateTrx();
        throw error;
    }
};

const submissionListInclude = {
    account: { select: { id: true, method: true, account_type: true, number: true, holder_name: true, owner_id: true } },
    booking: {
        select: {
            id: true,
            status: true,
            payment_status: true,
            payment_reference: true,
            total_amount: true,
            seats: true,
            createdAt: true,
            customer: { select: { id: true, name: true, email: true, phone_number: true } },
            event: { select: { id: true, title: true, owner: { select: { id: true, user_id: true, business_name: true, name: true } } } },
            slot: { select: { id: true, start_at: true, end_at: true } },
            payment: { select: { id: true, method: true, receiver: true, status: true } },
        },
    },
} satisfies Prisma.PaymentSubmissionInclude;

/** GET /payment-submissions — "Payments to verify" (OWNER: own events, ADMIN: all). */
const listSubmissions = async (actor: IActor, query: TListSubmissionsQuery) => {
    const { page, limit, skip } = calculatePagination({ page: query.page, limit: query.limit });
    const settings = await getPaymentSettings();
    const and: Prisma.PaymentSubmissionWhereInput[] = [{ status: query.status ?? PaymentSubmissionStatus.SUBMITTED }];
    if (actor.role === Role.OWNER) and.push({ booking: { event: { owner: { user_id: actor.id } } } });
    if (query.method) and.push({ method: query.method });
    const term = query.searchTerm?.trim();
    if (term) {
        and.push({
            OR: [
                { trx_id: { contains: term.toUpperCase() } },
                { sender_number: { contains: term } },
                { booking: { payment_reference: { contains: term, mode: "insensitive" } } },
                { booking: { customer: { name: { contains: term, mode: "insensitive" } } } },
                { booking: { event: { title: { contains: term, mode: "insensitive" } } } },
            ],
        });
    }
    const where: Prisma.PaymentSubmissionWhereInput = { AND: and };
    const pending = (query.status ?? PaymentSubmissionStatus.SUBMITTED) === PaymentSubmissionStatus.SUBMITTED;

    const [rows, total] = await Promise.all([
        prisma.paymentSubmission.findMany({
            where,
            include: submissionListInclude,
            orderBy: { createdAt: pending ? "asc" : "desc" },
            skip,
            take: limit,
        }),
        prisma.paymentSubmission.count({ where }),
    ]);

    const now = Date.now();
    const data = rows.map((row) => {
        const { user_id: ownerUserId, ...owner } = row.booking.event.owner;
        const receiver = row.booking.payment?.receiver ?? null;
        const canVerify =
            row.status === PaymentSubmissionStatus.SUBMITTED &&
            (actor.role === Role.ADMIN || (ownerUserId === actor.id && receiver !== PaymentReceiver.PLATFORM));
        return {
            ...row,
            booking: { ...row.booking, event: { ...row.booking.event, owner } },
            can_verify: canVerify,
            overdue: row.status === PaymentSubmissionStatus.SUBMITTED && now - row.createdAt.getTime() > settings.verify_hours * HOUR,
        };
    });

    return { meta: { page, limit, total }, data, verify_hours: settings.verify_hours };
};

/**
 * PATCH /payment-submissions/:id/verify
 * - CONFIRM: submission CONFIRMED, booking PAYMENT_SUBMITTED → CONFIRMED + PAID (one transaction, guarded updates);
 * - REJECT: submission REJECTED with a reason; booking back to PENDING with a fresh hold so the customer can
 *   submit the correct TrxID, or (cancel_booking) CANCELLED with its seats released.
 * Only the event owner (OWNER receiver mode) or an admin may verify.
 */
const verifySubmission = async (actor: IActor, submissionId: string, payload: TVerifyPayment) => {
    const submission = await prisma.paymentSubmission.findUnique({
        where: { id: submissionId },
        include: {
            booking: { include: { payment: true, slot: true, event: { select: { owner: { select: { user_id: true } } } } } },
        },
    });
    if (!submission) throw new AppError(status.NOT_FOUND, "Payment submission not found");
    const booking = submission.booking;
    const isEventOwner = booking.event.owner.user_id === actor.id;

    if (actor.role === Role.OWNER && !isEventOwner) {
        throw new AppError(status.FORBIDDEN, "You can only verify payments for your own events");
    }
    if (submission.status !== PaymentSubmissionStatus.SUBMITTED) {
        throw new AppError(status.CONFLICT, `This payment was already ${submission.status.toLowerCase()}`);
    }

    const settings = await getPaymentSettings();
    const slotStarted = booking.slot.start_at.getTime() <= Date.now() || booking.slot.status !== SlotStatus.OPEN;
    const to =
        payload.action === "CONFIRM"
            ? BookingStatus.CONFIRMED
            : payload.cancel_booking || slotStarted
              ? BookingStatus.CANCELLED
              : BookingStatus.PENDING;

    const decision = evaluateBookingTransition({
        role: actor.role,
        from: booking.status,
        to,
        paymentStatus: booking.payment_status,
        isBookingCustomer: false,
        isEventOwner,
        via: "payment_verification",
        receiver: booking.payment?.receiver ?? null,
    });
    if (!decision.allowed) throw new AppError(decision.status, decision.reason);

    const now = new Date();
    await prisma.$transaction(async (tx) => {
        const marked = await tx.paymentSubmission.updateMany({
            where: { id: submission.id, status: PaymentSubmissionStatus.SUBMITTED },
            data: {
                status: payload.action === "CONFIRM" ? PaymentSubmissionStatus.CONFIRMED : PaymentSubmissionStatus.REJECTED,
                reject_reason: payload.action === "REJECT" ? (payload.reason ?? null) : null,
                verified_by: actor.id,
                verified_at: now,
            },
        });
        if (marked.count !== 1) throw new AppError(status.CONFLICT, "This payment was already verified by someone else");

        if (to === BookingStatus.CONFIRMED) {
            const moved = await tx.booking.updateMany({
                where: { id: booking.id, status: BookingStatus.PAYMENT_SUBMITTED },
                data: { status: BookingStatus.CONFIRMED, payment_status: PaymentStatus.PAID, expires_at: null },
            });
            if (moved.count !== 1) throw new AppError(status.CONFLICT, "Booking was already updated by another request");
            if (booking.payment) {
                await tx.payment.update({
                    where: { id: booking.payment.id },
                    data: {
                        status: PaymentStatus.PAID,
                        method: submission.method,
                        receiver: booking.payment.receiver ?? settings.receiver_mode,
                    },
                });
            }
        } else if (to === BookingStatus.PENDING) {
            // fresh hold to submit the correct TrxID, never past the slot start
            const expiresAt = new Date(Math.min(now.getTime() + settings.hold_minutes * MINUTE, booking.slot.start_at.getTime()));
            const moved = await tx.booking.updateMany({
                where: { id: booking.id, status: BookingStatus.PAYMENT_SUBMITTED },
                data: { status: BookingStatus.PENDING, expires_at: expiresAt },
            });
            if (moved.count !== 1) throw new AppError(status.CONFLICT, "Booking was already updated by another request");
        } else {
            const ok = await cancelBookingAndReleaseSeats(tx, booking, [BookingStatus.PAYMENT_SUBMITTED]);
            if (!ok) throw new AppError(status.CONFLICT, "Booking was already updated by another request");
            await tx.booking.update({
                where: { id: booking.id },
                data: {
                    cancelled_at: now,
                    cancelled_by_role: actor.role,
                    refund_amount: 0,
                    refund_percent: 0,
                    refund_note: `Payment rejected: ${payload.reason ?? "not received"}`,
                },
            });
        }
    });

    // A5: tell the customer (and the owner on confirmation); never fails the verification
    if (to === BookingStatus.CONFIRMED) await notify.bookingConfirmed(booking.id, "manual");
    else await notify.paymentRejected(booking.id, payload.reason, to === BookingStatus.CANCELLED);
    if (to === BookingStatus.CONFIRMED) await recordBookingLedger(booking.id); // C4: SALE entry (never throws)

    const updated = await prisma.booking.findUniqueOrThrow({
        where: { id: booking.id },
        select: { id: true, status: true, payment_status: true, expires_at: true },
    });
    return { submission_id: submission.id, action: payload.action, booking: updated };
};

export const paymentSubmissionService = {
    getPaymentInstructions,
    submitPayment,
    listSubmissions,
    verifySubmission,
};
