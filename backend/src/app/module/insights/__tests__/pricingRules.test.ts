import { describe, expect, it } from "vitest";
import { confidenceOf, estimateRevenueChange, IPricingInput, nicePrice, priceAdjustments, suggestPrice } from "../pricingRules.js";

const base: IPricingInput = {
    current_price: 2500,
    max_change_percent: 20,
    upcoming_occupancy: 0.6,
    upcoming_slots: 6,
    days_to_next_slot: 3,
    season: "shoulder",
    historical_occupancy: 0.6,
    pace_ratio: 1,
    history_bookings: 80,
};

describe("nicePrice", () => {
    it("rounds to 50 / 10 / 1 taka steps", () => {
        expect(nicePrice(2812)).toBe(2800);
        expect(nicePrice(2830)).toBe(2850);
        expect(nicePrice(453)).toBe(450);
        expect(nicePrice(87.4)).toBe(87);
    });
});

describe("price band rules", () => {
    it("normal demand → keep the price (HOLD), nothing to accept", () => {
        const r = suggestPrice(base);
        expect(r.action).toBe("HOLD");
        expect(r.suggested_price).toBe(2500);
        expect(r.change_percent).toBe(0);
        expect(r.expected_revenue_change_percent).toBe(0);
        expect(r.reasons.at(-1)).toMatch(/keep the current price/);
    });

    it("full slots in peak season with a fast pace → raise, with reasons and a revenue estimate", () => {
        const r = suggestPrice({ ...base, upcoming_occupancy: 0.92, season: "peak", historical_occupancy: 0.85, pace_ratio: 1.4 });
        // +12 (occupancy) +5 (season) +4 (pace) = +21 % → clamped to the +20 % limit (3000)
        expect(r.action).toBe("RAISE");
        expect(r.suggested_price).toBe(3000);
        expect(r.max_allowed).toBe(3000);
        expect(r.change_percent).toBe(20);
        expect(r.expected_revenue_change_percent).toBeGreaterThan(0);
        expect(r.reasons.join(" ")).toMatch(/92% full/);
        expect(r.reasons.at(-1)).toMatch(/limited by your ±20% range/);
        expect(r.reasons_bn.length).toBe(r.reasons.length);
        expect(r.band_low).toBeLessThanOrEqual(r.suggested_price);
        expect(r.band_high).toBe(3000); // band never leaves the owner's limits
    });

    it("empty slots soon, off-season, slow pace → lower, never below the owner's minimum", () => {
        const r = suggestPrice({ ...base, upcoming_occupancy: 0.1, days_to_next_slot: 2, season: "off", historical_occupancy: 0.3, pace_ratio: 0.5, max_change_percent: 10 });
        // −10 −5 −4 = −19 % → clamped to −10 % (2250)
        expect(r.action).toBe("LOWER");
        expect(r.suggested_price).toBe(2250);
        expect(r.min_allowed).toBe(2250);
        expect(r.band_low).toBeGreaterThanOrEqual(2250);
    });

    it("limits are relative to the owner's base price, not the current price", () => {
        const r = suggestPrice({ ...base, current_price: 2900, base_price: 2500, upcoming_occupancy: 0.95, season: "peak", historical_occupancy: 0.9 });
        expect(r.max_allowed).toBe(3000);
        expect(r.suggested_price).toBe(3000);
    });

    it("never suggests a change the revenue model expects to lose money on", () => {
        // off-season + slow pace → −9 %, but the slots are on track to be 60 % full (inelastic) → revenue would drop
        const r = suggestPrice({ ...base, season: "off", historical_occupancy: 0.35, pace_ratio: 0.6 });
        expect(r.adjustments.map((a) => a.factor)).toEqual(["season", "pace"]);
        expect(r.action).toBe("HOLD");
        expect(r.reasons.at(-1)).toMatch(/would not increase the expected revenue/);
    });

    it("explains projected vs booked-so-far occupancy", () => {
        const r = suggestPrice({ ...base, upcoming_occupancy: 0.93, upcoming_booked_share: 0.4 });
        expect(r.reasons[0]).toBe("Upcoming slots are on track to be 93% full (40% booked so far).");
    });

    it("small changes under 3 % are reported as HOLD", () => {
        // weekday +2 % only
        const r = suggestPrice({ ...base, strong_day: { name: "Friday", name_bn: "শুক্রবার", occupancy: 0.9 } });
        expect(r.adjustments.map((a) => a.factor)).toEqual(["weekday"]);
        expect(r.action).toBe("HOLD");
    });

    it("low occupancy far away is only a mild −5 %; no upcoming slots → no occupancy rule", () => {
        expect(priceAdjustments({ ...base, upcoming_occupancy: 0.2, days_to_next_slot: 15 }).find((a) => a.factor === "occupancy")?.percent).toBe(-5);
        expect(priceAdjustments({ ...base, upcoming_occupancy: null, upcoming_slots: 0 }).some((a) => a.factor === "occupancy")).toBe(false);
    });

    it("peak season without history still counts as peak", () => {
        expect(priceAdjustments({ ...base, season: "peak", historical_occupancy: null }).find((a) => a.factor === "season")?.percent).toBe(5);
        expect(priceAdjustments({ ...base, season: "peak", historical_occupancy: 0.5 }).some((a) => a.factor === "season")).toBe(false);
    });
});

describe("revenue estimate & confidence", () => {
    it("full slots react less to a price rise than half-empty ones", () => {
        const full = estimateRevenueChange(0.1, 0.95);
        const half = estimateRevenueChange(0.1, 0.6);
        const empty = estimateRevenueChange(0.1, 0.3);
        expect(full).toBeGreaterThan(half);
        expect(half).toBeGreaterThan(empty);
        expect(empty).toBeLessThan(0);
    });

    it("lowering the price helps a nearly empty schedule", () => {
        expect(estimateRevenueChange(-0.1, 0.2)).toBeGreaterThan(0);
    });

    it("confidence grows with history", () => {
        expect(confidenceOf(5, 3)).toBe("low");
        expect(confidenceOf(20, 1)).toBe("medium");
        expect(confidenceOf(100, 4)).toBe("high");
    });
});
