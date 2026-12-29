import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth, optionalAuth } from "../../middleware/checkAuth.js";
import { recommendationController } from "./recommendation.controller.js";

const router: Router = Router();

// Public (personalised when a customer is logged in)
router.get("/for-you", optionalAuth, recommendationController.getForYou);
router.get("/similar/:eventId", recommendationController.getSimilar);

// Admin
router.get("/status", checkAuth(Role.ADMIN), recommendationController.getStatus);
router.get("/evaluate", checkAuth(Role.ADMIN), recommendationController.evaluate);
router.post("/recompute", checkAuth(Role.ADMIN), recommendationController.recompute);

export const recommendationRoutes: Router = router;
