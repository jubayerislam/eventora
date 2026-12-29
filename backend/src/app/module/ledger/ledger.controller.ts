import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
    backfillLedger,
    getOwnerSummary,
    listOwnerBalances,
    listOwnerEntries,
    ownerByUserId,
    ownerStatementCsv,
} from "./ledger.service.js";
import { payoutService } from "./payout.service.js";
import { TListEntriesQuery, TListPayoutsQuery } from "./ledger.validation.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";

const ok = <T>(res: Response, message: string, data: T, code: number = status.OK) => {
    res.setHeader("Cache-Control", "private, no-store");
    sendResponse(res, { httpStatusCode: code, success: true, message, data });
};
const param = (req: Request, name: string) => req.params[name] as string;

const sendCsv = (res: Response, filename: string, csv: string) => {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.status(status.OK).send(csv);
};

// ---- owner ----
const mySummary = catchAsync(async (req, res) => {
    const owner = await ownerByUserId(req.user!.id);
    ok(res, "Earnings retrieved", { owner, ...(await getOwnerSummary(owner.id)) });
});

const myEntries = catchAsync(async (req, res) => {
    const owner = await ownerByUserId(req.user!.id);
    ok(res, "Ledger retrieved", await listOwnerEntries(owner.id, res.locals.query as TListEntriesQuery));
});

const myStatement = catchAsync(async (req, res) => {
    const owner = await ownerByUserId(req.user!.id);
    const month = (res.locals.query as { month?: string }).month;
    sendCsv(res, `statement-${month ?? "all"}.csv`, await ownerStatementCsv(owner.id, month));
});

// ---- admin ----
const ownerBalances = catchAsync(async (_req, res) => ok(res, "Owner balances retrieved", await listOwnerBalances()));

const assertOwner = async (ownerId: string) => {
    const owner = await prisma.owner.findUnique({ where: { id: ownerId }, select: { id: true, name: true, business_name: true, isDeleted: true } });
    if (!owner) throw new AppError(status.NOT_FOUND, "Owner not found");
    return owner;
};

const ownerSummary = catchAsync(async (req, res) => {
    const owner = await assertOwner(param(req, "ownerId"));
    ok(res, "Earnings retrieved", { owner, ...(await getOwnerSummary(owner.id)) });
});

const ownerEntries = catchAsync(async (req, res) => {
    const owner = await assertOwner(param(req, "ownerId"));
    ok(res, "Ledger retrieved", await listOwnerEntries(owner.id, res.locals.query as TListEntriesQuery));
});

const ownerStatement = catchAsync(async (req, res) => {
    const owner = await assertOwner(param(req, "ownerId"));
    const month = (res.locals.query as { month?: string }).month;
    sendCsv(res, `statement-${owner.id}-${month ?? "all"}.csv`, await ownerStatementCsv(owner.id, month));
});

const backfill = catchAsync(async (_req, res) => ok(res, "Ledger synchronised", await backfillLedger()));

// ---- payouts ----
const actor = (req: Request) => ({ id: req.user!.id, role: req.user!.role });

const listPayouts = catchAsync(async (req, res) =>
    ok(res, "Payouts retrieved", await payoutService.listPayouts(actor(req), res.locals.query as TListPayoutsQuery)),
);
const requestPayout = catchAsync(async (req, res) =>
    ok(res, "Payout requested", await payoutService.requestPayout(req.user!.id, req.body), status.CREATED),
);
const submitCommission = catchAsync(async (req, res) =>
    ok(res, "Commission payment submitted", await payoutService.submitCommissionPayment(req.user!.id, req.body), status.CREATED),
);
const cancelPayout = catchAsync(async (req, res) =>
    ok(res, "Request cancelled", await payoutService.cancelPayout(req.user!.id, param(req, "id"))),
);
const createPaid = catchAsync(async (req, res) =>
    ok(res, "Payout recorded", await payoutService.createPaid(req.user!.id, req.body), status.CREATED),
);
const markPaid = catchAsync(async (req, res) =>
    ok(res, "Marked as paid", await payoutService.markPaid(req.user!.id, param(req, "id"), req.body)),
);
const reject = catchAsync(async (req, res) =>
    ok(res, "Request rejected", await payoutService.rejectPayout(req.user!.id, param(req, "id"), req.body.reason)),
);

export const ledgerController = {
    mySummary,
    myEntries,
    myStatement,
    ownerBalances,
    ownerSummary,
    ownerEntries,
    ownerStatement,
    backfill,
    listPayouts,
    requestPayout,
    submitCommission,
    cancelPayout,
    createPaid,
    markPaid,
    reject,
};
