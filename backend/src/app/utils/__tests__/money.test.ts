import { describe, expect, it } from "vitest";
import { calculateTotal, isFreeAmount, roundMoney, toMinorUnits } from "../money.js";

describe("money helpers", () => {
    it("produces integer Stripe amounts", () => {
        expect(toMinorUnits(19.99)).toBe(1999);
        expect(toMinorUnits(0.1 + 0.2)).toBe(30);
        expect(toMinorUnits(1.005)).toBe(101);
        expect(Number.isInteger(toMinorUnits(333.333))).toBe(true);
    });

    it("rounds totals to 2 decimals", () => {
        expect(calculateTotal(33.33, 3)).toBe(99.99);
        expect(calculateTotal(0.1, 3)).toBe(0.3);
        expect(roundMoney(10.555)).toBe(10.56);
    });

    it("detects free bookings", () => {
        expect(isFreeAmount(0)).toBe(true);
        expect(isFreeAmount(0.001)).toBe(true);
        expect(isFreeAmount(0.01)).toBe(false);
        expect(isFreeAmount(calculateTotal(0, 4))).toBe(true);
    });
});
