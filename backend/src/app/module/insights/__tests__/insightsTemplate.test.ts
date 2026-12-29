import { describe, expect, it } from "vitest";
import { buildSummaryText, changePercent, ISummaryNumbers, parseQuestion } from "../insightsTemplate.js";

const numbers: ISummaryNumbers = {
    period_days: 7,
    bookings: 18,
    bookings_prev: 15,
    seats: 40,
    revenue: 45000,
    revenue_prev: 38000,
    cancellations: 4,
    cancellation_rate: 4 / 18,
    top_events: [{ title: "Sunrise Surf Session", bookings: 9, revenue: 22500 }],
    busiest: { dow: 5, day_part: "morning", occupancy: 0.95, slots: 6 },
    upcoming_occupancy: 0.2,
    upcoming_slots: 5,
    avg_rating: 4.6,
    reviews: 3,
    low_reviews: 1,
    forecast: { expected: 62.4, low: 48, high: 77, weeks: 4, season: "peak" },
    data_quality: "good",
    pricing: { open: 2, top: { title: "Sunrise Surf Session", current: 2500, suggested: 2800, revenue_change: 12 } },
};

describe("buildSummaryText", () => {
    it("writes 5–7 lines from the numbers in English and Bangla", () => {
        const t = buildSummaryText(numbers);
        expect(t.lines_en.length).toBeGreaterThanOrEqual(5);
        expect(t.lines_en.length).toBeLessThanOrEqual(7);
        expect(t.lines_bn.length).toBe(t.lines_en.length);
        expect(t.lines_en[0]).toBe("18 bookings (40 seats) in the last 7 days (+20% vs the 7 days before), ৳45,000 paid revenue.");
        expect(t.lines_bn[0]).toContain("১৮টি বুকিং");
        expect(t.lines_en.join(" ")).toMatch(/Friday morning slots are almost always full \(95%\)/);
        expect(t.lines_en.join(" ")).toMatch(/Cancellation rate is high: 22%/);
        expect(t.lines_en.join(" ")).toMatch(/about 62 bookings expected \(range 48–77/);
        expect(t.lines_en.join(" ")).toMatch(/৳2,500 → ৳2,800/);
    });

    it("turns the findings into suggestions", () => {
        const s = buildSummaryText(numbers).suggestions.map((x) => x.en).join(" ");
        expect(s).toMatch(/Add another Friday morning slot/);
        expect(s).toMatch(/why guests cancel/);
        expect(s).toMatch(/low-rated reviews/);
        expect(s).toMatch(/only 20% booked/);
        expect(s).toMatch(/price suggestions/);
    });

    it("handles a quiet week without inventing numbers", () => {
        const t = buildSummaryText({
            ...numbers,
            bookings: 0,
            bookings_prev: 0,
            seats: 0,
            revenue: 0,
            cancellations: 0,
            cancellation_rate: null,
            top_events: [],
            busiest: null,
            reviews: 0,
            low_reviews: 0,
            data_quality: "insufficient",
            pricing: { open: 0, top: null },
        });
        expect(t.lines_en).toEqual(["No new bookings in the last 7 days."]);
    });

    it("percent change is null without a previous value", () => {
        expect(changePercent(5, 0)).toBeNull();
        expect(changePercent(12, 10)).toBe(20);
        expect(changePercent(5, 10)).toBe(-50);
    });
});

describe("parseQuestion", () => {
    it.each([
        ["Which event earned the most last month?", "top_revenue_event", "last_month"],
        ["গত মাসে কোন ইভেন্টে সবচেয়ে বেশি আয়?", "top_revenue_event", "last_month"],
        ["How many bookings this week?", "bookings_total", "this_week"],
        ["What is my cancellation rate this month?", "cancellation_rate", "this_month"],
        ["Which day is the busiest?", "busiest_day", "last_30_days"],
        ["What is the forecast for the next 4 weeks?", "forecast", "last_30_days"],
        ["Most popular event last week", "top_booked_event", "last_week"],
        ["total revenue this year", "revenue_total", "this_year"],
        ["should I change my price?", "pricing", "last_30_days"],
        ["average rating?", "rating", "last_30_days"],
        ["hello", "help", "last_30_days"],
    ])("%s → %s", (question, intent, period) => {
        expect(parseQuestion(question)).toEqual({ intent, period });
    });
});
