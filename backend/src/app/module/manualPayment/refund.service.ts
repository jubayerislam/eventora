import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { PaymentReceiver, PaymentStatus, RefundStatus, Role } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { recordBookingLedger } from "../ledger/ledger.service.js";
import AppError from "../../errorHelpers/AppError.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { IActor } from "./paymentAccount.service.js";
import { notify } from "../notification/notification.events.js";
import { TListRefundsQuery, TMarkRefunded } from "./manualPayment.validation.js";

/**
 * Who sends a manual refund: whoever received the money. Owner-received QR payments → the event owner
 * (or an admin); platform-received / Stripe / legacy payments → admins only.
 */
const canSettleRefund = (actor: IActor, ownerUserId: string, receiver: PaymentReceiver | null | undefined) =>
    actor.role === Role.ADMIN || (actor.role === Role.OWNER && ownerUserId === actor.id && receiver === PaymentReceiver.OWNER);

const refundSelect = {
    id: true,
    status: true,
    payment_status: true,
    payment_reference: true,
    total_amount: true,
    seats: true,
    cancelled_at: true,
    cancelled_by_role: true,
    refund_amount: true,
    refund_percent: true,
    refund_status: true,
    refund_to_number: true,
    refund_trx_id: true,
    refund_note: true,
    refunded_at: true,
    customer: { select: { id: true, name: true, email: true, phone_number: true } },
    event: { select: { id: true, title: true, owner: { select: { id: true, user_id: true, name: true, business_name: true } } } },
    slot: { select: { id: true, start_at: true, end_at: true } },
    payment: { select: { id: true, method: true, receiver: true, amount: true, status: true } },
    payment_submissions: {
        where: { status: "CONFIRMED" },
        select: { trx_id: true, sender_number: true, method: true },
        take: 1,
    },
} satisfies Prisma.BookingSelect;

/** GET /refunds — "Refund due" / refunded list (OWNER: own events, ADMIN: all). */
const listRefunds = async (actor: IActor, query: TListRefundsQuery) => {
    const { page, limit, skip } = calculatePagination({ page: query.page, limit: query.limit });
    const and: Prisma.BookingWhereInput[] = [
        query.refund_status ? { refund_status: query.refund_status } : { refund_status: { not: null } },
    ];
    if (actor.role === Role.OWNER) and.push({ event: { owner: { user_id: actor.id } } });
    const term = query.searchTerm?.trim();
    if (term) {
        and.push({
            OR: [
                { payment_reference: { contains: term, mode: "insensitive" } },
                { refund_trx_id: { contains: term, mode: "insensitive" } },
                { customer: { name: { contains: term, mode: "insensitive" } } },
                { event: { title: { contains: term, mode: "insensitive" } } },
            ],
        });
    }
    const where: Prisma.BookingWhereInput = { AND: and };
    const [rows, total, pendingTotal] = await Promise.all([
        prisma.booking.findMany({
            where,
            select: refundSelect,
            orderBy: [{ cancelled_at: "desc" }, { updatedAt: "desc" }],
            skip,
            take: limit,
        }),
        prisma.booking.count({ where }),
        prisma.booking.aggregate({
            where: {
                refund_status: RefundStatus.PENDING,
                ...(actor.role === Role.OWNER ? { event: { owner: { user_id: actor.id } } } : {}),
            },
            _sum: { refund_amount: true },
            _count: { _all: true },
        }),
    ]);

    const data = rows.map((row) => {
        const { user_id: ownerUserId, ...owner } = row.event.owner;
        return {
            ...row,
            event: { ...row.event, owner },
            can_mark_refunded: row.refund_status === RefundStatus.PENDING && canSettleRefund(actor, ownerUserId, row.payment?.receiver),
        };
    });

    return {
        meta: { page, limit, total },
        data,
        summary: { pending_count: pendingTotal._count._all, pending_amount: pendingTotal._sum.refund_amount ?? 0 },
    };
};

/** PATCH /refunds/:bookingId — the receiver sent the money back and records the refund TrxID. */
const markRefunded = async (actor: IActor, bookingId: string, payload: TMarkRefunded) => {
    const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
            id: true,
            refund_status: true,
            refund_amount: true,
            event: { select: { owner: { select: { user_id: true } } } },
            payment: { select: { id: true, receiver: true, status: true } },
        },
    });
    if (!booking) throw new AppError(status.NOT_FOUND, "Booking not found");
    if (actor.role === Role.OWNER && booking.event.owner.user_id !== actor.id) {
        throw new AppError(status.FORBIDDEN, "You can only settle refunds for your own events");
    }
    if (booking.refund_status !== RefundStatus.PENDING) {
        throw new AppError(status.CONFLICT, booking.refund_status ? "This refund was already marked as sent" : "No refund is due for this booking");
    }
    if (!canSettleRefund(actor, booking.event.owner.user_id, booking.payment?.receiver)) {
        throw new AppError(status.FORBIDDEN, "This payment was received by the platform, so the admin sends the refund");
    }

    const refundTrx = payload.refund_trx_id.replace(/\s+/g, "").toUpperCase();
    await prisma.$transaction(async (tx) => {
        const updated = await tx.booking.updateMany({
            where: { id: booking.id, refund_status: RefundStatus.PENDING },
            data: {
                refund_status: RefundStatus.REFUNDED,
                refund_trx_id: refundTrx,
                ...(payload.refund_note ? { refund_note: payload.refund_note } : {}),
                refunded_at: new Date(),
                refunded_by: actor.id,
                payment_status: PaymentStatus.REFUNDED,
            },
        });
        if (updated.count !== 1) throw new AppError(status.CONFLICT, "This refund was already marked as sent");
        if (booking.payment && booking.payment.status === PaymentStatus.PAID) {
            await tx.payment.update({ where: { id: booking.payment.id }, data: { status: PaymentStatus.REFUNDED } });
        }
    });

    await notify.refundDone(booking.id); // A5
    await recordBookingLedger(booking.id); // C4: REFUND entry (never throws)

    return prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, select: refundSelect }).then((row) => {
        const { user_id: _ownerUserId, ...owner } = row.event.owner;
        return { ...row, event: { ...row.event, owner } };
    });
};

export const refundService = { listRefunds, markRefunded };
