import { describe, expect, it } from "vitest";
import {
    generatePaymentReference,
    isPaymentReference,
    isQrMethod,
    isValidTrxId,
    normalizeBdMobile,
    normalizeTrxId,
    paymentSteps,
} from "../manualPayment.js";
import { PaymentAccountType, PaymentMethod } from "../../../generated/prisma/enums.js";

describe("A2 manual payment helpers", () => {
    it("normalizes TrxIDs so duplicates are caught regardless of spacing/case", () => {
        expect(normalizeTrxId(" 9ab7 c6d5-e4 ")).toBe("9AB7C6D5E4");
        expect(isValidTrxId("9AB7C6D5E4")).toBe(true);
        expect(isValidTrxId("PAID")).toBe(false);
        expect(isValidTrxId("ABCDEFGH")).toBe(false); // no digit
        expect(isValidTrxId("9AB7C6D5E4!")).toBe(false);
    });

    it("normalizes Bangladeshi mobile numbers (Rocket allows the 12th check digit)", () => {
        expect(normalizeBdMobile("+880 1711-234567")).toBe("01711234567");
        expect(normalizeBdMobile("8801711234567")).toBe("01711234567");
        expect(normalizeBdMobile("01211234567")).toBeNull();
        expect(normalizeBdMobile("017112345678")).toBeNull();
        expect(normalizeBdMobile("017112345678", PaymentMethod.ROCKET)).toBe("017112345678");
    });

    it("generates readable CW- references", () => {
        const ref = generatePaymentReference();
        expect(isPaymentReference(ref)).toBe(true);
        expect(generatePaymentReference(() => 0)).toBe("CW-222222");
    });

    it("knows the QR methods and gives agent numbers Cash In instructions", () => {
        expect(isQrMethod("BKASH")).toBe(true);
        expect(isQrMethod("STRIPE")).toBe(false);
        expect(paymentSteps("BKASH", PaymentAccountType.PERSONAL, "CW-ABC234").join(" ")).toContain("Send Money");
        expect(paymentSteps("NAGAD", PaymentAccountType.MERCHANT, "CW-ABC234").join(" ")).toContain("CW-ABC234");
        expect(paymentSteps("BKASH", PaymentAccountType.AGENT, "CW-ABC234").join(" ")).toContain("Cash In");
    });
});
