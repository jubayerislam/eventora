import { describe, expect, it } from "vitest";
import {
    detectBookingSpam,
    detectManyCancellations,
    detectRepeatedRejections,
    detectSharedIps,
    detectSharedSenderNumbers,
    duplicateTrxSignal,
    isBookingSpam,
    isIgnoredIp,
    maxInWindow,
    maxSeverity,
    shouldReopen,
} from "../riskRules.js";

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = new Date("2026-12-24T06:00:00Z");
const at = (msAgo: number) => new Date(NOW.getTime() - msAgo);

describe("maxInWindow", () => {
    it("finds the densest one-hour window", () => {
        const times = [at(5 * HOUR), at(50 * MIN), at(40 * MIN), at(30 * MIN), at(10 * MIN), at(0)];
        const w = maxInWindow(times, HOUR);
        expect(w.count).toBe(5);
        expect(w.from).toEqual(at(50 * MIN));
    });
    it("an event exactly one window later starts a new window", () => {
        expect(maxInWindow([at(HOUR), at(0)], HOUR).count).toBe(1);
        expect(maxInWindow([], HOUR).count).toBe(0);
    });
});

describe("booking spam (> 5 unpaid bookings in one hour)", () => {
    it("live guard blocks the 6th unpaid booking", () => {
        expect(isBookingSpam(4)).toBe(false);
        expect(isBookingSpam(5)).toBe(true);
    });

    it("scan flags customers with 6+ unpaid bookings in an hour, ignoring paid ones", () => {
        const rows = [
            ...Array.from({ length: 6 }, (_, i) => ({ customer_id: "c1", createdAt: at(i * 5 * MIN), paid: false })),
            ...Array.from({ length: 5 }, (_, i) => ({ customer_id: "c2", createdAt: at(i * 5 * MIN), paid: false })),
            ...Array.from({ length: 4 }, (_, i) => ({ customer_id: "c2", createdAt: at(i * MIN), paid: true })),
            ...Array.from({ length: 8 }, (_, i) => ({ customer_id: "c3", createdAt: at(i * 20 * MIN), paid: false })), // spread out: max 3 per hour
        ];
        const signals = detectBookingSpam(rows);
        expect(signals.map((s) => s.subject_id)).toEqual(["c1"]);
        expect(signals[0]).toMatchObject({ rule: "BOOKING_SPAM", severity: "MEDIUM", dedup_key: "BOOKING_SPAM:c1" });
    });
});

describe("many cancellations", () => {
    const row = (customer: string, cancelled: boolean, daysAgo: number, byCustomer = true) => ({
        customer_id: customer,
        createdAt: at(daysAgo * DAY),
        cancelled,
        cancelled_at: cancelled ? at(daysAgo * DAY - HOUR) : null,
        by_customer: byCustomer,
    });

    it("needs at least 5 cancellations AND at least half of the bookings in 30 days", () => {
        const rows = [
            ...Array.from({ length: 5 }, (_, i) => row("a", true, i + 1)),
            row("a", false, 2),
            // b: 5 cancellations but 10 kept bookings → ratio 1/3
            ...Array.from({ length: 5 }, (_, i) => row("b", true, i + 1)),
            ...Array.from({ length: 10 }, (_, i) => row("b", false, i + 1)),
            // c: 4 cancellations only
            ...Array.from({ length: 4 }, (_, i) => row("c", true, i + 1)),
            // d: 6 cancellations, but 40+ days ago
            ...Array.from({ length: 6 }, (_, i) => row("d", true, 40 + i)),
        ];
        const signals = detectManyCancellations(rows, NOW);
        expect(signals.map((s) => s.subject_id)).toEqual(["a"]);
        expect(signals[0]!.details).toMatchObject({ bookings: 6, cancelled: 5, cancelled_by_customer: 5 });
        expect(signals[0]!.severity).toBe("MEDIUM");
    });

    it("10+ cancellations is HIGH and counts expired holds separately", () => {
        const rows = Array.from({ length: 10 }, (_, i) => row("x", true, 1 + i, i % 2 === 0));
        const [s] = detectManyCancellations(rows, NOW);
        expect(s!.severity).toBe("HIGH");
        expect(s!.details).toMatchObject({ cancelled_by_customer: 5, expired_unpaid: 5 });
    });
});

describe("repeated rejections", () => {
    it("3 rejected TrxIDs in the last 24 h → HIGH flag with the automatic pause noted", () => {
        const rows = [
            { customer_id: "c1", verified_at: at(HOUR) },
            { customer_id: "c1", verified_at: at(5 * HOUR) },
            { customer_id: "c1", verified_at: at(20 * HOUR) },
            { customer_id: "c2", verified_at: at(HOUR) },
            { customer_id: "c2", verified_at: at(2 * HOUR) },
            { customer_id: "c2", verified_at: at(30 * HOUR) }, // older than 24 h
        ];
        const signals = detectRepeatedRejections(rows, NOW);
        expect(signals).toHaveLength(1);
        expect(signals[0]).toMatchObject({ subject_id: "c1", severity: "HIGH", auto_action: expect.stringMatching(/paused/) });
    });
});

describe("duplicate TrxID", () => {
    it("is HIGH when another customer reuses the TrxID, MEDIUM for a repeat by the same customer", () => {
        const base = { method: "BKASH", trx_id: "9AB7C6D5E4", booking_id: "b2", customer_id: "c2", first_booking_id: "b1", at: NOW };
        const other = duplicateTrxSignal({ ...base, first_customer_id: "c1" });
        expect(other).toMatchObject({ severity: "HIGH", dedup_key: "DUPLICATE_TRX:BKASH:9AB7C6D5E4", customer_ids: ["c2", "c1"] });
        const same = duplicateTrxSignal({ ...base, first_customer_id: "c2" });
        expect(same).toMatchObject({ severity: "MEDIUM", customer_ids: ["c2"] });
    });
});

describe("shared sender number", () => {
    it("flags a number used by 3+ different customer accounts", () => {
        const rows = [
            { sender_number: "01711111111", customer_id: "a", createdAt: at(DAY) },
            { sender_number: "01711111111", customer_id: "b", createdAt: at(2 * DAY) },
            { sender_number: "01711111111", customer_id: "c", createdAt: at(3 * DAY) },
            { sender_number: "01711111111", customer_id: "c", createdAt: at(4 * DAY) },
            { sender_number: "01822222222", customer_id: "a", createdAt: at(DAY) },
            { sender_number: "01822222222", customer_id: "a", createdAt: at(2 * DAY) },
            { sender_number: "01822222222", customer_id: "b", createdAt: at(DAY) },
        ];
        const signals = detectSharedSenderNumbers(rows);
        expect(signals).toHaveLength(1);
        expect(signals[0]).toMatchObject({ subject_id: "01711111111", severity: "MEDIUM", details: { accounts: 3, submissions: 4 } });
        expect(signals[0]!.evidence_at).toEqual(at(DAY));
    });
});

describe("shared IP", () => {
    it("groups customer accounts per IP and ignores loopback addresses", () => {
        const rows = [
            { ip: "103.4.5.6", customer_id: "a", createdAt: at(DAY) },
            { ip: "103.4.5.6", customer_id: "b", createdAt: at(DAY) },
            { ip: "103.4.5.6", customer_id: "c", createdAt: at(DAY) },
            { ip: "::1", customer_id: "a", createdAt: at(DAY) },
            { ip: "::1", customer_id: "b", createdAt: at(DAY) },
            { ip: "127.0.0.1", customer_id: "c", createdAt: at(DAY) },
            { ip: null, customer_id: "d", createdAt: at(DAY) },
        ];
        const signals = detectSharedIps(rows);
        expect(signals.map((s) => s.subject_id)).toEqual(["103.4.5.6"]);
        expect(signals[0]!.severity).toBe("LOW");
        expect(isIgnoredIp("127.0.0.5")).toBe(true);
        expect(isIgnoredIp("10.0.0.1")).toBe(false);
    });
});

describe("flag lifecycle helpers", () => {
    it("a reviewed flag is only re-opened by newer evidence", () => {
        const reviewed = at(HOUR);
        expect(shouldReopen({ evidence_at: at(2 * HOUR) }, reviewed)).toBe(false);
        expect(shouldReopen({ evidence_at: at(0) }, reviewed)).toBe(true);
        expect(shouldReopen({ evidence_at: at(0) }, null)).toBe(true);
    });
    it("merged flags keep the highest severity", () => {
        expect(maxSeverity("LOW", "HIGH")).toBe("HIGH");
        expect(maxSeverity("HIGH", "MEDIUM")).toBe("HIGH");
    });
});
