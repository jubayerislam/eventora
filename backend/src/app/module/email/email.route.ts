import { Router } from "express";
import { emailController } from "./email.controller.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { subscribeValidationSchema } from "./email.validation.js";

const router: Router = Router();

// Rate limited in routes/index.ts (emailRateLimiter)
router.post("/subscribe", validateRequest(subscribeValidationSchema), emailController.subscribeNewsletter);

export const emailRoutes: Router = router;
