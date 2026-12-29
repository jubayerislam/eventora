import { Request, Response } from "express";
import { prisma } from "../../lib/prisma.js";

/** How long the readiness probe waits for the database before answering 503. */
const DB_PING_TIMEOUT_MS = 3_000;

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
    new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
        promise.then(
            (value) => {
                clearTimeout(timer);
                resolve(value);
            },
            (error: unknown) => {
                clearTimeout(timer);
                reject(error instanceof Error ? error : new Error(String(error)));
            },
        );
    });

/**
 * Liveness: the process is up and the event loop answers. Never touches the database,
 * so a slow/unavailable DB does not make Docker restart a healthy process.
 */
const liveness = (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.status(200).json({
        success: true,
        status: "ok",
        uptime: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
    });
};

/** Readiness: the API can serve real traffic (database reachable). 503 otherwise. */
const readiness = async (_req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const started = Date.now();
    try {
        await withTimeout(prisma.$queryRaw`SELECT 1`, DB_PING_TIMEOUT_MS);
        res.status(200).json({
            success: true,
            status: "ready",
            checks: { database: { status: "up", latencyMs: Date.now() - started } },
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        // Do not leak connection strings / driver details to the caller; log them instead.
        console.error("[health] database ping failed:", (error as Error)?.message ?? error);
        res.status(503).json({
            success: false,
            status: "unavailable",
            checks: { database: { status: "down" } },
            timestamp: new Date().toISOString(),
        });
    }
};

export const HealthController = { liveness, readiness };
