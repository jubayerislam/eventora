import { describe, expect, it } from "vitest";
import { calculateRefund, describePolicy, REFUND_POLICY_TIERS } from "../refundPolicy.js";
import { CancellationPolicy, Role } from "../../../generated/prisma/enums.js";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-12-24T06:00:00.000Z");
const startIn = (hours: number) => new Date(now.getTime() + hours * HOUR);

const customer = (policy: CancellationPolicy, hours: number, paidAmount = 5000) =>
    calculateRefund({ paidAmount, policy, slotStartAt: startIn(hours), cancelledBy: Role.CUSTOMER, now });

describe("A6 refund policy engine", () => {
    it("MODERATE: >=48h 100%, 24-48h 50%, <24h 0%", () => {
        expect(customer(CancellationPolicy.MODERATE, 72)).toMatchObject({ percent: 100, amount: 5000, tier: "EARLY" });
        expect(customer(CancellationPolicy.MODERATE, 48)).toMatchObject({ percent: 100, tier: "EARLY" });
        expect(customer(CancellationPolicy.MODERATE, 47.9)).toMatchObject({ percent: 50, amount: 2500, tier: "MIDDLE" });
        expect(customer(CancellationPolicy.MODERATE, 24)).toMatchObject({ percent: 50, tier: "MIDDLE" });
        expect(customer(CancellationPolicy.MODERATE, 23.9)).toMatchObject({ percent: 0, amount: 0, tier: "LATE" });
    });

    it("FLEXIBLE and STRICT follow the spec table", () => {
        expect([72, 30, 5].map((h) => customer(CancellationPolicy.FLEXIBLE, h).percent)).toEqual([100, 100, 50]);
        expect([72, 30, 5].map((h) => customer(CancellationPolicy.STRICT, h).percent)).toEqual([50, 0, 0]);
        expect(REFUND_POLICY_TIERS.STRICT).toEqual([50, 0, 0]);
    });

    it("owner / admin / system cancellations always refund 100%", () => {
        for (const cancelledBy of [Role.OWNER, Role.ADMIN, "SYSTEM"] as const) {
            expect(
                calculateRefund({ paidAmount: 1250, policy: CancellationPolicy.STRICT, slotStartAt: startIn(1), cancelledBy, now }),
            ).toMatchObject({ percent: 100, amount: 1250, tier: "NOT_CUSTOMER" });
        }
    });

    it("customer gets nothing once the activity started", () => {
        expect(customer(CancellationPolicy.FLEXIBLE, -0.5)).toMatchObject({ percent: 0, amount: 0, tier: "STARTED" });
    });

    it("unpaid bookings refund 0 and amounts are rounded to 2 decimals", () => {
        expect(customer(CancellationPolicy.FLEXIBLE, 72, 0)).toMatchObject({ percent: 100, amount: 0 });
        expect(customer(CancellationPolicy.MODERATE, 30, 333.33)).toMatchObject({ amount: 166.67 });
        expect(customer(CancellationPolicy.MODERATE, 30, -10).amount).toBe(0);
    });

    it("reports hours before start and describes the policy", () => {
        expect(customer(CancellationPolicy.MODERATE, 30).hoursBeforeStart).toBe(30);
        expect(describePolicy(CancellationPolicy.MODERATE).map((t) => t.percent)).toEqual([100, 50, 0]);
    });
});
