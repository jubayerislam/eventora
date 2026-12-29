import { describe, expect, it } from "vitest";
import { BookingStatus, PaymentStatus, SlotStatus } from "../../../generated/prisma/enums.js";
import {
    CHECK_IN_OPENS_BEFORE_MS,
    TICKET_ALPHABET,
    deriveTicketSecret,
    evaluateCheckIn,
    evaluateNoShow,
    formatTicketToken,
    generateTicketCode,
    isTicketEligible,
    normalizeTicketInput,
    signTicketToken,
    verifyTicketToken,
    type ICheckInBookingState,
} from "../ticket.js";

const SECRET = "test-ticket-secret";
const HOUR = 60 * 60 * 1000;

describe("ticket token", () => {
    it("generates random 12-char Crockford base32 codes", () => {
        const codes = new Set(Array.from({ length: 200 }, generateTicketCode));
        expect(codes.size).toBe(200);
        for (const code of codes) {
            expect(code).toHaveLength(12);
            for (const ch of code) expect(TICKET_ALPHABET).toContain(ch);
        }
    });

    it("signs and verifies a token", () => {
        const code = generateTicketCode();
        const token = signTicketToken(code, SECRET);
        expect(token).toMatch(/^CW[0-9A-HJKMNP-TV-Z]{24}$/);
        expect(verifyTicketToken(token, SECRET)).toEqual({ valid: true, code });
        // deterministic
        expect(signTicketToken(code, SECRET)).toBe(token);
    });

    it("accepts the printed form typed by hand (case, dashes, spaces, O/I/L look-alikes)", () => {
        const code = "0123456789AB";
        const token = signTicketToken(code, SECRET);
        const printed = formatTicketToken(token);
        expect(printed).toMatch(/^CW(-[0-9A-Z]{4}){6}$/);
        const typed = printed.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
        expect(normalizeTicketInput(typed)).toBe(token);
        expect(verifyTicketToken(typed, SECRET)).toEqual({ valid: true, code });
    });

    it("rejects a tampered signature", () => {
        const token = signTicketToken(generateTicketCode(), SECRET);
        const last = token.at(-1)!;
        const tampered = token.slice(0, -1) + (last === "Z" ? "Y" : "Z");
        const result = verifyTicketToken(tampered, SECRET);
        expect(result.valid).toBe(false);
    });

    it("rejects a changed ticket code with the original signature", () => {
        const code = "ABCDEFGHJKMN";
        const token = signTicketToken(code, SECRET);
        const forged = token.replace(code, "ABCDEFGHJKMP");
        expect(verifyTicketToken(forged, SECRET).valid).toBe(false);
    });

    it("rejects a token signed with another secret", () => {
        const token = signTicketToken(generateTicketCode(), "another-secret");
        expect(verifyTicketToken(token, SECRET).valid).toBe(false);
    });

    it("rejects malformed input", () => {
        for (const input of ["", "hello", "CW", "CW123", `XX${"A".repeat(24)}`, "CW" + "A".repeat(30), "x".repeat(500)]) {
            expect(verifyTicketToken(input, SECRET).valid).toBe(false);
        }
    });

    it("refuses to sign invalid codes or without a secret", () => {
        expect(() => signTicketToken("short", SECRET)).toThrow();
        expect(() => signTicketToken("ILOU00000000", SECRET)).toThrow();
        expect(() => signTicketToken(generateTicketCode(), "")).toThrow();
    });

    it("derives a stable secret from the auth secret unless TICKET_SECRET is set", () => {
        expect(deriveTicketSecret("explicit", "auth")).toBe("explicit");
        expect(deriveTicketSecret(undefined, "auth")).toBe(deriveTicketSecret("", "auth"));
        expect(deriveTicketSecret(undefined, "auth")).not.toBe(deriveTicketSecret(undefined, "other"));
        expect(deriveTicketSecret(undefined, "auth")).not.toBe("auth");
    });
});

describe("check-in rules", () => {
    const now = new Date("2026-12-24T04:00:00Z"); // 10:00 Dhaka
    const booking = (over: Partial<ICheckInBookingState> = {}): ICheckInBookingState => ({
        status: BookingStatus.CONFIRMED,
        payment_status: PaymentStatus.PAID,
        total_amount: 3000,
        checked_in_at: null,
        slot: { start_at: new Date(now.getTime() + HOUR), end_at: new Date(now.getTime() + 3 * HOUR), status: SlotStatus.OPEN },
        ...over,
    });

    it("allows a confirmed, paid booking inside the window", () => {
        expect(evaluateCheckIn(booking(), now)).toEqual({ allowed: true });
    });

    it("allows a free confirmed booking", () => {
        expect(evaluateCheckIn(booking({ total_amount: 0, payment_status: PaymentStatus.UNPAID }), now)).toEqual({ allowed: true });
    });

    it("returns 409 with the time on a second check-in", () => {
        const result = evaluateCheckIn(booking({ checked_in_at: new Date("2026-12-24T03:42:00Z") }), now);
        expect(result).toMatchObject({ allowed: false, status: 409 });
        if (!result.allowed) expect(result.reason).toMatch(/^Already checked in at .*9:42/);
    });

    it("rejects unpaid, pending and cancelled bookings", () => {
        expect(evaluateCheckIn(booking({ status: BookingStatus.PENDING, payment_status: PaymentStatus.UNPAID }), now)).toMatchObject({ status: 400 });
        expect(evaluateCheckIn(booking({ status: BookingStatus.PAYMENT_SUBMITTED, payment_status: PaymentStatus.UNPAID }), now)).toMatchObject({ status: 400 });
        expect(evaluateCheckIn(booking({ payment_status: PaymentStatus.UNPAID }), now)).toMatchObject({ status: 400 });
        expect(evaluateCheckIn(booking({ status: BookingStatus.CANCELLED, payment_status: PaymentStatus.REFUNDED }), now)).toMatchObject({
            status: 400,
            reason: "This booking was cancelled",
        });
    });

    it("enforces the slot window and cancelled slots", () => {
        const early = booking({ slot: { start_at: new Date(now.getTime() + CHECK_IN_OPENS_BEFORE_MS + HOUR), end_at: new Date(now.getTime() + 6 * HOUR), status: SlotStatus.OPEN } });
        expect(evaluateCheckIn(early, now)).toMatchObject({ allowed: false, status: 400 });
        const ended = booking({ slot: { start_at: new Date(now.getTime() - 3 * HOUR), end_at: new Date(now.getTime() - HOUR), status: SlotStatus.OPEN } });
        expect(evaluateCheckIn(ended, now)).toMatchObject({ allowed: false, reason: "This slot has already ended" });
        const cancelled = booking({ slot: { ...booking().slot, status: SlotStatus.CANCELLED } });
        expect(evaluateCheckIn(cancelled, now)).toMatchObject({ allowed: false, reason: "This time slot was cancelled" });
    });

    it("no-show only after the start, for paid bookings that did not check in", () => {
        expect(evaluateNoShow(booking(), now)).toMatchObject({ allowed: false, status: 400 });
        const started = booking({ slot: { start_at: new Date(now.getTime() - HOUR), end_at: new Date(now.getTime() + HOUR), status: SlotStatus.OPEN } });
        expect(evaluateNoShow(started, now)).toEqual({ allowed: true });
        expect(evaluateNoShow({ ...started, checked_in_at: now }, now)).toMatchObject({ status: 409 });
        expect(evaluateNoShow({ ...started, payment_status: PaymentStatus.UNPAID }, now)).toMatchObject({ status: 400 });
    });

    it("tickets exist only for confirmed/completed paid or free bookings", () => {
        expect(isTicketEligible(booking())).toBe(true);
        expect(isTicketEligible(booking({ status: BookingStatus.COMPLETED }))).toBe(true);
        expect(isTicketEligible(booking({ status: BookingStatus.PENDING, payment_status: PaymentStatus.UNPAID }))).toBe(false);
        expect(isTicketEligible(booking({ status: BookingStatus.CANCELLED }))).toBe(false);
        expect(isTicketEligible(booking({ total_amount: 0, payment_status: PaymentStatus.REFUNDED }))).toBe(false);
    });
});
