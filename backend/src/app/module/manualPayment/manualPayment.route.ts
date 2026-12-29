import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateQuery, validateRequest } from "../../middleware/validateRequest.js";
import { paymentSubmissionRateLimiter } from "../../middleware/rateLimiter.js";
import { singleImageUpload } from "../../config/imageUpload.config.js";
import { manualPaymentController as c } from "./manualPayment.controller.js";
import {
    createPaymentAccountSchema,
    listPaymentAccountsQuerySchema,
    listRefundsQuerySchema,
    listSubmissionsQuerySchema,
    markRefundedSchema,
    reviewPaymentAccountSchema,
    submitPaymentSchema,
    updatePaymentAccountSchema,
    updatePaymentSettingsSchema,
    verifyPaymentSchema,
} from "./manualPayment.validation.js";

/** Mounted under /payment-settings */
export const paymentSettingsRoutes: Router = Router();
paymentSettingsRoutes.get("/", checkAuth(Role.ADMIN), c.getSettings);
paymentSettingsRoutes.patch("/", checkAuth(Role.ADMIN), validateRequest(updatePaymentSettingsSchema), c.updateSettings);
// Public: which methods an event accepts (booking page)
paymentSettingsRoutes.get("/event/:eventId", c.eventPaymentOptions);

/** Mounted under /payment-accounts. OWNER: own accounts · ADMIN: platform accounts + reviews of owner accounts */
export const paymentAccountRoutes: Router = Router();
paymentAccountRoutes.get("/", checkAuth(Role.OWNER, Role.ADMIN), validateQuery(listPaymentAccountsQuerySchema), c.listAccounts);
paymentAccountRoutes.post(
    "/",
    checkAuth(Role.OWNER, Role.ADMIN),
    singleImageUpload("qr_image"),
    validateRequest(createPaymentAccountSchema),
    c.createAccount,
);
paymentAccountRoutes.patch(
    "/:id",
    checkAuth(Role.OWNER, Role.ADMIN),
    singleImageUpload("qr_image"),
    validateRequest(updatePaymentAccountSchema),
    c.updateAccount,
);
paymentAccountRoutes.delete("/:id", checkAuth(Role.OWNER, Role.ADMIN), c.deleteAccount);
paymentAccountRoutes.patch("/:id/review", checkAuth(Role.ADMIN), validateRequest(reviewPaymentAccountSchema), c.reviewAccount);

/** Mounted under /booking (before the booking routes) */
export const bookingPaymentRoutes: Router = Router();
bookingPaymentRoutes.get("/:id/payment-options", checkAuth(Role.CUSTOMER), c.paymentInstructions);
bookingPaymentRoutes.post(
    "/:id/payment-submission",
    checkAuth(Role.CUSTOMER),
    paymentSubmissionRateLimiter,
    singleImageUpload("screenshot"),
    validateRequest(submitPaymentSchema),
    c.submitPayment,
);
bookingPaymentRoutes.get("/:id/refund-preview", checkAuth(Role.CUSTOMER, Role.OWNER, Role.ADMIN), c.refundPreview);

/** Mounted under /payment-submissions — "Payments to verify" */
export const paymentSubmissionRoutes: Router = Router();
paymentSubmissionRoutes.get("/", checkAuth(Role.OWNER, Role.ADMIN), validateQuery(listSubmissionsQuerySchema), c.listSubmissions);
paymentSubmissionRoutes.patch("/:id/verify", checkAuth(Role.OWNER, Role.ADMIN), validateRequest(verifyPaymentSchema), c.verifySubmission);

/** Mounted under /refunds */
export const refundRoutes: Router = Router();
refundRoutes.get("/", checkAuth(Role.OWNER, Role.ADMIN), validateQuery(listRefundsQuerySchema), c.listRefunds);
refundRoutes.patch("/:bookingId", checkAuth(Role.OWNER, Role.ADMIN), validateRequest(markRefundedSchema), c.markRefunded);
