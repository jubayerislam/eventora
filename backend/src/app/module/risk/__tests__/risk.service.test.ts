import { beforeEach, describe, expect, it, vi } from "vitest";

/** B7 live guard + flag storage with a mocked Prisma client. */
const db = vi.hoisted(() => ({
    customer: { findUnique: vi.fn(), findMany: vi.fn() },
    booking: { findMany: vi.fn(), findUnique: vi.fn() },
    riskFlag: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn() },
}));
vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));

const { riskService, raiseFlag } = await import("../risk.service.js");
const { repeatedRejectionSignal } = await import("../riskRules.js");

const NOW = new Date("2026-12-24T06:00:00Z");
const MIN = 60 * 1000;

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    db.customer.findUnique.mockResolvedValue({ id: "c1" });
    db.customer.findMany.mockResolvedValue([{ id: "c1", name: "Rahim", email: "rahim@example.com", user_id: "u1" }]);
    db.riskFlag.findFirst.mockResolvedValue(null);
    db.riskFlag.create.mockResolvedValue({});
});

describe("assertCanBook (more than 5 unpaid bookings in one hour)", () => {
    it("allows up to 5 unpaid bookings in the last hour", async () => {
        db.booking.findMany.mockResolvedValue(Array.from({ length: 4 }, (_, i) => ({ createdAt: new Date(NOW.getTime() - i * MIN) })));
        await expect(riskService.assertCanBook("u1", NOW)).resolves.toBeUndefined();
        expect(db.riskFlag.create).not.toHaveBeenCalled();
    });

    it("blocks the 6th with 429 and raises a BOOKING_SPAM flag", async () => {
        db.booking.findMany.mockResolvedValue(Array.from({ length: 5 }, (_, i) => ({ createdAt: new Date(NOW.getTime() - (50 - i) * MIN) })));
        await expect(riskService.assertCanBook("u1", NOW)).rejects.toMatchObject({ statusCode: 429 });
        expect(db.riskFlag.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ rule: "BOOKING_SPAM", subject_id: "c1", user_id: "u1", subject_label: "Rahim <rahim@example.com>", auto_action: expect.stringMatching(/blocked/) }),
        });
    });

    it("ignores users without a customer profile", async () => {
        db.customer.findUnique.mockResolvedValue(null);
        await expect(riskService.assertCanBook("admin", NOW)).resolves.toBeUndefined();
        expect(db.booking.findMany).not.toHaveBeenCalled();
    });

    it("a failing flag write never hides the 429", async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        db.booking.findMany.mockResolvedValue(Array.from({ length: 6 }, () => ({ createdAt: NOW })));
        db.riskFlag.findFirst.mockRejectedValue(new Error("db down"));
        await expect(riskService.assertCanBook("u1", NOW)).rejects.toMatchObject({ statusCode: 429 });
    });
});

describe("raiseFlag", () => {
    it("merges a repeat signal into the open flag (occurrences + 1, highest severity)", async () => {
        db.riskFlag.findFirst.mockResolvedValueOnce({ id: "f1", severity: "MEDIUM" });
        const outcome = await raiseFlag(repeatedRejectionSignal("c1", 3, NOW), { increment: true });
        expect(outcome).toBe("updated");
        expect(db.riskFlag.update).toHaveBeenCalledWith({
            where: { id: "f1" },
            data: expect.objectContaining({ severity: "HIGH", occurrences: { increment: 1 } }),
        });
        expect(db.riskFlag.create).not.toHaveBeenCalled();
    });

    it("does not re-open a flag an admin reviewed after the newest evidence", async () => {
        db.riskFlag.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ reviewed_at: new Date(NOW.getTime() + MIN) });
        expect(await raiseFlag(repeatedRejectionSignal("c1", 3, NOW))).toBe("skipped");
        expect(db.riskFlag.create).not.toHaveBeenCalled();
    });
});

describe("reviewFlag", () => {
    it("only an OPEN flag can be reviewed (409 otherwise)", async () => {
        db.riskFlag.findUnique.mockResolvedValue({ id: "f1", status: "DISMISSED" });
        db.riskFlag.updateMany.mockResolvedValue({ count: 0 });
        await expect(riskService.reviewFlag("f1", "admin", { action: "REVIEWED" })).rejects.toMatchObject({ statusCode: 409 });
    });
});
