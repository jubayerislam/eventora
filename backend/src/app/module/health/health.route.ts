import { Router } from "express";
import { HealthController } from "./health.controller.js";

const router: Router = Router();

// GET /api/v1/health        -> liveness (no DB)
// GET /api/v1/health/ready  -> readiness (DB ping)
router.get("/", HealthController.liveness);
router.get("/ready", HealthController.readiness);

export const healthRoutes: Router = router;
