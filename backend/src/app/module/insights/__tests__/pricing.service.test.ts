import { beforeEach, describe, expect, it, vi } from "vitest";

/** Accept / ignore of a price suggestion with a mocked Prisma client: owner scope, guards, AiLog. */
const db = vi.hoisted(() => {
    const d = {
        priceSuggestion: { findUnique: vi.fn(), updateMany: vi.fn(), findMany: vi.fn(), create: vi.fn() },
        event: { updateMany: vi.fn(), findMany: vi.fn() },
        aiLog: { createMany: vi.fn() },
        $transaction: vi.fn(),
    };
    d.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(d));
    return d;
});
vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));

const { pricingService, buildPricingInput } = await import("../pricing.service.js");

const NOW = new Date("2026-12-24T06:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const owner = { id: "user-owner", role: "OWNER" as const };
const otherOwner = { id: "user-other", role: "OWNER" as const };

const suggestion = (over: Record<string, unknown> = {}) => ({
    id: "s1",
    event_id: "e1",
    status: "OPEN",
    current_price: 2500,
    suggested_price: 2800,
    change_percent: 12,
    generated_at: new Date(NOW.getTime() - DAY),
    event: { id: "e1", title: "Sunrise Surf Session", per_person_price: 2500, owner: { user_id: "user-owner" } },
    ...over,
});

beforeEach(() => {
    vi.clearAllMocks();
    db.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(db));
    db.event.updateMany.mockResolvedValue({ count: 1 });
    db.priceSuggestion.updateMany.mockResolvedValue({ count: 1 });
    db.aiLog.createMany.mockResolvedValue({ count: 1 });
});

describe("accept", () => {
    it("updates the event price (guarded on the old price) and logs the human decision", async () => {
        db.priceSuggestion.findUnique.mockResolvedValue(suggestion());
        const result = await pricingService.accept("s1", owner, "busy season", NOW);
        expect(result).toMatchObject({ status: "ACCEPTED", old_price: 2500, new_price: 2800 });
        expect(db.event.updateMany).toHaveBeenCalledWith({ where: { id: "e1", per_person_price: 2500, isDeleted: false }, data: { per_person_price: 2800 } });
        expect(db.priceSuggestion.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: "s1", status: "OPEN" }, data: expect.objectContaining({ status: "ACCEPTED", decided_by: "user-owner", applied_price: 2800 }) }),
        );
        const log = db.aiLog.createMany.mock.calls[0]![0].data[0];
        expect(log).toMatchObject({ agent: "pricing", action: "decision", provider: "human", actor_id: "user-owner" });
    });

    it("409 when the price was changed by hand since the suggestion", async () => {
        db.priceSuggestion.findUnique.mockResolvedValue(suggestion());
        db.event.updateMany.mockResolvedValue({ count: 0 });
        await expect(pricingService.accept("s1", owner, undefined, NOW)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("another owner cannot see the suggestion (404)", async () => {
        db.priceSuggestion.findUnique.mockResolvedValue(suggestion());
        await expect(pricingService.accept("s1", otherOwner, undefined, NOW)).rejects.toMatchObject({ statusCode: 404 });
        expect(db.event.updateMany).not.toHaveBeenCalled();
    });

    it("a HOLD suggestion has nothing to apply (400); an old one must be refreshed (409); decided ones are final (409)", async () => {
        db.priceSuggestion.findUnique.mockResolvedValueOnce(suggestion({ change_percent: 0, suggested_price: 2500 }));
        await expect(pricingService.accept("s1", owner, undefined, NOW)).rejects.toMatchObject({ statusCode: 400 });
        db.priceSuggestion.findUnique.mockResolvedValueOnce(suggestion({ generated_at: new Date(NOW.getTime() - 8 * DAY) }));
        await expect(pricingService.accept("s1", owner, undefined, NOW)).rejects.toMatchObject({ statusCode: 409 });
        db.priceSuggestion.findUnique.mockResolvedValueOnce(suggestion({ status: "IGNORED" }));
        await expect(pricingService.accept("s1", owner, undefined, NOW)).rejects.toMatchObject({ statusCode: 409 });
    });
});

describe("ignore", () => {
    it("marks the suggestion IGNORED and never touches the event price", async () => {
        db.priceSuggestion.findUnique.mockResolvedValue(suggestion());
        const result = await pricingService.ignore("s1", { id: "admin", role: "ADMIN" as const }, undefined, NOW);
        expect(result.status).toBe("IGNORED");
        expect(db.event.updateMany).not.toHaveBeenCalled();
    });
});

describe("buildPricingInput", () => {
    it("derives occupancy, season, pace and the strong weekday from the rows", () => {
        const slot = (daysFromNow: number, capacity: number, booked: number) => ({
            id: `s${daysFromNow}`,
            event_id: "e1",
            start_at: new Date(NOW.getTime() + daysFromNow * DAY),
            capacity,
            booked,
        });
        const booking = (daysAgo: number) => ({
            event_id: "e1",
            createdAt: new Date(NOW.getTime() - daysAgo * DAY),
            seats: 2,
            total_amount: 5000,
            status: "CONFIRMED" as const,
            payment_status: "PAID",
            cancelled_at: null,
            cancelled_by_role: null,
            slot: { start_at: new Date(NOW.getTime() - (daysAgo - 3) * DAY) },
        });
        const input = buildPricingInput(
            { id: "e1", title: "Surf", per_person_price: 2500, capacity: 10, pricing_setting: { max_change_percent: 15, base_price: null } },
            {
                bookings: [booking(1), booking(2), booking(3), booking(4), booking(20)],
                pastSlots: [slot(-7, 10, 9), slot(-14, 10, 8)],
                upcomingSlots: [slot(2, 10, 9), slot(5, 10, 8)],
            },
            NOW,
        );
        expect(input).toMatchObject({
            current_price: 2500,
            max_change_percent: 15,
            upcoming_booked_share: 0.85,
            upcoming_slots: 2,
            season: "peak",
            historical_occupancy: 0.85,
            pace_ratio: 4,
            history_bookings: 5,
        });
        expect(input.days_to_next_slot).toBeCloseTo(2);
        // little history → default pickup curve: slots 2 and 5 days away are expected to fill further
        expect(input.upcoming_occupancy).toBe(1);
    });
});
