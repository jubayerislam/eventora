import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchLike } from "../openMeteo.js";
import { calculateRefund } from "../../../utils/refundPolicy.js";

/**
 * Sea-safety agent with a mocked Prisma client and a mocked fetch (the real network is never used):
 * assessment from a fresh forecast, the port-signal override, stale handling when Open-Meteo is down,
 * and the owner's one-click cancel of an unsafe slot (existing slot cancel → full refunds).
 */
const db = vi.hoisted(() => ({
    weatherSettings: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn(), findUniqueOrThrow: vi.fn() },
    eventSlot: { findMany: vi.fn() },
    booking: { findMany: vi.fn() },
    weatherSnapshot: { create: vi.fn(), findFirst: vi.fn(), deleteMany: vi.fn() },
    safetyAlert: { upsert: vi.fn(), findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    aiLog: { createMany: vi.fn(), deleteMany: vi.fn(), findMany: vi.fn(), count: vi.fn() },
    event: { findFirst: vi.fn() },
    user: { findMany: vi.fn() },
}));
const slotServiceMock = vi.hoisted(() => ({ cancelSlot: vi.fn() }));

vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../../event/event.service.js", () => ({ publicEventWhere: { isActive: true, isDeleted: false } }));
vi.mock("../../slot/slot.service.js", () => ({ slotService: slotServiceMock }));

const { weatherService, runAssessment } = await import("../weather.service.js");

const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-24T06:00:00Z");
const SLOT_START = new Date(NOW.getTime() + 20 * HOUR);
const OWNER = { id: "owner-user", role: "OWNER" as const };
const OTHER_OWNER = { id: "other-owner", role: "OWNER" as const };

const settings = (over: Record<string, unknown> = {}) => ({
    id: "default",
    enabled: true,
    interval_minutes: 180,
    horizon_hours: 48,
    stale_after_minutes: 360,
    wave_caution_m: 1.5,
    wave_unsafe_m: 2.5,
    wind_caution_kmh: 30,
    wind_unsafe_kmh: 45,
    gust_caution_kmh: 50,
    rain_prob_caution: 60,
    rain_mm_caution: 7.5,
    signal_unsafe_level: 3,
    signal_level: 0,
    signal_note: null,
    latitude: 21.4272,
    longitude: 91.9798,
    water_keywords: ["surf"],
    assess_all_events: false,
    last_run_at: null,
    last_run_ok: null,
    ...over,
});

const slotRow = (alert: Record<string, unknown> | null = null) => ({
    id: "slot-1",
    start_at: SLOT_START,
    end_at: new Date(SLOT_START.getTime() + 2 * HOUR),
    event_id: "event-1",
    event: { title: "Sunrise Surf Session", location: "Inani Beach" },
    safety_alert: alert,
});

/** Open-Meteo answers with the same values for every hour of the next 3 days. */
const openMeteo = (wave: number, wind: number) => {
    const start = Math.floor(NOW.getTime() / 1000);
    const time = Array.from({ length: 72 }, (_, i) => start + i * 3600);
    const fill = (v: number) => time.map(() => v);
    return vi.fn<FetchLike>((url) =>
        Promise.resolve({
            ok: true,
            status: 200,
            json: () =>
                Promise.resolve(
                    url.includes("marine")
                        ? { hourly: { time, wave_height: fill(wave) } }
                        : {
                              hourly: {
                                  time,
                                  wind_speed_10m: fill(wind),
                                  wind_gusts_10m: fill(wind + 5),
                                  precipitation_probability: fill(10),
                                  precipitation: fill(0),
                                  weather_code: fill(2),
                              },
                          },
                ),
        }),
    );
};
const offline = () => vi.fn<FetchLike>(() => Promise.reject(new Error("getaddrinfo ENOTFOUND marine-api.open-meteo.com")));

const networkGuard = vi.fn(() => {
    throw new Error("network access is disabled in tests");
});

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", networkGuard);
    db.weatherSettings.findUnique.mockResolvedValue(settings());
    db.weatherSettings.update.mockResolvedValue(settings());
    db.eventSlot.findMany.mockResolvedValue([slotRow()]);
    db.booking.findMany.mockResolvedValue([
        { slot_id: "slot-1", status: "CONFIRMED", payment_status: "PAID", total_amount: 6400, seats: 2 },
        { slot_id: "slot-1", status: "PENDING", payment_status: "UNPAID", total_amount: 3200, seats: 1 },
    ]);
    db.weatherSnapshot.create.mockResolvedValue({ id: "snap-new", fetched_at: NOW });
    db.weatherSnapshot.findFirst.mockResolvedValue(null);
    db.weatherSnapshot.deleteMany.mockResolvedValue({ count: 0 });
    db.safetyAlert.upsert.mockResolvedValue({});
    db.aiLog.createMany.mockResolvedValue({ count: 1 });
    db.aiLog.deleteMany.mockResolvedValue({ count: 0 });
});
afterEach(() => {
    vi.unstubAllGlobals();
    expect(networkGuard).not.toHaveBeenCalled();
});

const upserted = () => db.safetyAlert.upsert.mock.calls[0]![0] as { where: unknown; create: Record<string, unknown>; update: Record<string, unknown> };
const loggedActions = () => db.aiLog.createMany.mock.calls.flatMap((c) => (c[0] as { data: { action: string; success: boolean }[] }).data);

describe("runAssessment", () => {
    it("rough sea → UNSAFE alert with reasons, owner message, snapshot and AiLog entries", async () => {
        const fetchImpl = openMeteo(2.8, 20);
        const result = await runAssessment({ trigger: "manual", actorId: "admin-1", fetchImpl, now: NOW });

        expect(fetchImpl).toHaveBeenCalledTimes(2);
        expect(fetchImpl.mock.calls[0]![0]).toContain("latitude=21.22&longitude=92.04"); // Inani
        expect(result).toMatchObject({ assessed: 1, levels: { SAFE: 0, CAUTION: 0, UNSAFE: 1 }, stale: 0 });
        expect(db.weatherSnapshot.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ location_key: "inani", wave_available: true }) }));

        const { where, create } = upserted();
        expect(where).toEqual({ slot_id: "slot-1" });
        expect(create).toMatchObject({ level: "UNSAFE", stale: false, status: "OPEN", snapshot_id: "snap-new", location_name: "Inani" });
        expect(create.reasons).toEqual(["Waves up to 2.8 m (unsafe above 2.5 m)"]);
        expect(create.message_en).toContain("Sunrise Surf Session");
        expect(create.message_en).toContain("Suggestion: cancel this slot");
        // 2 active bookings, only the paid one is refunded
        expect(create.message_en).toContain("2 bookings, 6,400 BDT would be refunded");
        expect(create.message_bn).toContain("পরামর্শ");

        const actions = loggedActions().map((l) => l.action);
        expect(actions).toEqual(["fetch_forecast", "assess_slot", "run"]);
        expect(db.weatherSettings.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ last_run_ok: true }) }));
    });

    it("calm sea → SAFE", async () => {
        await runAssessment({ trigger: "manual", fetchImpl: openMeteo(0.6, 12), now: NOW });
        expect(upserted().create).toMatchObject({ level: "SAFE", reasons: ["Within safe limits: waves 0.6 m, wind 12 km/h"] });
    });

    it("the admin's port signal overrides a calm forecast", async () => {
        db.weatherSettings.findUnique.mockResolvedValue(settings({ signal_level: 4 }));
        const result = await runAssessment({ trigger: "signal", fetchImpl: openMeteo(0.6, 12), now: NOW });
        expect(result.signal_level).toBe(4);
        expect(upserted().create).toMatchObject({ level: "UNSAFE", signal_level: 4 });
        expect((upserted().create.reasons as string[])[0]).toBe("Port signal 4 is in force (unsafe from signal 3)");
    });

    it("network down: keeps the last assessment's data and marks it stale", async () => {
        db.eventSlot.findMany.mockResolvedValue([
            slotRow({
                status: "OPEN",
                decided_level: null,
                metrics: { wave_m: 1.9, wind_kmh: 22, gust_kmh: 30, rain_prob: 20, rain_mm: 0, thunder: false, hours: 3 },
                snapshot_id: "snap-old",
                forecast_at: new Date(NOW.getTime() - 4 * HOUR),
            }),
        ]);
        const result = await runAssessment({ trigger: "schedule", fetchImpl: offline(), now: NOW });

        expect(result).toMatchObject({ assessed: 1, stale: 1, levels: { CAUTION: 1 } });
        expect(result.locations[0]).toMatchObject({ key: "inani", ok: false, used_fallback: false });
        expect(db.weatherSnapshot.create).not.toHaveBeenCalled();
        expect(upserted().update).toMatchObject({ level: "CAUTION", stale: true, snapshot_id: "snap-old" });
        expect(upserted().update.stale_reason).toMatch(/^Forecast refresh failed: Forecast unavailable/);
        expect(upserted().update.message_en).toContain("forecast could not be refreshed");
        expect(loggedActions().filter((l) => l.action === "fetch_forecast")[0]!.success).toBe(false);
        expect(db.weatherSettings.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ last_run_ok: false }) }));
    });

    it("network down: falls back to the last stored snapshot of the location", async () => {
        const hourly = Array.from({ length: 48 }, (_, i) => ({
            t: NOW.getTime() + i * HOUR,
            wave_m: 2.7,
            wind_kmh: 10,
            gust_kmh: 12,
            rain_prob: 0,
            rain_mm: 0,
            code: 1,
        }));
        db.weatherSnapshot.findFirst.mockResolvedValue({ id: "snap-yesterday", fetched_at: new Date(NOW.getTime() - 10 * HOUR), hourly });
        const result = await runAssessment({ trigger: "schedule", fetchImpl: offline(), now: NOW });
        expect(result.locations[0]!.used_fallback).toBe(true);
        expect(upserted().create).toMatchObject({ level: "UNSAFE", stale: true, snapshot_id: "snap-yesterday" });
    });

    it("network down and no data at all: the signal still applies", async () => {
        db.weatherSettings.findUnique.mockResolvedValue(settings({ signal_level: 3 }));
        await runAssessment({ trigger: "signal", fetchImpl: offline(), now: NOW });
        expect(upserted().create).toMatchObject({ level: "UNSAFE", stale: true, metrics: expect.anything() });
    });

    it("re-opens an alert the owner ignored at CAUTION when it becomes UNSAFE", async () => {
        db.eventSlot.findMany.mockResolvedValue([
            slotRow({ status: "IGNORED", decided_level: "CAUTION", metrics: null, snapshot_id: null, forecast_at: null }),
        ]);
        await runAssessment({ trigger: "manual", fetchImpl: openMeteo(3.1, 20), now: NOW });
        expect(upserted().update).toMatchObject({ level: "UNSAFE", status: "OPEN", decided_by: null, decided_level: null });
    });

    it("scheduled runs wait for the configured interval", async () => {
        db.weatherSettings.findUnique.mockResolvedValue(settings({ last_run_at: new Date(Date.now() - 30 * 60 * 1000) }));
        expect(await weatherService.runScheduledAssessment()).toBeNull();
        db.weatherSettings.findUnique.mockResolvedValue(settings({ enabled: false }));
        expect(await weatherService.runScheduledAssessment()).toBeNull();
        expect(db.eventSlot.findMany).not.toHaveBeenCalled();
    });
});

describe("cancelFromAlert — owner accepts the suggestion", () => {
    const alert = (over: Record<string, unknown> = {}) => ({
        id: "alert-1",
        slot_id: "slot-1",
        level: "UNSAFE",
        status: "OPEN",
        slot: { status: "OPEN", start_at: new Date(Date.now() + 20 * HOUR) },
        event: { title: "Sunrise Surf Session", owner: { user_id: OWNER.id } },
        ...over,
    });

    it("cancels the slot through the existing slot cancel and reports the full refunds", async () => {
        db.safetyAlert.findUnique.mockResolvedValue(alert());
        slotServiceMock.cancelSlot.mockResolvedValue({ slot_id: "slot-1", deleted: false, cancelled: true, cancelled_bookings: 2, refund_failed: 0 });
        db.safetyAlert.update.mockResolvedValue({});
        db.booking.findMany.mockResolvedValue([
            { refund_amount: 6400, refund_percent: 100, refund_status: "PENDING", payment_status: "PAID" }, // QR: refund due
            { refund_amount: 3200, refund_percent: 100, refund_status: null, payment_status: "PAID" }, // Stripe: refunded automatically
        ]);

        const result = await weatherService.cancelFromAlert("alert-1", OWNER, "Waves too high");

        expect(slotServiceMock.cancelSlot).toHaveBeenCalledWith("slot-1", OWNER);
        expect(db.safetyAlert.update).toHaveBeenCalledWith({
            where: { id: "alert-1" },
            data: expect.objectContaining({ status: "CANCELLED", decided_by: OWNER.id, decided_level: "UNSAFE", decision_note: "Waves too high" }),
        });
        expect(result).toMatchObject({
            cancelled: true,
            cancelled_bookings: 2,
            refunds: { bookings: 2, refund_total: 9600, all_full_refund: true, manual_refunds_due: 1 },
        });
        expect(loggedActions()).toEqual([expect.objectContaining({ action: "decision", provider: "human" })]);
    });

    it("bookings cancelled because of a cancelled slot get 100 % even under a strict policy", () => {
        const refund = calculateRefund({ paidAmount: 6400, policy: "STRICT", slotStartAt: new Date(Date.now() + 2 * HOUR), cancelledBy: "SYSTEM" });
        expect(refund).toMatchObject({ percent: 100, amount: 6400 });
    });

    it("another owner gets 403 and nothing is cancelled", async () => {
        db.safetyAlert.findUnique.mockResolvedValue(alert());
        await expect(weatherService.cancelFromAlert("alert-1", OTHER_OWNER)).rejects.toMatchObject({ statusCode: 403 });
        expect(slotServiceMock.cancelSlot).not.toHaveBeenCalled();
    });

    it("an already cancelled slot answers 409", async () => {
        db.safetyAlert.findUnique.mockResolvedValue(alert({ status: "CANCELLED" }));
        await expect(weatherService.cancelFromAlert("alert-1", OWNER)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("a slot without bookings is removed (its alert goes with it)", async () => {
        db.safetyAlert.findUnique.mockResolvedValue(alert());
        slotServiceMock.cancelSlot.mockResolvedValue({ slot_id: "slot-1", deleted: true, cancelled: false, cancelled_bookings: 0, refund_failed: 0 });
        db.booking.findMany.mockResolvedValue([]);
        const result = await weatherService.cancelFromAlert("alert-1", OWNER);
        expect(result).toMatchObject({ deleted: true, refunds: { bookings: 0, refund_total: 0 } });
        expect(db.safetyAlert.update).not.toHaveBeenCalled();
    });

    it("continue as planned records the decision", async () => {
        db.safetyAlert.findUnique.mockResolvedValue(alert({ level: "CAUTION" }));
        db.safetyAlert.update.mockResolvedValue({ id: "alert-1", status: "IGNORED" });
        await weatherService.ignoreAlert("alert-1", OWNER);
        expect(db.safetyAlert.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "IGNORED", decided_level: "CAUTION" }) }));
    });
});
