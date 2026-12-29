import { describe, expect, it } from "vitest";
import {
    dhakaDateKey,
    dhakaLocalToUtc,
    dhakaWeekday,
    generateRecurringSlots,
    planCapacityChange,
    SlotGenerationError,
    slotSeatGuard,
    slotUnavailableReason,
} from "../slotSchedule.js";

const NOW = new Date("2026-12-24T00:00:00Z"); // 06:00 on Thu 24 Dec in Asia/Dhaka

describe("Asia/Dhaka conversion", () => {
    it("converts local wall time to UTC (+06:00, no DST)", () => {
        expect(dhakaLocalToUtc("2026-12-27", "06:00").toISOString()).toBe("2026-12-27T00:00:00.000Z");
        expect(dhakaLocalToUtc("2026-12-27", "00:30").toISOString()).toBe("2026-12-26T18:30:00.000Z");
        expect(dhakaLocalToUtc("2026-07-01", "16:30").toISOString()).toBe("2026-07-01T10:30:00.000Z");
    });

    it("rejects invalid dates and times", () => {
        expect(() => dhakaLocalToUtc("2026-02-30", "06:00")).toThrow(RangeError);
        expect(() => dhakaLocalToUtc("2026-12-27", "24:00")).toThrow(RangeError);
    });

    it("weekday and date key use the local day, not the UTC day", () => {
        const early = dhakaLocalToUtc("2026-12-27", "02:00"); // Sunday 02:00 local = Saturday 20:00 UTC
        expect(early.getUTCDay()).toBe(6);
        expect(dhakaWeekday(early)).toBe(0);
        expect(dhakaDateKey(early)).toBe("2026-12-27");
    });
});

describe("generateRecurringSlots", () => {
    const base = {
        start_date: "2026-12-27", // Sunday
        end_date: "2027-01-02", // Saturday
        days_of_week: [0, 1, 2, 3, 4, 5, 6],
        times: ["06:00", "16:30"],
        duration_minutes: 90,
    };

    it("creates one slot per day and time, in UTC, with the duration applied", () => {
        const { slots, skippedDuplicates, skippedPast } = generateRecurringSlots(base, { now: NOW });
        expect(slots).toHaveLength(14);
        expect(skippedDuplicates).toBe(0);
        expect(skippedPast).toBe(0);
        expect(slots[0]!.start_at.toISOString()).toBe("2026-12-27T00:00:00.000Z");
        expect(slots[0]!.end_at.toISOString()).toBe("2026-12-27T01:30:00.000Z");
        expect(slots[1]!.start_at.toISOString()).toBe("2026-12-27T10:30:00.000Z");
        expect(slots[13]!.start_at.toISOString()).toBe("2027-01-02T10:30:00.000Z");
    });

    it("filters by local weekday", () => {
        const { slots } = generateRecurringSlots({ ...base, days_of_week: [5, 6], times: ["06:00"] }, { now: NOW });
        // Fri 1 Jan and Sat 2 Jan
        expect(slots.map((s) => dhakaDateKey(s.start_at))).toEqual(["2027-01-01", "2027-01-02"]);
        expect(slots.every((s) => [5, 6].includes(dhakaWeekday(s.start_at)))).toBe(true);
    });

    it("uses the local weekday for early-morning times that fall on the previous UTC day", () => {
        const { slots } = generateRecurringSlots({ ...base, days_of_week: [0], times: ["01:00"] }, { now: NOW });
        expect(slots).toHaveLength(1);
        expect(slots[0]!.start_at.toISOString()).toBe("2026-12-26T19:00:00.000Z");
        expect(dhakaWeekday(slots[0]!.start_at)).toBe(0);
    });

    it("skips existing starts and duplicate times", () => {
        const existing = [dhakaLocalToUtc("2026-12-27", "06:00").getTime(), dhakaLocalToUtc("2026-12-28", "16:30").getTime()];
        const { slots, skippedDuplicates } = generateRecurringSlots(
            { ...base, times: ["06:00", "16:30", "06:00"] },
            { now: NOW, existingStarts: existing },
        );
        expect(slots).toHaveLength(12);
        expect(skippedDuplicates).toBe(2);
        const starts = new Set(slots.map((s) => s.start_at.getTime()));
        expect(starts.size).toBe(slots.length);
        for (const e of existing) expect(starts.has(e)).toBe(false);
    });

    it("skips slots in the past", () => {
        const { slots, skippedPast } = generateRecurringSlots(
            { ...base, start_date: "2026-12-23", end_date: "2026-12-24", times: ["05:00", "09:00"] },
            { now: NOW },
        );
        // 23 Dec both times and 24 Dec 05:00 are before 24 Dec 06:00 local
        expect(skippedPast).toBe(3);
        expect(slots.map((s) => s.start_at.toISOString())).toEqual(["2026-12-24T03:00:00.000Z"]);
    });

    it("enforces the per-request cap", () => {
        const big = { ...base, end_date: "2027-03-31", times: ["06:00", "09:00", "12:00", "16:30"] };
        expect(() => generateRecurringSlots(big, { now: NOW })).toThrow(SlotGenerationError);
        expect(generateRecurringSlots({ ...base, times: ["06:00"] }, { now: NOW, max: 7 }).slots).toHaveLength(7);
        expect(() => generateRecurringSlots({ ...base, times: ["06:00"] }, { now: NOW, max: 6 })).toThrow(/more than 6/);
    });

    it("validates the input", () => {
        expect(() => generateRecurringSlots({ ...base, end_date: "2026-12-01" }, { now: NOW })).toThrow(SlotGenerationError);
        expect(() => generateRecurringSlots({ ...base, days_of_week: [] }, { now: NOW })).toThrow(SlotGenerationError);
        expect(() => generateRecurringSlots({ ...base, days_of_week: [7] }, { now: NOW })).toThrow(SlotGenerationError);
        expect(() => generateRecurringSlots({ ...base, times: ["6am"] }, { now: NOW })).toThrow(SlotGenerationError);
        expect(() => generateRecurringSlots({ ...base, duration_minutes: 0 }, { now: NOW })).toThrow(SlotGenerationError);
    });
});

describe("slot seat guard", () => {
    const future = new Date(NOW.getTime() + 3600_000);
    const slot = { capacity: 10, remaining_seats: 3, status: "OPEN" as const, start_at: future };

    it("allows booking while seats remain", () => {
        expect(slotUnavailableReason(slot, 3, NOW)).toBeNull();
    });

    it("rejects overbooking, sold-out, cancelled and started slots", () => {
        expect(slotUnavailableReason(slot, 4, NOW)).toBe("not_enough_seats");
        expect(slotUnavailableReason({ ...slot, remaining_seats: 0 }, 1, NOW)).toBe("sold_out");
        expect(slotUnavailableReason({ ...slot, status: "CANCELLED" }, 1, NOW)).toBe("cancelled");
        expect(slotUnavailableReason({ ...slot, start_at: NOW }, 1, NOW)).toBe("started");
    });

    it("builds the atomic updateMany guard", () => {
        expect(slotSeatGuard("s1", 2, NOW)).toEqual({
            id: "s1",
            status: "OPEN",
            start_at: { gt: NOW },
            remaining_seats: { gte: 2 },
        });
    });

    it("never lets capacity drop below booked seats", () => {
        expect(planCapacityChange(slot, 12)).toEqual({ ok: true, capacity: 12, remaining_seats: 5 });
        expect(planCapacityChange(slot, 7)).toEqual({ ok: true, capacity: 7, remaining_seats: 0 });
        expect(planCapacityChange(slot, 6)).toEqual({ ok: false, booked: 7 });
    });
});
