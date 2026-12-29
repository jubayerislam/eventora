import { NextFunction, Request, Response } from "express";

/**
 * Structured access log: one JSON line per request, written when the response finishes.
 * Easy to grep locally and to ship to any log collector (`docker compose logs api`).
 *
 * Only method, path (no query string: it can carry tokens), status, duration, size and IP are logged:
 * never bodies, cookies or headers. Health probes are skipped (Docker hits them every few seconds).
 * Set REQUEST_LOG=off to disable.
 */
const SKIP_PATHS = new Set(["/api/v1/health", "/api/v1/health/ready"]);

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
    if (process.env.REQUEST_LOG === "off") return next();
    const path = req.originalUrl.split("?")[0] ?? req.originalUrl;
    if (SKIP_PATHS.has(path.replace(/\/+$/, ""))) return next();

    const started = process.hrtime.bigint();
    res.on("finish", () => {
        const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
        const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
        const line = JSON.stringify({
            time: new Date().toISOString(),
            level,
            msg: "request",
            method: req.method,
            path,
            status: res.statusCode,
            durationMs: Math.round(durationMs * 10) / 10,
            bytes: Number(res.getHeader("content-length")) || undefined,
            ip: req.ip,
        });
        if (level === "error") console.error(line);
        else console.log(line);
    });
    next();
};
