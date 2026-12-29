/**
 * C4 payouts.
 * - PLATFORM receiver: the owner requests a payout of their balance → an admin sends it and marks it PAID with
 *   the TrxID (a PAYOUT ledger entry lowers the balance). Admins can also record a payout directly.
 * - OWNER receiver: the owner pays the commission they owe to the platform's QR and submits the TrxID →
 *   an admin confirms it (a COMMISSION_PAYMENT ledger entry raises the balance back towards 0).
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { LedgerEntryType, PayoutKind, PayoutStatus, Role } from "../../../generated/prisma/enums.js";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { roundMoney } from "../../utils/money.js";
import { commissionPaymentDelta, payoutDelta } from "./ledger.math.js";
import { getOwnerSummary, ownerByUserId } from "./ledger.service.js";
import { TAdminCreatePayout, TCommissionPayment, TListPayoutsQuery, TMarkPayoutPaid, TRequestPayout } from "./ledger.validation.js";

export interface IPayoutActor {
    id: string;
    role: Role;
}

const payoutInclude = {
    owner: { select: { id: true, name: true, business_name: true, email: true, phone_number: true } },
    ledger_entry: { select: { id: true, balance_delta: true, createdAt: true } },
} satisfies Prisma.PayoutInclude;

const ledgerEntryFor = (
    payout: { id: string; owner_id: string; kind: PayoutKind; amount: number; reference: string | null },
    adminId: string,
): Prisma.LedgerEntryUncheckedCreateInput => {
    const isPayout = payout.kind === PayoutKind.PAYOUT;
    return {
        owner_id: payout.owner_id,
        type: isPayout ? LedgerEntryType.PAYOUT : LedgerEntryType.COMMISSION_PAYMENT,
        payout_id: payout.id,
        gross: 0,
        commission: 0,
        net: 0,
        balance_delta: isPayout ? payoutDelta(payout.amount) : commissionPaymentDelta(payout.amount),
        description: `${isPayout ? "Payout to owner" : "Commission paid to platform"}${payout.reference ? ` · ${payout.reference}` : ""}`,
        created_by: adminId,
    };
};

/** OWNER: ask for (part of) the balance the platform holds. */
const requestPayout = async (userId: string, payload: TRequestPayout) => {
    const owner = await ownerByUserId(userId);
    const summary = await getOwnerSummary(owner.id);
    const amount = roundMoney(payload.amount);
    if (amount > summary.available_for_payout) {
        throw new AppError(
            status.BAD_REQUEST,
            `You can request at most ${summary.available_for_payout} ${summary.currency} (balance minus requests already waiting)`,
        );
    }
    return prisma.payout.create({
        data: {
            owner_id: owner.id,
            kind: PayoutKind.PAYOUT,
            amount,
            method: payload.method,
            account_details: payload.account_details,
            note: payload.note ?? null,
            requested_by: userId,
        },
        include: payoutInclude,
    });
};

/** OWNER: report a commission payment sent to the platform's QR (admin confirms it). */
const submitCommissionPayment = async (userId: string, payload: TCommissionPayment) => {
    const owner = await ownerByUserId(userId);
    const summary = await getOwnerSummary(owner.id);
    const amount = roundMoney(payload.amount);
    if (summary.commission_due <= 0) throw new AppError(status.BAD_REQUEST, "You owe no commission right now");
    if (amount > summary.commission_due) {
        throw new AppError(status.BAD_REQUEST, `You owe ${summary.commission_due} ${summary.currency}; enter at most that amount`);
    }
    return prisma.payout.create({
        data: {
            owner_id: owner.id,
            kind: PayoutKind.COMMISSION,
            amount,
            method: payload.method,
            reference: payload.reference,
            note: payload.note ?? null,
            requested_by: userId,
        },
        include: payoutInclude,
    });
};

/** OWNER: withdraw a request that is still waiting. */
const cancelPayout = async (userId: string, payoutId: string) => {
    const owner = await ownerByUserId(userId);
    const result = await prisma.payout.updateMany({
        where: { id: payoutId, owner_id: owner.id, status: PayoutStatus.REQUESTED },
        data: { status: PayoutStatus.CANCELLED, processed_at: new Date(), processed_by: userId },
    });
    if (result.count !== 1) throw new AppError(status.NOT_FOUND, "No waiting request found");
    return prisma.payout.findUniqueOrThrow({ where: { id: payoutId }, include: payoutInclude });
};

/** ADMIN: a requested payout was sent / a commission payment was received → PAID + ledger entry. */
const markPaid = async (adminId: string, payoutId: string, payload: TMarkPayoutPaid) => {
    const payout = await prisma.payout.findUnique({ where: { id: payoutId } });
    if (!payout) throw new AppError(status.NOT_FOUND, "Payout not found");
    if (payout.status !== PayoutStatus.REQUESTED) throw new AppError(status.CONFLICT, `This payout is already ${payout.status.toLowerCase()}`);

    const reference = payload.reference ?? payout.reference;
    if (!reference) throw new AppError(status.BAD_REQUEST, "Enter the TrxID / reference of the transfer");

    await prisma.$transaction(async (tx) => {
        const result = await tx.payout.updateMany({
            where: { id: payout.id, status: PayoutStatus.REQUESTED },
            data: {
                status: PayoutStatus.PAID,
                reference,
                note: payload.note ?? payout.note,
                processed_by: adminId,
                processed_at: new Date(),
            },
        });
        if (result.count !== 1) throw new AppError(status.CONFLICT, "This payout was processed meanwhile");
        await tx.ledgerEntry.create({ data: ledgerEntryFor({ ...payout, reference }, adminId) });
    });
    return prisma.payout.findUniqueOrThrow({ where: { id: payout.id }, include: payoutInclude });
};

/** ADMIN: record a transfer that did not start as a request (e.g. the monthly payout run). */
const createPaid = async (adminId: string, payload: TAdminCreatePayout) => {
    const owner = await prisma.owner.findUnique({ where: { id: payload.owner_id }, select: { id: true } });
    if (!owner) throw new AppError(status.NOT_FOUND, "Owner not found");
    const amount = roundMoney(payload.amount);

    const id = await prisma.$transaction(async (tx) => {
        const payout = await tx.payout.create({
            data: {
                owner_id: owner.id,
                kind: payload.kind,
                amount,
                method: payload.method,
                reference: payload.reference,
                account_details: payload.account_details ?? null,
                note: payload.note ?? null,
                status: PayoutStatus.PAID,
                requested_by: adminId,
                processed_by: adminId,
                processed_at: new Date(),
            },
        });
        await tx.ledgerEntry.create({ data: ledgerEntryFor(payout, adminId) });
        return payout.id;
    });
    return prisma.payout.findUniqueOrThrow({ where: { id }, include: payoutInclude });
};

const rejectPayout = async (adminId: string, payoutId: string, reason: string) => {
    const result = await prisma.payout.updateMany({
        where: { id: payoutId, status: PayoutStatus.REQUESTED },
        data: { status: PayoutStatus.REJECTED, reject_reason: reason, processed_by: adminId, processed_at: new Date() },
    });
    if (result.count !== 1) throw new AppError(status.NOT_FOUND, "No waiting request found");
    return prisma.payout.findUniqueOrThrow({ where: { id: payoutId }, include: payoutInclude });
};

/** OWNER: own payouts · ADMIN: all (filterable). */
const listPayouts = async (actor: IPayoutActor, query: TListPayoutsQuery) => {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const ownerId = actor.role === Role.ADMIN ? query.owner_id : (await ownerByUserId(actor.id)).id;
    const where: Prisma.PayoutWhereInput = {
        ...(ownerId ? { owner_id: ownerId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.kind ? { kind: query.kind } : {}),
    };
    const [data, total] = await Promise.all([
        prisma.payout.findMany({
            where,
            include: payoutInclude,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (page - 1) * limit,
            take: limit,
        }),
        prisma.payout.count({ where }),
    ]);
    return { meta: { page, limit, total }, data };
};

export const payoutService = { requestPayout, submitCommissionPayment, cancelPayout, markPaid, createPaid, rejectPayout, listPayouts };
