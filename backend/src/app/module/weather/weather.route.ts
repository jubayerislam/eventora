import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateQuery, validateRequest } from "../../middleware/validateRequest.js";
import { weatherController as c } from "./weather.controller.js";
import { decisionSchema, listAlertsQuerySchema, listLogsQuerySchema, setSignalSchema, updateWeatherSettingsSchema } from "./weather.validation.js";

/** Mounted under /weather — B2 sea-safety agent. */
const router: Router = Router();

// Admin: thresholds, port signal, manual refresh, AI activity
router.get("/settings", checkAuth(Role.ADMIN), c.getSettings);
router.patch("/settings", checkAuth(Role.ADMIN), validateRequest(updateWeatherSettingsSchema), c.updateSettings);
router.patch("/signal", checkAuth(Role.ADMIN), validateRequest(setSignalSchema), c.setSignal);
router.post("/refresh", checkAuth(Role.ADMIN), c.refresh);
router.get("/logs", checkAuth(Role.ADMIN), validateQuery(listLogsQuerySchema), c.listLogs);

// Owner (own events) / admin: warnings + human decision
router.get("/alerts", checkAuth(Role.OWNER, Role.ADMIN), validateQuery(listAlertsQuerySchema), c.listAlerts);
router.post("/alerts/:id/cancel", checkAuth(Role.OWNER, Role.ADMIN), validateRequest(decisionSchema), c.cancelSlot);
router.post("/alerts/:id/ignore", checkAuth(Role.OWNER, Role.ADMIN), validateRequest(decisionSchema), c.ignore);

// Public: badges for the upcoming slots of an event
router.get("/event/:eventId", c.eventSafety);
// Public: today's sea conditions for a known place (home / destination pages)
router.get("/today", c.seaToday);

export const weatherRoutes: Router = router;
