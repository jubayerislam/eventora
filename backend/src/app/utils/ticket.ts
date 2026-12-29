/**
 * A3: QR e-ticket tokens and check-in rules. Pure helpers (no database access), unit-tested.
 *
 * Token = "CW" + ticket code (12 chars) + signature (12 chars), Crockford base32 (no I, L, O, U):
 * - the ticket code is random (60 bits, `crypto.randomInt`) and stored on the booking (`ticket_code`, unique),
 *   so a token never carries a booking id or any personal data and cannot be guessed;
 * - the signature is HMAC-SHA256(secret, "cw-ticket/v1/" + code), first 60 bits. Forged or edited tokens are
 *   rejected before any database lookup.
 *
 * Printed / typed form: "CW-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX". Parsing ignores case, spaces and dashes and maps
 * the look-alikes O → 0 and I / L → 1, so a hand-typed code from a printed ticket also works.
 */
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { BookingStatus, PaymentStatus, SlotStatus } from "../../generated/prisma/enums.js";
import { isFreeAmount } from "./money.js";
import { formatSlotLabel } from "./slotSchedule.js";

export const TICKET_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const TICKET_PREFIX = "CW";
export const TICKET_CODE_LENGTH = 12;
export const TICKET_SIG_LENGTH = 12;
const TOKEN_LENGTH = TICKET_PREFIX.length + TICKET_CODE_LENGTH + TICKET_SIG_LENGTH;
const SIGN_CONTEXT = "cw-ticket/v1/";

const CODE_RE = new RegExp(`^[${TICKET_ALPHABET}]{${TICKET_CODE_LENGTH}}$`);

/** Random ticket code (12 Crockford base32 chars = 60 bits). */
export const generateTicketCode = (): string => {
    let code = "";
    for (let i = 0; i < TICKET_CODE_LENGTH; i++) code += TICKET_ALPHABET[randomInt(TICKET_ALPHABET.length)];
    return code;
};

/** First `length` base32 chars (5 bits each) of a byte buffer. */
const toBase32 = (bytes: Buffer, length: number): string => {
    let out = "";
    let buffer = 0;
    let bits = 0;
    for (const byte of bytes) {
        buffer = (buffer << 8) | byte;
        bits += 8;
        while (bits >= 5 && out.length < length) {
            out += TICKET_ALPHABET[(buffer >> (bits - 5)) & 31];
            bits -= 5;
        }
        buffer &= (1 << bits) - 1;
        if (out.length >= length) break;
    }
    return out;
};

const signCode = (code: string, secret: string): string =>
    toBase32(createHmac("sha256", secret).update(SIGN_CONTEXT + code).digest(), TICKET_SIG_LENGTH);

/** Compact token carried in the QR code: "CW" + code + signature (26 chars). */
export const signTicketToken = (code: string, secret: string): string => {
    if (!CODE_RE.test(code)) throw new RangeError("Invalid ticket code");
    if (!secret) throw new RangeError("A ticket secret is required");
    return `${TICKET_PREFIX}${code}${signCode(code, secret)}`;
};

/** "CW-XXXX-XXXX-…" for print and manual entry. */
export const formatTicketToken = (token: string): string => {
    const body = token.slice(TICKET_PREFIX.length);
    return [TICKET_PREFIX, ...(body.match(/.{1,4}/g) ?? [])].join("-");
};

/** Upper-cases, drops separators/whitespace and maps O → 0, I / L → 1. */
export const normalizeTicketInput = (input: string): string => {
    const compact = input.toUpperCase().replace(/[\s\-_.]/g, "");
    if (!compact.startsWith(TICKET_PREFIX)) return compact;
    return TICKET_PREFIX + compact.slice(TICKET_PREFIX.length).replace(/O/g, "0").replace(/[IL]/g, "1");
};

export type TicketVerifyResult = { valid: true; code: string } | { valid: false; reason: string };

/** Checks the format and the HMAC signature (constant-time). Does not touch the database. */
export const verifyTicketToken = (input: string, secret: string): TicketVerifyResult => {
    if (typeof input !== "string" || input.length > 100) return { valid: false, reason: "Not a Eventora ticket" };
    const token = normalizeTicketInput(input);
    if (token.length !== TOKEN_LENGTH || !token.startsWith(TICKET_PREFIX)) return { valid: false, reason: "Not a Eventora ticket" };

    const code = token.slice(TICKET_PREFIX.length, TICKET_PREFIX.length + TICKET_CODE_LENGTH);
    const sig = token.slice(TICKET_PREFIX.length + TICKET_CODE_LENGTH);
    if (!CODE_RE.test(code) || !/^[0-9A-Z]+$/.test(sig)) return { valid: false, reason: "Not a Eventora ticket" };

    const expected = Buffer.from(signCode(code, secret));
    const given = Buffer.from(sig);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
        return { valid: false, reason: "Invalid ticket: the signature does not match (forged or mistyped code)" };
    }
    return { valid: true, code };
};

/** Derives the signing key: TICKET_SECRET when set, otherwise a key derived from BETTER_AUTH_SECRET. */
export const deriveTicketSecret = (ticketSecret: string | undefined, fallbackSecret: string): string =>
    ticketSecret || createHmac("sha256", fallbackSecret).update("cox-wave:ticket-signing:v1").digest("hex");

// ---- check-in rules ------------------------------------------------------------------------------------

/** Check-in opens this long before the slot starts and closes when the slot ends. */
export const CHECK_IN_OPENS_BEFORE_MS = 3 * 60 * 60 * 1000;

export interface ITicketBookingState {
    status: BookingStatus;
    payment_status: PaymentStatus;
    total_amount: number;
    checked_in_at: Date | null;
}

export interface ICheckInBookingState extends ITicketBookingState {
    slot: { start_at: Date; end_at: Date; status: SlotStatus };
}

/** A ticket exists for CONFIRMED (or later COMPLETED) bookings that are paid or free. */
export const isTicketEligible = (b: ITicketBookingState): boolean =>
    (b.status === BookingStatus.CONFIRMED || b.status === BookingStatus.COMPLETED) &&
    (b.payment_status === PaymentStatus.PAID || (b.payment_status !== PaymentStatus.REFUNDED && isFreeAmount(b.total_amount)));

export type CheckInDecision = { allowed: true } | { allowed: false; status: 400 | 409; reason: string };

const deny = (status: 400 | 409, reason: string): CheckInDecision => ({ allowed: false, status, reason });

/** "Already checked in at Wed, 24 Dec 2026, 10:42 AM" */
export const alreadyCheckedInMessage = (at: Date, by?: string | null) =>
    `Already checked in at ${formatSlotLabel(at)}${by ? ` by ${by}` : ""}`;

/**
 * Whether a guest may be checked in now. Ownership is checked by the caller (403) before this.
 * Order: already checked in (409) → cancelled → unpaid / not confirmed → cancelled slot → time window.
 */
export const evaluateCheckIn = (b: ICheckInBookingState, now: Date = new Date()): CheckInDecision => {
    if (b.checked_in_at) return deny(409, alreadyCheckedInMessage(b.checked_in_at));
    if (b.status === BookingStatus.CANCELLED) return deny(400, "This booking was cancelled");
    if (b.status === BookingStatus.COMPLETED) return deny(400, "This slot has already ended");
    if (b.status !== BookingStatus.CONFIRMED || !isTicketEligible(b)) {
        return deny(400, "This booking is not confirmed and paid yet");
    }
    if (b.slot.status === SlotStatus.CANCELLED) return deny(400, "This time slot was cancelled");
    const opensAt = new Date(b.slot.start_at.getTime() - CHECK_IN_OPENS_BEFORE_MS);
    if (now < opensAt) {
        return deny(400, `Check-in for this slot opens at ${formatSlotLabel(opensAt)} (slot starts ${formatSlotLabel(b.slot.start_at)})`);
    }
    if (now > b.slot.end_at) return deny(400, "This slot has already ended");
    return { allowed: true };
};

/** A no-show can be recorded once the slot has started, for paid bookings that were not checked in. */
export const evaluateNoShow = (b: ICheckInBookingState, now: Date = new Date()): CheckInDecision => {
    if (b.checked_in_at) return deny(409, alreadyCheckedInMessage(b.checked_in_at));
    if (!isTicketEligible(b)) return deny(400, "Only confirmed, paid bookings can be marked as no-show");
    if (now < b.slot.start_at) return deny(400, "A no-show can be recorded after the slot has started");
    return { allowed: true };
};
