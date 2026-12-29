/**
 * C4: owner ledger. Entries are derived from the booking / payment state and written idempotently
 * (unique booking_id + type), so `syncBookingLedger` can be called after every confirmation / refund and
 * again from the backfill without double counting.
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import {
    LedgerEntryType,
    PaymentReceiver,
    PaymentStatus,
    PayoutKind,
    PayoutStatus,
    RefundStatus,
} from "../../../generated/prisma/enums.js";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { roundMoney } from "../../utils/money.js";
import { getPaymentSettings } from "../manualPayment/paymentSettings.service.js";
import { effectiveCommissionPercent, getSiteSettings } from "../siteSettings/siteSettings.service.js";
import { availableForPayout, commissionDue, refundAmounts, saleAmounts, sumBalance } from "./ledger.math.js";
import { TListEntriesQuery } from "./ledger.validation.js";

const isUniqueViolation = (error: unknown) =>
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

const findBookingEntry = (bookingId: string, type: LedgerEntryType) =>
    prisma.ledgerEntry.findFirst({ where: { booking_id: bookingId, type } });

const createOnce = async (data: Prisma.LedgerEntryUncheckedCreateInput) => {
    try {
        return await prisma.ledgerEntry.create({ data });
    } catch (error) {
        if (isUniqueViolation(error)) return null; // written concurrently / already there
        throw error;
    }
};

/** Refund that was actually sent back to the customer (0 = none yet). */
export const settledRefund = (booking: {
    refund_amount: number | null;
    refund_status: RefundStatus | null;
    payment: { amount: number; status: PaymentStatus };
}): number => {
    const refunded = booking.payment.status === PaymentStatus.REFUNDED || booking.refund_status === RefundStatus.REFUNDED;
    if (!refunded) return 0;
    if (booking.refund_amount !== null && booking.refund_amount !== undefined) return roundMoney(booking.refund_amount);
    return booking.payment.status === PaymentStatus.REFUNDED ? roundMoney(booking.payment.amount) : 0;
};

/** Writes the SALE (and, once refunded, the REFUND) entry of a booking. Returns the entries created. */
export const syncBookingLedger = async (bookingId: string) => {
    const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
            id: true,
            payment_reference: true,
            refund_amount: true,
            refund_status: true,
            event: { select: { owner_id: true, title: true } },
            payment: { select: { amount: true, status: true, receiver: true } },
        },
    });
    const created: string[] = [];
    if (!booking?.payment) return created;
    const payment = booking.payment;
    if (payment.status !== PaymentStatus.PAID && payment.status !== PaymentStatus.REFUNDED) return created;
    if (roundMoney(payment.amount) <= 0) return created; // free booking

    const receiver = payment.receiver ?? PaymentReceiver.PLATFORM;
    const label = `${booking.event.title}${booking.payment_reference ? ` · ${booking.payment_reference}` : ""}`;

    let sale = await findBookingEntry(booking.id, LedgerEntryType.SALE);
    if (!sale) {
        const rate = effectiveCommissionPercent(await getSiteSettings());
        const amounts = saleAmounts(payment.amount, rate, receiver);
        const entry = await createOnce({
            owner_id: booking.event.owner_id,
            type: LedgerEntryType.SALE,
            receiver,
            booking_id: booking.id,
            commission_rate: rate,
            description: `Booking ${label}`,
            ...amounts,
        });
        if (entry) created.push(entry.id);
        sale = entry ?? (await findBookingEntry(booking.id, LedgerEntryType.SALE));
        if (!sale) return created;
    }

    const refund = settledRefund({ ...booking, payment });
    if (refund > 0 && !(await findBookingEntry(booking.id, LedgerEntryType.REFUND))) {
        const amounts = refundAmounts(sale, refund, sale.receiver ?? receiver);
        const entry = await createOnce({
            owner_id: booking.event.owner_id,
            type: LedgerEntryType.REFUND,
            receiver: sale.receiver ?? receiver,
            booking_id: booking.id,
            commission_rate: sale.commission_rate,
            description: `Refund ${label}`,
            ...amounts,
        });
        if (entry) created.push(entry.id);
    }
    return created;
};

/** Hook used by the payment / refund services: never lets a ledger problem break a confirmation. */
export const recordBookingLedger = async (bookingId: string) => {
    try {
        await syncBookingLedger(bookingId);
    } catch (error) {
        console.error(`[ledger] could not record booking ${bookingId}:`, (error as Error)?.message ?? error);
    }
};

/** Admin / seed: writes missing entries for every paid or refunded booking. */
export const backfillLedger = async () => {
    const bookings = await prisma.booking.findMany({
        where: { payment: { status: { in: [PaymentStatus.PAID, PaymentStatus.REFUNDED] }, amount: { gt: 0 } } },
        select: { id: true },
        orderBy: { createdAt: "asc" },
    });
    let entries = 0;
    for (const { id } of bookings) entries += (await syncBookingLedger(id)).length;
    return { bookings: bookings.length, entries_created: entries };
};

// ---- reads -------------------------------------------------------------------------------------------

export const ownerByUserId = async (userId: string) => {
    const owner = await prisma.owner.findUnique({
        where: { user_id: userId },
        select: { id: true, name: true, business_name: true, isDeleted: true },
    });
    if (!owner || owner.isDeleted) throw new AppError(status.NOT_FOUND, "Owner profile not found");
    return owner;
};

const pendingPayoutTotals = async (ownerId: string) => {
    const rows = await prisma.payout.groupBy({
        by: ["kind"],
        where: { owner_id: ownerId, status: PayoutStatus.REQUESTED },
        _sum: { amount: true },
    });
    const of = (kind: PayoutKind) => roundMoney(rows.find((r) => r.kind === kind)?._sum.amount ?? 0);
    return { payout: of(PayoutKind.PAYOUT), commission: of(PayoutKind.COMMISSION) };
};

/** Balance + totals of one owner. */
export const getOwnerSummary = async (ownerId: string) => {
    const [groups, pending, site, payment] = await Promise.all([
        prisma.ledgerEntry.groupBy({
            by: ["type"],
            where: { owner_id: ownerId },
            _sum: { gross: true, commission: true, net: true, balance_delta: true },
            _count: { _all: true },
        }),
        pendingPayoutTotals(ownerId),
        getSiteSettings(),
        getPaymentSettings(),
    ]);
    const of = (type: LedgerEntryType) => groups.find((g) => g.type === type);
    const sum = (type: LedgerEntryType, field: "gross" | "commission" | "net" | "balance_delta") =>
        roundMoney(of(type)?._sum[field] ?? 0);

    const balance = sumBalance(groups.map((g) => g._sum.balance_delta ?? 0));
    return {
        currency: site.currency,
        commission_percent: effectiveCommissionPercent(site),
        receiver_mode: payment.receiver_mode,
        /** > 0: the platform owes the owner · < 0: the owner owes the platform */
        balance,
        available_for_payout: availableForPayout(balance, pending.payout),
        commission_due: commissionDue(balance, pending.commission),
        pending,
        totals: {
            sales_count: of(LedgerEntryType.SALE)?._count._all ?? 0,
            gross_sales: sum(LedgerEntryType.SALE, "gross"),
            commission: roundMoney(sum(LedgerEntryType.SALE, "commission") + sum(LedgerEntryType.REFUND, "commission")),
            net_earnings: roundMoney(sum(LedgerEntryType.SALE, "net") + sum(LedgerEntryType.REFUND, "net")),
            refunds: roundMoney(-sum(LedgerEntryType.REFUND, "gross")),
            payouts_received: roundMoney(-sum(LedgerEntryType.PAYOUT, "balance_delta")),
            commission_paid: sum(LedgerEntryType.COMMISSION_PAYMENT, "balance_delta"),
            adjustments: sum(LedgerEntryType.ADJUSTMENT, "balance_delta"),
        },
    };
};

/** Asia/Dhaka month → UTC range. */
export const monthRange = (month: string) => {
    const [y, m] = month.split("-").map(Number) as [number, number];
    const start = new Date(Date.UTC(y, m - 1, 1) - 6 * 60 * 60 * 1000);
    const end = new Date(Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1) - 6 * 60 * 60 * 1000);
    return { gte: start, lt: end };
};

export const listOwnerEntries = async (ownerId: string, query: TListEntriesQuery) => {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.LedgerEntryWhereInput = { owner_id: ownerId, ...(query.month ? { createdAt: monthRange(query.month) } : {}) };
    const [data, total] = await Promise.all([
        prisma.ledgerEntry.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (page - 1) * limit,
            take: limit,
            include: { payout: { select: { id: true, kind: true, method: true, reference: true } } },
        }),
        prisma.ledgerEntry.count({ where }),
    ]);
    return { meta: { page, limit, total }, data };
};

const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    // keep spreadsheet formulas from being executed
    const safe = /^[=+\-@]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Monthly statement (all entries when no month) as CSV. */
export const ownerStatementCsv = async (ownerId: string, month?: string) => {
    const entries = await prisma.ledgerEntry.findMany({
        where: { owner_id: ownerId, ...(month ? { createdAt: monthRange(month) } : {}) },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: { payout: { select: { reference: true } } },
    });
    const header = ["date", "type", "description", "receiver", "gross", "commission", "net", "balance_change", "running_balance", "reference"];
    let running = 0;
    const lines = entries.map((e) => {
        running = roundMoney(running + e.balance_delta);
        return [
            e.createdAt.toISOString(),
            e.type,
            e.description,
            e.receiver,
            e.gross,
            e.commission,
            e.net,
            e.balance_delta,
            running,
            e.payout?.reference ?? "",
        ]
            .map(csvCell)
            .join(",");
    });
    return [header.join(","), ...lines].join("\n") + "\n";
};

/** Admin: every owner's balance (owners without entries are left out). */
export const listOwnerBalances = async () => {
    const [groups, pending] = await Promise.all([
        prisma.ledgerEntry.groupBy({
            by: ["owner_id"],
            _sum: { balance_delta: true, gross: true },
            _count: { _all: true },
        }),
        prisma.payout.groupBy({ by: ["owner_id", "kind"], where: { status: PayoutStatus.REQUESTED }, _sum: { amount: true } }),
    ]);
    const owners = await prisma.owner.findMany({
        where: { id: { in: groups.map((g) => g.owner_id) } },
        select: { id: true, name: true, business_name: true, email: true },
    });
    const ownerById = new Map(owners.map((o) => [o.id, o]));
    const pendingOf = (ownerId: string, kind: PayoutKind) =>
        roundMoney(pending.find((p) => p.owner_id === ownerId && p.kind === kind)?._sum.amount ?? 0);

    return groups
        .map((g) => {
            const balance = roundMoney(g._sum.balance_delta ?? 0);
            return {
                owner: ownerById.get(g.owner_id) ?? { id: g.owner_id, name: "Unknown", business_name: null, email: "" },
                entries: g._count._all,
                balance,
                pending_payout: pendingOf(g.owner_id, PayoutKind.PAYOUT),
                pending_commission: pendingOf(g.owner_id, PayoutKind.COMMISSION),
                available_for_payout: availableForPayout(balance, pendingOf(g.owner_id, PayoutKind.PAYOUT)),
                commission_due: commissionDue(balance, pendingOf(g.owner_id, PayoutKind.COMMISSION)),
            };
        })
        .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
};
