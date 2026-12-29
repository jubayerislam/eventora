import { describe, expect, it } from "vitest";
import {
    buildPickupCurve,
    buildWeeklySeries,
    busiestPattern,
    dataQualityOf,
    dhakaWeekStart,
    forecastWeekly,
    IWeekPoint,
    occupancyOf,
    projectedOccupancy,
    seasonalIndices,
    seasonOfMonth,
    weekdayProfile,
    weekKey,
} from "../forecastMath.js";

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
// Thursday 24 Dec 2026, 12:00 Dhaka (06:00 UTC)
const NOW = new Date("2026-12-24T06:00:00Z");

/** `weeks` complete weeks before NOW's week with the given counts (oldest first). */
const weeksOf = (counts: number[]): IWeekPoint[] => {
    const current = dhakaWeekStart(NOW).getTime();
    return counts.map((bookings, i) => {
        const start = new Date(current - (counts.length - i) * WEEK);
        return { week_start: weekKey(start), start, bookings, seats: bookings * 2 };
    });
};

describe("Dhaka week helpers", () => {
    it("weeks start on Monday 00:00 Asia/Dhaka", () => {
        const start = dhakaWeekStart(NOW);
        expect(start.toISOString()).toBe("2026-12-20T18:00:00.000Z"); // Mon 21 Dec 00:00 +06
        expect(weekKey(start)).toBe("2026-12-21");
        // Sunday 23:30 Dhaka still belongs to the previous week
        expect(weekKey(dhakaWeekStart(new Date("2026-12-20T17:30:00Z")))).toBe("2026-12-14");
    });

    it("seasons follow Cox's Bazar: Nov–Mar peak, Jun–Sep off", () => {
        expect(seasonOfMonth(11)).toBe("peak");
        expect(seasonOfMonth(0)).toBe("peak");
        expect(seasonOfMonth(2)).toBe("peak");
        expect(seasonOfMonth(6)).toBe("off");
        expect(seasonOfMonth(3)).toBe("shoulder");
        expect(seasonOfMonth(9)).toBe("shoulder");
    });
});

describe("buildWeeklySeries", () => {
    it("buckets bookings into zero-filled complete weeks and keeps the current week apart", () => {
        const currentStart = dhakaWeekStart(NOW).getTime();
        const rows = [
            { at: new Date(currentStart - WEEK + DAY), seats: 2 }, // last week
            { at: new Date(currentStart - WEEK + 2 * DAY), seats: 3 }, // last week
            { at: new Date(currentStart - 3 * WEEK), seats: 1 }, // 3 weeks ago
            { at: new Date(currentStart + DAY), seats: 4 }, // this week
            { at: new Date(currentStart - 20 * WEEK), seats: 9 }, // outside the window
        ];
        const { series, current } = buildWeeklySeries(rows, 4, NOW);
        expect(series.map((p) => p.bookings)).toEqual([0, 1, 0, 2]);
        expect(series[3]!.seats).toBe(5);
        expect(current).toMatchObject({ bookings: 1, seats: 4 });
    });
});

describe("seasonalIndices", () => {
    it("uses the prior (peak 1.25 / off 0.75) without history", () => {
        const s = seasonalIndices([]);
        expect(s[11]).toBe(1.25);
        expect(s[6]).toBe(0.75);
        expect(s[4]).toBe(1);
    });

    it("learns from a full year of data: high months get a higher index", () => {
        // 52 weeks ending before NOW: Dec–Mar busy (20/week), Jun–Sep quiet (4/week), rest 10
        const counts = weeksOf(new Array(52).fill(0)).map((p) => {
            const m = new Date(p.start.getTime() + 3 * DAY + 6 * 3600 * 1000).getUTCMonth();
            return m >= 10 || m <= 2 ? 20 : m >= 5 && m <= 8 ? 4 : 10;
        });
        const s = seasonalIndices(weeksOf(counts));
        expect(s[0]!).toBeGreaterThan(1.3);
        expect(s[7]!).toBeLessThan(0.6);
        expect(s[0]!).toBeGreaterThan(s[4]!);
    });
});

describe("forecastWeekly", () => {
    it("flat history → forecast near the level with a range around it", () => {
        const history = weeksOf(new Array(20).fill(10));
        const f = forecastWeekly(history, NOW, { horizon: 4 });
        expect(f.points).toHaveLength(4);
        expect(f.points[0]!.week_start).toBe("2026-12-21");
        for (const p of f.points) {
            expect(p.low).toBeLessThanOrEqual(p.expected);
            expect(p.high).toBeGreaterThanOrEqual(p.expected);
            // December/January (peak) slightly above the deseasonalised level, shrunk towards the data
            expect(p.expected).toBeGreaterThan(8);
            expect(p.expected).toBeLessThan(14);
        }
        expect(f.data_quality).toBe("fair");
    });

    it("the range widens further ahead and the trend is damped", () => {
        const history = weeksOf([4, 5, 6, 5, 6, 7, 8, 7, 9, 10, 9, 11, 12, 11, 13, 14]);
        const f = forecastWeekly(history, NOW, { horizon: 4 });
        const widths = f.points.map((p) => p.high - p.low);
        expect(widths[3]!).toBeGreaterThanOrEqual(widths[0]!);
        expect(f.trend).toBeGreaterThan(0);
        // damped: growth from week 3 to 4 is smaller than from week 1 to 2 (same season)
        const deseason = f.points.map((p) => p.expected / p.seasonal_index);
        expect(deseason[3]! - deseason[2]!).toBeLessThan(deseason[1]! - deseason[0]! + 1e-9);
    });

    it("never forecasts negative bookings and respects bookings already made this week", () => {
        const history = weeksOf([10, 8, 6, 4, 2, 1, 0, 0]);
        const f = forecastWeekly(history, NOW, { horizon: 4, currentSoFar: 3 });
        for (const p of f.points) expect(p.low).toBeGreaterThanOrEqual(0);
        expect(f.points[0]!.expected).toBeGreaterThanOrEqual(3);
        expect(f.points[0]!.low).toBeGreaterThanOrEqual(3);
    });

    it("leading empty weeks are not history; no bookings → insufficient", () => {
        expect(forecastWeekly(weeksOf(new Array(10).fill(0)), NOW).data_quality).toBe("insufficient");
        const f = forecastWeekly(weeksOf([0, 0, 0, 0, 0, 5, 6, 5]), NOW);
        expect(f.weeks_of_history).toBe(3);
    });

    it("data quality depends on weeks and bookings", () => {
        expect(dataQualityOf(2, 100)).toBe("insufficient");
        expect(dataQualityOf(8, 40)).toBe("weak");
        expect(dataQualityOf(20, 200)).toBe("fair");
        expect(dataQualityOf(52, 500)).toBe("good");
    });
});

describe("occupancy helpers", () => {
    // Friday 25 Dec 2026 07:00 Dhaka = 01:00 UTC; Monday 21 Dec 17:00 Dhaka = 11:00 UTC
    const fri = (week: number) => new Date(Date.UTC(2026, 11, 25 - 7 * week, 1));
    const mon = (week: number) => new Date(Date.UTC(2026, 11, 21 - 7 * week, 11));

    it("occupancy = booked / capacity (booked capped at capacity)", () => {
        expect(occupancyOf([{ start_at: NOW, capacity: 10, booked: 5 }, { start_at: NOW, capacity: 10, booked: 12 }])).toBe(0.75);
        expect(occupancyOf([])).toBeNull();
    });

    it("weekday profile is Monday first and the busiest pattern needs at least 2 slots", () => {
        const slots = [
            { start_at: fri(1), capacity: 10, booked: 10 },
            { start_at: fri(2), capacity: 10, booked: 9 },
            { start_at: mon(1), capacity: 10, booked: 3 },
            { start_at: mon(2), capacity: 10, booked: 2 },
            { start_at: new Date(Date.UTC(2026, 11, 23, 1)), capacity: 10, booked: 10 }, // single Wednesday slot
        ];
        const profile = weekdayProfile(slots);
        expect(profile[0]!.label).toBe("Mon");
        expect(profile[4]).toMatchObject({ label: "Fri", slots: 2, occupancy: 0.95 });
        expect(busiestPattern(slots)).toEqual({ dow: 5, day_part: "morning", slots: 2, occupancy: 0.95 });
    });
});

describe("booking pickup", () => {
    it("learns how far ahead seats are booked and projects the final occupancy", () => {
        // 40 past seats: half booked 10 days ahead, half 1 day ahead
        const rows = Array.from({ length: 20 }, (_, i) => [
            { createdAt: new Date(NOW.getTime() - (30 + i) * DAY), slotStart: new Date(NOW.getTime() - (20 + i) * DAY), seats: 1 },
            { createdAt: new Date(NOW.getTime() - (21 + i) * DAY), slotStart: new Date(NOW.getTime() - (20 + i) * DAY), seats: 1 },
        ]).flat();
        const curve = buildPickupCurve(rows, NOW);
        expect(curve(0)).toBe(1);
        expect(curve(5)).toBe(0.5);
        expect(curve(12)).toBe(0);
        // a slot 5 days away with 4 of 10 seats booked usually ends at 8 of 10
        expect(projectedOccupancy([{ start_at: new Date(NOW.getTime() + 5 * DAY), capacity: 10, booked: 4 }], curve, NOW)).toBe(0.8);
        // capped at capacity, and never divides by less than 10 %
        expect(projectedOccupancy([{ start_at: new Date(NOW.getTime() + 12 * DAY), capacity: 10, booked: 3 }], curve, NOW)).toBe(1);
    });

    it("uses a default curve with little history", () => {
        const curve = buildPickupCurve([], NOW);
        expect(curve(0)).toBe(1);
        expect(curve(7)).toBeCloseTo(0.55);
        expect(curve(20)).toBe(0.1);
    });
});
