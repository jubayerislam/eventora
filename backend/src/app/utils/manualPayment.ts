/**
 * A2 — pure helpers for bKash / Nagad / Rocket QR payments (unit-tested, no database access).
 */
import { randomInt } from "node:crypto";
import { PaymentAccountType, PaymentMethod } from "../../generated/prisma/enums.js";

export const QR_METHODS = [PaymentMethod.BKASH, PaymentMethod.NAGAD, PaymentMethod.ROCKET] as const;
export type QrMethod = (typeof QR_METHODS)[number];

export const isQrMethod = (method: unknown): method is QrMethod =>
    typeof method === "string" && (QR_METHODS as readonly string[]).includes(method);

export const METHOD_LABEL: Record<PaymentMethod, string> = {
    [PaymentMethod.BKASH]: "bKash",
    [PaymentMethod.NAGAD]: "Nagad",
    [PaymentMethod.ROCKET]: "Rocket",
    [PaymentMethod.STRIPE]: "Card (Stripe)",
};

/** TrxIDs are upper-cased and stripped of spaces/dashes before comparing (duplicate check is on this form). */
export const normalizeTrxId = (value: string): string => value.replace(/[\s-]+/g, "").toUpperCase();

/**
 * bKash TrxIDs are 10 alphanumerics (e.g. 9AB7C6D5E4), Nagad 8–10, Rocket mostly 10 digits.
 * Accept 6–20 letters/digits with at least one digit so typos like "PAID" are refused.
 */
export const isValidTrxId = (normalized: string): boolean => /^[A-Z0-9]{6,20}$/.test(normalized) && /\d/.test(normalized);

/**
 * Bangladeshi mobile number → local 11-digit form (01XXXXXXXXX). Rocket account numbers carry one extra
 * check digit (12 digits). Returns null when invalid.
 */
export const normalizeBdMobile = (value: string, method?: PaymentMethod): string | null => {
    let digits = value.replace(/[\s()+-]/g, "");
    if (!/^\d+$/.test(digits)) return null;
    if (digits.startsWith("880")) digits = digits.slice(2);
    const base = /^01[3-9]\d{8}$/;
    if (base.test(digits)) return digits;
    if (method === PaymentMethod.ROCKET && /^01[3-9]\d{9}$/.test(digits)) return digits;
    return null;
};

/** Alphabet without look-alikes (0/O, 1/I/L) — easy to read out and type into a banking app. */
const REFERENCE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** Payment reference the customer writes in the app, e.g. "CW-8F3A2K". */
export const generatePaymentReference = (random: (max: number) => number = randomInt): string => {
    let code = "";
    for (let i = 0; i < 6; i++) code += REFERENCE_ALPHABET[random(REFERENCE_ALPHABET.length)];
    return `CW-${code}`;
};

export const isPaymentReference = (value: string) => /^CW-[2-9A-HJKMNP-Z]{6}$/.test(value);

/** Step-by-step text for the checkout page. Agent numbers only accept Cash In, not Send Money. */
export const paymentSteps = (method: QrMethod, accountType: PaymentAccountType, reference: string): string[] => {
    const app = METHOD_LABEL[method];
    if (accountType === PaymentAccountType.AGENT) {
        return [
            `This is an agent number: customers cannot "Send Money" to it.`,
            `Ask any ${app} agent (or use "Cash In" if your app supports it) to send the exact amount to this number.`,
            `Keep the TrxID from the confirmation SMS and enter it below.`,
        ];
    }
    const action = accountType === PaymentAccountType.MERCHANT ? "Payment" : "Send Money";
    return [
        `Open the ${app} app and choose "${action}".`,
        `Scan the QR code (or pick it from your gallery) or enter the number shown.`,
        `Enter the exact amount and write ${reference} as the reference.`,
        `Confirm with your PIN, then enter the TrxID from the confirmation SMS below.`,
    ];
};
