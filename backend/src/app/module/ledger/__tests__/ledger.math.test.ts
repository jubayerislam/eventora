import { describe, expect, it } from "vitest";
import {
    availableForPayout,
    commissionDue,
    commissionOf,
    commissionPaymentDelta,
    payoutDelta,
    refundAmounts,
    saleAmounts,
    sumBalance,
} from "../ledger.math.js";

describe("commission", () => {
    it("is a rounded percentage of the gross, clamped to 0..100 %", () => {
        expect(commissionOf(1000, 10)).toBe(100);
        expect(commissionOf(333.33, 7.5)).toBe(25);
        expect(commissionOf(1000, 0)).toBe(0);
        expect(commissionOf(1000, 150)).toBe(1000);
        expect(commissionOf(1000, -5)).toBe(0);
    });
});

describe("sale", () => {
    it("PLATFORM receiver: the owner is owed the net", () => {
        expect(saleAmounts(4000, 10, "PLATFORM")).toEqual({ gross: 4000, commission: 400, net: 3600, balance_delta: 3600 });
    });

    it("OWNER receiver: the owner owes the commission", () => {
        expect(saleAmounts(4000, 10, "OWNER")).toEqual({ gross: 4000, commission: 400, net: 3600, balance_delta: -400 });
    });

    it("no commission (single-business mode)", () => {
        expect(saleAmounts(2500, 0, "PLATFORM")).toEqual({ gross: 2500, commission: 0, net: 2500, balance_delta: 2500 });
        expect(saleAmounts(2500, 0, "OWNER").balance_delta).toBe(0);
    });
});

describe("refund", () => {
    const sale = saleAmounts(4000, 10, "PLATFORM");

    it("full refund reverses the whole sale (PLATFORM)", () => {
        const r = refundAmounts(sale, 4000, "PLATFORM");
        expect(r).toEqual({ gross: -4000, commission: -400, net: -3600, balance_delta: -3600 });
        expect(sumBalance([sale.balance_delta, r.balance_delta])).toBe(0);
    });

    it("partial refund reverses the commission proportionally (PLATFORM)", () => {
        const r = refundAmounts(sale, 2000, "PLATFORM");
        expect(r).toEqual({ gross: -2000, commission: -200, net: -1800, balance_delta: -1800 });
        // platform keeps 2000: 200 commission, 1800 for the owner
        expect(sumBalance([sale.balance_delta, r.balance_delta])).toBe(1800);
    });

    it("OWNER receiver: a refund gives the commission back to the owner", () => {
        const ownerSale = saleAmounts(4000, 10, "OWNER");
        const full = refundAmounts(ownerSale, 4000, "OWNER");
        expect(full.balance_delta).toBe(400);
        expect(sumBalance([ownerSale.balance_delta, full.balance_delta])).toBe(0);

        const half = refundAmounts(ownerSale, 1000, "OWNER");
        expect(half).toEqual({ gross: -1000, commission: -100, net: -900, balance_delta: 100 });
        expect(sumBalance([ownerSale.balance_delta, half.balance_delta])).toBe(-300);
    });

    it("caps the refund at the sale and ignores free sales", () => {
        expect(refundAmounts(sale, 9999, "PLATFORM").gross).toBe(-4000);
        expect(refundAmounts({ gross: 0, commission: 0 }, 100, "PLATFORM")).toEqual({ gross: 0, commission: 0, net: 0, balance_delta: 0 });
    });

    it("rounds awkward splits to 2 decimals and stays consistent", () => {
        const odd = saleAmounts(999.99, 12.5, "PLATFORM");
        expect(odd).toEqual({ gross: 999.99, commission: 125, net: 874.99, balance_delta: 874.99 });
        const r = refundAmounts(odd, 333.33, "PLATFORM");
        expect(r.commission).toBe(-41.67);
        expect(r.net).toBe(-291.66);
        expect(r.gross).toBeCloseTo(r.commission + r.net, 10);
    });
});

describe("payouts and balance", () => {
    it("payout lowers, commission payment raises the balance", () => {
        expect(payoutDelta(1500)).toBe(-1500);
        expect(payoutDelta(-1500)).toBe(-1500);
        expect(commissionPaymentDelta(400)).toBe(400);
    });

    it("PLATFORM flow: sales - refund - payout", () => {
        const s1 = saleAmounts(4000, 10, "PLATFORM");
        const s2 = saleAmounts(1000, 10, "PLATFORM");
        const r = refundAmounts(s2, 1000, "PLATFORM");
        const balance = sumBalance([s1.balance_delta, s2.balance_delta, r.balance_delta, payoutDelta(2000)]);
        expect(balance).toBe(1600);
        expect(availableForPayout(balance, 1000)).toBe(600);
        expect(availableForPayout(balance, 5000)).toBe(0);
        expect(commissionDue(balance, 0)).toBe(0);
    });

    it("OWNER flow: commission accrues and is paid off", () => {
        const s = saleAmounts(5000, 10, "OWNER");
        expect(commissionDue(s.balance_delta, 0)).toBe(500);
        expect(commissionDue(s.balance_delta, 200)).toBe(300);
        expect(sumBalance([s.balance_delta, commissionPaymentDelta(500)])).toBe(0);
        expect(availableForPayout(s.balance_delta, 0)).toBe(0);
    });
});
