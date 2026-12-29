import { Router } from "express";
import status from "http-status";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateQuery } from "../../middleware/validateRequest.js";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { auditService } from "./audit.service.js";
import { listAuditQuerySchema, TListAuditQuery } from "./audit.validation.js";

/** Mounted under /audit-logs — C6 viewer (admin only). */
const router: Router = Router();

router.get(
    "/",
    checkAuth(Role.ADMIN),
    validateQuery(listAuditQuerySchema),
    catchAsync(async (_req, res) => {
        const result = await auditService.listAuditLogs(res.locals.query as TListAuditQuery);
        sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Audit log retrieved", data: result });
    }),
);

export const auditRoutes: Router = router;
