import { describe, expect, it } from "vitest";
import { buildMonthlySeries } from "../monthlySeries.js";

describe("buildMonthlySeries", () => {
    const now = new Date(Date.UTC(2026, 11, 23)); // Dec 2026

    it("returns N zero-filled months, oldest first", () => {
        const series = buildMonthlySeries([], 6, now);
        expect(series.map((p) => p.month)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
        expect(series.every((p) => p.revenue === 0)).toBe(true);
        expect(series[0]?.label).toBe("Jul 2026");
    });

    it("never merges the same month of different years", () => {
        const series = buildMonthlySeries(
            [
                { createdAt: new Date(Date.UTC(2025, 11, 5)), amount: 1000 },
                { createdAt: new Date(Date.UTC(2026, 11, 5)), amount: 10.5 },
                { createdAt: new Date(Date.UTC(2026, 11, 20)), amount: 4.5 },
            ],
            6,
            now,
        );
        expect(series.at(-1)).toEqual({ month: "2026-12", label: "Dec 2026", revenue: 15 });
        expect(series.reduce((sum, p) => sum + p.revenue, 0)).toBe(15);
    });
});
