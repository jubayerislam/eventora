import { beforeEach, describe, expect, it, vi } from "vitest";

/** syncBookingLedger with a mocked Prisma client: SALE on confirmation, REFUND once refunded, idempotent. */
const db = vi.hoisted(() => ({
    booking: { findUnique: vi.fn() },
    ledgerEntry: { findFirst: vi.fn(), create: vi.fn() },
    siteSetting: { findUnique: vi.fn(), upsert: vi.fn() },
}));
vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));

const { syncBookingLedger, settledRefund } = await import("../ledger.service.js");
const { clearSiteSettingsCache } = await import("../../siteSettings/siteSettings.service.js");

const booking = (over: Record<string, unknown> = {}) => ({
    id: "b-1",
    payment_reference: "CW-ABC234",
    refund_amount: null,
    refund_status: null,
    event: { owner_id: "o-1", title: "Surf" },
    payment: { amount: 4000, status: "PAID", receiver: "OWNER" },
    ...over,
});

beforeEach(() => {
    vi.clearAllMocks();
    clearSiteSettingsCache();
    db.siteSetting.findUnique.mockResolvedValue({ id: "default", mode: "MARKETPLACE", commission_percent: 10, single_owner_id: null });
    db.ledgerEntry.create.mockImplementation(async ({ data }) => ({ id: `${data.type}-id`, ...data }));
});

describe("syncBookingLedger", () => {
    it("writes the SALE entry of a confirmed QR payment (OWNER receiver)", async () => {
        db.booking.findUnique.mockResolvedValueOnce(booking());
        db.ledgerEntry.findFirst.mockResolvedValueOnce(null);
        const created = await syncBookingLedger("b-1");
        expect(created).toEqual(["SALE-id"]);
        expect(db.ledgerEntry.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                owner_id: "o-1",
                type: "SALE",
                receiver: "OWNER",
                booking_id: "b-1",
                gross: 4000,
                commission: 400,
                net: 3600,
                balance_delta: -400,
                commission_rate: 10,
            }),
        });
    });

    it("is idempotent: an existing SALE is not written twice", async () => {
        db.booking.findUnique.mockResolvedValueOnce(booking());
        db.ledgerEntry.findFirst.mockResolvedValueOnce({ id: "sale", gross: 4000, commission: 400, receiver: "OWNER", commission_rate: 10 });
        expect(await syncBookingLedger("b-1")).toEqual([]);
        expect(db.ledgerEntry.create).not.toHaveBeenCalled();
    });

    it("adds a REFUND entry once a partial refund was sent (PLATFORM receiver)", async () => {
        db.booking.findUnique.mockResolvedValueOnce(
            booking({ refund_amount: 2000, refund_status: "REFUNDED", payment: { amount: 4000, status: "REFUNDED", receiver: "PLATFORM" } }),
        );
        db.ledgerEntry.findFirst
            .mockResolvedValueOnce({ id: "sale", gross: 4000, commission: 400, receiver: "PLATFORM", commission_rate: 10 })
            .mockResolvedValueOnce(null);
        expect(await syncBookingLedger("b-1")).toEqual(["REFUND-id"]);
        expect(db.ledgerEntry.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ type: "REFUND", gross: -2000, commission: -200, net: -1800, balance_delta: -1800 }),
        });
    });

    it("charges no commission in single-business mode", async () => {
        db.siteSetting.findUnique.mockResolvedValue({ id: "default", mode: "SINGLE_BUSINESS", commission_percent: 10, single_owner_id: "o-1" });
        db.booking.findUnique.mockResolvedValueOnce(booking({ payment: { amount: 1500, status: "PAID", receiver: "PLATFORM" } }));
        db.ledgerEntry.findFirst.mockResolvedValueOnce(null);
        await syncBookingLedger("b-1");
        expect(db.ledgerEntry.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ commission: 0, net: 1500, balance_delta: 1500, commission_rate: 0 }),
        });
    });

    it("ignores unpaid and free bookings", async () => {
        db.booking.findUnique.mockResolvedValueOnce(booking({ payment: { amount: 4000, status: "UNPAID", receiver: "OWNER" } }));
        expect(await syncBookingLedger("b-1")).toEqual([]);
        db.booking.findUnique.mockResolvedValueOnce(booking({ payment: { amount: 0, status: "PAID", receiver: null } }));
        expect(await syncBookingLedger("b-1")).toEqual([]);
        expect(db.ledgerEntry.create).not.toHaveBeenCalled();
    });
});

describe("settledRefund", () => {
    it("only counts refunds that were actually sent", () => {
        const payment = { amount: 4000, status: "PAID" as const };
        expect(settledRefund({ refund_amount: 2000, refund_status: "PENDING", payment })).toBe(0);
        expect(settledRefund({ refund_amount: 2000, refund_status: "REFUNDED", payment })).toBe(2000);
        expect(settledRefund({ refund_amount: null, refund_status: null, payment: { amount: 4000, status: "REFUNDED" } })).toBe(4000);
    });
});
