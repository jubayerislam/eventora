import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateQuery, validateRequest } from "../../middleware/validateRequest.js";
import { ledgerController as c } from "./ledger.controller.js";
import {
    adminCreatePayoutSchema,
    commissionPaymentSchema,
    listEntriesQuerySchema,
    listPayoutsQuerySchema,
    markPayoutPaidSchema,
    rejectPayoutSchema,
    requestPayoutSchema,
    statementQuerySchema,
} from "./ledger.validation.js";

/** Mounted under /earnings — OWNER: own balance & ledger · ADMIN: every owner. */
export const earningsRoutes: Router = Router();
earningsRoutes.get("/me", checkAuth(Role.OWNER), c.mySummary);
earningsRoutes.get("/me/entries", checkAuth(Role.OWNER), validateQuery(listEntriesQuerySchema), c.myEntries);
earningsRoutes.get("/me/statement", checkAuth(Role.OWNER), validateQuery(statementQuerySchema), c.myStatement);
earningsRoutes.get("/owners", checkAuth(Role.ADMIN), c.ownerBalances);
earningsRoutes.post("/sync", checkAuth(Role.ADMIN), c.backfill);
earningsRoutes.get("/owners/:ownerId", checkAuth(Role.ADMIN), c.ownerSummary);
earningsRoutes.get("/owners/:ownerId/entries", checkAuth(Role.ADMIN), validateQuery(listEntriesQuerySchema), c.ownerEntries);
earningsRoutes.get("/owners/:ownerId/statement", checkAuth(Role.ADMIN), validateQuery(statementQuerySchema), c.ownerStatement);

/** Mounted under /payouts */
export const payoutRoutes: Router = Router();
payoutRoutes.get("/", checkAuth(Role.OWNER, Role.ADMIN), validateQuery(listPayoutsQuerySchema), c.listPayouts);
payoutRoutes.post("/request", checkAuth(Role.OWNER), validateRequest(requestPayoutSchema), c.requestPayout);
payoutRoutes.post("/commission", checkAuth(Role.OWNER), validateRequest(commissionPaymentSchema), c.submitCommission);
payoutRoutes.patch("/:id/cancel", checkAuth(Role.OWNER), c.cancelPayout);
payoutRoutes.post("/", checkAuth(Role.ADMIN), validateRequest(adminCreatePayoutSchema), c.createPaid);
payoutRoutes.patch("/:id/paid", checkAuth(Role.ADMIN), validateRequest(markPayoutPaidSchema), c.markPaid);
payoutRoutes.patch("/:id/reject", checkAuth(Role.ADMIN), validateRequest(rejectPayoutSchema), c.reject);
