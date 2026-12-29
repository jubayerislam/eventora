import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { optionalAuth } from "../../middleware/checkAuth.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { assistantController } from "./assistant.controller.js";
import { assistantChatSchema } from "./assistant.validation.js";

const message = "Too many messages. Please wait a minute and try again.";

/**
 * B6: 10 messages / minute per logged-in user (FEATURE_SPEC). Guests are keyed by IP; the website calls this
 * from its server (one IP for all guests), so the guest bucket is larger and the website additionally limits
 * each visitor's IP to 10 / minute before forwarding.
 */
export const assistantRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: (req) => (req.user?.id ? 10 : 60),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip ?? "")),
    message: { success: false, message, errorSources: [{ path: "", message }] },
});

/** Mounted under /assistant — B6 customer assistant (read-only). */
const router: Router = Router();

router.post("/chat", optionalAuth, assistantRateLimiter, validateRequest(assistantChatSchema), assistantController.chat);

export const assistantRoutes: Router = router;
