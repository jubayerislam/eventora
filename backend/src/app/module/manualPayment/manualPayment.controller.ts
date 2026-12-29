import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { getAdminPaymentSettings, getEventPaymentOptions, updatePaymentSettings } from "./paymentSettings.service.js";
import { IActor, paymentAccountService } from "./paymentAccount.service.js";
import { paymentSubmissionService } from "./paymentSubmission.service.js";
import { refundService } from "./refund.service.js";
import { bookingService } from "../booking/booking.service.js";
import { AuditAction, auditBefore, recordAudit } from "../audit/audit.service.js";
import {
    TListPaymentAccountsQuery,
    TListRefundsQuery,
    TListSubmissionsQuery,
} from "./manualPayment.validation.js";

const actorOf = (req: Request): IActor => ({ id: req.user!.id, role: req.user!.role });
const param = (req: Request, name: string) => req.params[name] as string;

const ok = <T>(res: Response, message: string, data: T, httpStatusCode: number = status.OK) =>
    sendResponse(res, { httpStatusCode, success: true, message, data });

// ---- settings --------------------------------------------------------------------------------------
const getSettings = catchAsync(async (_req, res) => ok(res, "Payment settings retrieved", await getAdminPaymentSettings()));

const updateSettings = catchAsync(async (req, res) => {
    const before = await getAdminPaymentSettings();
    const result = await updatePaymentSettings(req.user!.id, req.body);
    await recordAudit(req, { action: AuditAction.PAYMENT_SETTINGS_UPDATED, entity: "payment_settings", entity_id: "default", before, after: result });
    ok(res, "Payment settings updated", result);
});

const eventPaymentOptions = catchAsync(async (req, res) =>
    ok(res, "Payment options retrieved", await getEventPaymentOptions(param(req, "eventId"))),
);

// ---- accounts --------------------------------------------------------------------------------------
const listAccounts = catchAsync(async (req, res) =>
    ok(res, "Payment accounts retrieved", await paymentAccountService.listAccounts(actorOf(req), res.locals.query as TListPaymentAccountsQuery)),
);

const createAccount = catchAsync(async (req, res) =>
    ok(res, "Payment account saved", await paymentAccountService.createAccount(actorOf(req), req.body, req.file), status.CREATED),
);

const updateAccount = catchAsync(async (req, res) =>
    ok(res, "Payment account updated", await paymentAccountService.updateAccount(actorOf(req), param(req, "id"), req.body, req.file)),
);

const deleteAccount = catchAsync(async (req, res) =>
    ok(res, "Payment account removed", await paymentAccountService.deleteAccount(actorOf(req), param(req, "id"))),
);

const reviewAccount = catchAsync(async (req, res) => {
    const before = await auditBefore.paymentAccount(param(req, "id"));
    const result = await paymentAccountService.reviewAccount(actorOf(req), param(req, "id"), req.body);
    await recordAudit(req, { action: AuditAction.PAYMENT_ACCOUNT_REVIEWED, entity: "payment_account", entity_id: param(req, "id"), before, after: req.body });
    ok(res, "Payment account reviewed", result);
});

// ---- checkout (customer) ---------------------------------------------------------------------------
const paymentInstructions = catchAsync(async (req, res) =>
    ok(res, "Payment instructions retrieved", await paymentSubmissionService.getPaymentInstructions(param(req, "id"), req.user!.id)),
);

const submitPayment = catchAsync(async (req, res) =>
    ok(
        res,
        "Payment submitted. The organiser will verify it shortly.",
        await paymentSubmissionService.submitPayment(param(req, "id"), req.user!.id, req.body, req.file),
        status.CREATED,
    ),
);

const refundPreview = catchAsync(async (req, res) =>
    ok(res, "Refund preview", await bookingService.getRefundPreview(param(req, "id"), req.user!.id, req.user!.role)),
);

// ---- verification (owner / admin) ------------------------------------------------------------------
const listSubmissions = catchAsync(async (req, res) =>
    ok(res, "Payments retrieved", await paymentSubmissionService.listSubmissions(actorOf(req), res.locals.query as TListSubmissionsQuery)),
);

const verifySubmission = catchAsync(async (req, res) => {
    const result = await paymentSubmissionService.verifySubmission(actorOf(req), param(req, "id"), req.body);
    await recordAudit(req, {
        action: result.action === "CONFIRM" ? AuditAction.PAYMENT_VERIFIED : AuditAction.PAYMENT_REJECTED,
        entity: "payment_submission",
        entity_id: result.submission_id,
        before: { submission_status: "SUBMITTED", booking_status: "PAYMENT_SUBMITTED" },
        after: { ...result.booking, reason: req.body?.reason ?? null, cancel_booking: req.body?.cancel_booking ?? false },
    });
    ok(res, result.action === "CONFIRM" ? "Payment confirmed, booking is confirmed" : "Payment rejected", result);
});

// ---- refunds (owner / admin) -----------------------------------------------------------------------
const listRefunds = catchAsync(async (req, res) =>
    ok(res, "Refunds retrieved", await refundService.listRefunds(actorOf(req), res.locals.query as TListRefundsQuery)),
);

const markRefunded = catchAsync(async (req, res) => {
    const result = await refundService.markRefunded(actorOf(req), param(req, "bookingId"), req.body);
    await recordAudit(req, {
        action: AuditAction.REFUND_MARKED,
        entity: "booking",
        entity_id: result.id,
        before: { refund_status: "PENDING" },
        after: { refund_status: result.refund_status, refund_amount: result.refund_amount, refund_trx_id: result.refund_trx_id },
    });
    ok(res, "Refund marked as sent", result);
});

export const manualPaymentController = {
    getSettings,
    updateSettings,
    eventPaymentOptions,
    listAccounts,
    createAccount,
    updateAccount,
    deleteAccount,
    reviewAccount,
    paymentInstructions,
    submitPayment,
    refundPreview,
    listSubmissions,
    verifySubmission,
    listRefunds,
    markRefunded,
};
