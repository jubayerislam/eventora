import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Tool registry with a mocked Prisma client: read-only guarantees, strict argument validation and data
 * isolation of get_my_bookings (only the session user's own bookings, never by argument).
 */
const db = vi.hoisted(() => {
    const writes = { create: vi.fn(), createMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), upsert: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() };
    const model = () => ({ findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), ...writes });
    return {
        writes,
        event: model(),
        eventSlot: model(),
        booking: model(),
        customer: model(),
        safetyAlert: model(),
        weatherSettings: model(),
        paymentSettings: model(),
        siteSetting: model(),
        $queryRaw: vi.fn(),
    };
});
const searchEventIds = vi.hoisted(() => vi.fn());

vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../../event/event.service.js", () => ({ publicEventWhere: { isActive: true, isDeleted: false, status: "APPROVED" }, searchEventIds }));

const { ASSISTANT_TOOLS, runTool, toolCatalog } = await import("../assistant.tools.js");

const NOW = new Date("2026-12-24T06:00:00Z");
const ALICE = { userId: "user-alice", now: NOW };
const GUEST = { userId: null, now: NOW };

const expectNoWrites = () => {
    for (const fn of Object.values(db.writes)) expect(fn).not.toHaveBeenCalled();
};

beforeEach(() => {
    vi.clearAllMocks();
    db.siteSetting.findUnique.mockResolvedValue(null);
});

describe("registry", () => {
    it("exposes only the six read-only tools", () => {
        expect([...ASSISTANT_TOOLS.keys()].sort()).toEqual(["get_event_slots", "get_faq", "get_my_bookings", "get_policy", "get_weather_risk", "search_events"]);
        for (const tool of ASSISTANT_TOOLS.values()) expect(tool.readOnly).toBe(true);
        expect(toolCatalog().every((t) => typeof t.parameters === "object")).toBe(true);
    });

    it("has no write-like tool names", () => {
        for (const name of ASSISTANT_TOOLS.keys()) expect(name).not.toMatch(/create|book_|cancel|refund_|pay|update|delete|write/);
    });

    it("rejects unknown tools and invalid arguments without throwing", async () => {
        expect(await runTool("cancel_booking", { id: "x" }, ALICE)).toEqual({ ok: false, tool: "cancel_booking", error: "unknown_tool" });
        const bad = await runTool("search_events", { max_price: "cheap" }, ALICE);
        expect(bad.ok).toBe(false);
        expectNoWrites();
    });
});

describe("get_my_bookings — data isolation", () => {
    it("asks guests to log in and touches no booking", async () => {
        const r = await runTool("get_my_bookings", {}, GUEST);
        expect(r).toEqual({ ok: true, tool: "get_my_bookings", data: { requires_login: true, bookings: [] } });
        expect(db.customer.findUnique).not.toHaveBeenCalled();
        expect(db.booking.findMany).not.toHaveBeenCalled();
    });

    it("rejects any attempt to pass another user's id / customer id", async () => {
        for (const args of [{ user_id: "user-bob" }, { customer_id: "cust-bob" }, { email: "bob@example.com" }]) {
            const r = await runTool("get_my_bookings", args, ALICE);
            expect(r.ok).toBe(false);
        }
        expect(db.booking.findMany).not.toHaveBeenCalled();
    });

    it("queries only the session user's customer row and bookings, without PII", async () => {
        db.customer.findUnique.mockResolvedValue({ id: "cust-alice", isDeleted: false });
        db.booking.findMany.mockResolvedValue([
            {
                id: "b1",
                seats: 2,
                total_amount: 3000,
                status: "CONFIRMED",
                payment_status: "PAID",
                ticket_issued_at: new Date(),
                refund_status: null,
                event: { title: "Jet Ski Ride", location: "Laboni Beach" },
                slot: { start_at: new Date("2026-12-25T04:00:00Z"), end_at: new Date("2026-12-25T05:00:00Z"), status: "OPEN" },
            },
        ]);
        const r = await runTool("get_my_bookings", {}, ALICE);
        expect(r.ok).toBe(true);
        expect(db.customer.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { user_id: "user-alice" } }));
        for (const [args] of db.booking.findMany.mock.calls) {
            expect(args.where.customer_id).toBe("cust-alice");
            // no contact data or ticket secrets are selected
            expect(Object.keys(args.select)).not.toEqual(expect.arrayContaining(["ticket_code", "refund_to_number", "payment_reference", "customer"]));
        }
        const data = (r as { data: { bookings: { ticket_url: string | null }[] } }).data;
        expect(data.bookings[0]?.ticket_url).toBe("/customer-dashboard/booking/b1/ticket");
        expect(JSON.stringify(data)).not.toMatch(/@|phone|ticket_code/);
        expectNoWrites();
    });

    it("non-customer accounts (owner / admin) get no bookings", async () => {
        db.customer.findUnique.mockResolvedValue(null);
        const r = await runTool("get_my_bookings", {}, { userId: "owner-user", now: NOW });
        expect((r as { data: unknown }).data).toMatchObject({ not_customer: true, bookings: [] });
        expect(db.booking.findMany).not.toHaveBeenCalled();
    });
});

describe("public tools stay on public data", () => {
    it("search_events filters public events with a future open slot that has enough seats", async () => {
        db.event.findMany.mockResolvedValue([]);
        db.event.count.mockResolvedValue(0);
        await runTool("search_events", { date_from: "2026-12-25", date_to: "2026-12-26", guests: 2, max_price: 3000, category: "water-sports" }, GUEST);
        const where = db.event.findMany.mock.calls[0]![0].where;
        const json = JSON.stringify(where);
        expect(json).toContain('"status":"APPROVED"');
        expect(json).toContain('"remaining_seats":{"gte":2}');
        expect(json).toContain('"per_person_price":{"lte":3000}');
        expect(json).toContain('"slug":"water-sports"');
        expectNoWrites();
    });

    it("get_policy reads the default without creating the settings row", async () => {
        db.paymentSettings.findUnique.mockResolvedValue(null);
        const r = await runTool("get_policy", {}, GUEST);
        expect((r as { data: { policy: string; tiers: unknown } }).data).toMatchObject({ policy: "MODERATE", tiers: { early_percent: 100, middle_percent: 50, late_percent: 0 } });
        expectNoWrites();
    });

    it("get_weather_risk only looks at public events and reports the worst level", async () => {
        db.weatherSettings.findUnique.mockResolvedValue({ signal_level: 0, signal_unsafe_level: 3, signal_note: null, last_run_at: NOW, stale_after_minutes: 360 });
        db.safetyAlert.findMany.mockResolvedValue([
            { level: "SAFE", reasons: [], reasons_bn: [], stale: false, assessed_at: NOW, location_name: "Inani", slot: { id: "s1", start_at: NOW }, event: { id: "e1", title: "Surf" } },
            { level: "UNSAFE", reasons: ["Waves 2.8 m"], reasons_bn: ["ঢেউ ২.৮ মি"], stale: false, assessed_at: NOW, location_name: "Inani", slot: { id: "s2", start_at: NOW }, event: { id: "e1", title: "Surf" } },
        ]);
        const r = await runTool("get_weather_risk", {}, GUEST);
        expect(db.safetyAlert.findMany.mock.calls[0]![0].where.event).toMatchObject({ status: "APPROVED" });
        expect((r as { data: unknown }).data).toMatchObject({ worst_level: "UNSAFE", counts: { SAFE: 1, CAUTION: 0, UNSAFE: 1 } });
        expectNoWrites();
    });
});
