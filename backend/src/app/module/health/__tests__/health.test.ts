import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** Liveness never touches the DB; readiness answers 200 when `SELECT 1` works and 503 when it fails. */
const db = vi.hoisted(() => ({ $queryRaw: vi.fn() }));
vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));

const { healthRoutes } = await import("../health.route.js");

let server: Server;
let base: string;

beforeAll(async () => {
    const app = express();
    app.use("/api/v1/health", healthRoutes);
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/health`;
});

afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
    db.$queryRaw.mockReset();
});

describe("health routes", () => {
    it("GET /health is ok without hitting the database", async () => {
        const res = await fetch(base);
        expect(res.status).toBe(200);
        const body = (await res.json()) as { success: boolean; status: string; uptime: number };
        expect(body.success).toBe(true);
        expect(body.status).toBe("ok");
        expect(typeof body.uptime).toBe("number");
        expect(db.$queryRaw).not.toHaveBeenCalled();
    });

    it("GET /health/ready is 200 when the database answers", async () => {
        db.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);
        const res = await fetch(`${base}/ready`);
        expect(res.status).toBe(200);
        const body = (await res.json()) as { status: string; checks: { database: { status: string } } };
        expect(body.status).toBe("ready");
        expect(body.checks.database.status).toBe("up");
        expect(db.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it("GET /health/ready is 503 without leaking the error when the database is down", async () => {
        const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
        db.$queryRaw.mockRejectedValue(new Error("connect ECONNREFUSED postgres://secret@db"));
        const res = await fetch(`${base}/ready`);
        expect(res.status).toBe(503);
        const text = await res.text();
        expect(text).not.toContain("secret");
        expect(JSON.parse(text)).toMatchObject({ success: false, status: "unavailable", checks: { database: { status: "down" } } });
        spy.mockRestore();
    });
});
