import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateQuery, validateRequest } from "../../middleware/validateRequest.js";
import { riskController as c } from "./risk.controller.js";
import { listFlagsQuerySchema, reviewFlagSchema } from "./risk.validation.js";

/** Mounted under /risk — B7 fraud / abuse flags (admin only). */
const router: Router = Router();

router.get("/flags", checkAuth(Role.ADMIN), validateQuery(listFlagsQuerySchema), c.list);
router.post("/scan", checkAuth(Role.ADMIN), c.scan);
router.get("/flags/:id", checkAuth(Role.ADMIN), c.get);
router.post("/flags/:id/review", checkAuth(Role.ADMIN), validateRequest(reviewFlagSchema), c.review);

export const riskRoutes: Router = router;
