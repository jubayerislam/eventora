import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateQuery, validateRequest } from "../../middleware/validateRequest.js";
import { insightsController as c } from "./insights.controller.js";
import { askSchema, decisionSchema, forecastQuerySchema, pricingSettingsSchema, scopeQuerySchema, summaryQuerySchema } from "./insights.validation.js";

/** Mounted under /insights — B4 price suggestions, B5 demand forecast, B8 owner insights. Owners: own data; admins: ?owner_id= or the platform. */
const router: Router = Router();
const ownerOrAdmin = checkAuth(Role.OWNER, Role.ADMIN);

router.get("/summary", ownerOrAdmin, validateQuery(summaryQuerySchema), c.summary);
router.get("/forecast", ownerOrAdmin, validateQuery(forecastQuerySchema), c.forecast);
router.post("/ask", ownerOrAdmin, validateRequest(askSchema), c.ask);

router.get("/pricing", ownerOrAdmin, validateQuery(scopeQuerySchema), c.pricing);
router.post("/pricing/refresh", ownerOrAdmin, validateQuery(scopeQuerySchema), c.refreshPricing);
router.patch("/pricing/settings/:eventId", ownerOrAdmin, validateRequest(pricingSettingsSchema), c.updateSettings);
router.post("/pricing/:id/accept", ownerOrAdmin, validateRequest(decisionSchema), c.accept);
router.post("/pricing/:id/ignore", ownerOrAdmin, validateRequest(decisionSchema), c.ignore);

export const insightsRoutes: Router = router;
