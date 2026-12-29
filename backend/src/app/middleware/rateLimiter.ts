import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const handlerMessage = (message: string) => ({
    success: false,
    message,
    errorSources: [{ path: "", message }],
});

const minutes = (n: number) => n * 60 * 1000;

/** /api/v1/auth/* — login, register, OTP, password reset */
export const authRateLimiter = rateLimit({
    windowMs: minutes(15),
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: handlerMessage("Too many authentication attempts, please try again later."),
});

/** /api/v1/email/* — newsletter subscription */
export const emailRateLimiter = rateLimit({
    windowMs: minutes(60),
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: handlerMessage("Too many requests, please try again later."),
});

/** POST /api/v1/contact — 5 messages / 15 min / IP */
export const contactRateLimiter = rateLimit({
    windowMs: minutes(15),
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: handlerMessage("Too many messages, please try again later."),
});

/**
 * POST /booking/:id/payment-submission — runs after checkAuth, so it is keyed per user
 * (falls back to the IP): 10 TrxID submissions / 15 min.
 */
export const paymentSubmissionRateLimiter = rateLimit({
    windowMs: minutes(15),
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip ?? "")),
    message: handlerMessage("Too many payment submissions, please wait a few minutes and try again."),
});

/**
 * POST /check-in/scan — runs after checkAuth, keyed per user: 120 scans / 5 min (a busy gate scans a few
 * guests a minute; this only stops brute-forcing ticket codes).
 */
export const checkInRateLimiter = rateLimit({
    windowMs: minutes(5),
    limit: 120,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip ?? "")),
    message: handlerMessage("Too many scans, please wait a moment and try again."),
});
