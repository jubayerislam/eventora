import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../../../../generated/prisma/client.js";

/**
 * submitPayment with a mocked Prisma client: duplicate TrxIDs (pre-check and the unique-constraint race)
 * must be refused with 409, and a valid submission moves the booking PENDING → PAYMENT_SUBMITTED.
 */
const db = vi.hoisted(() => ({
    booking: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    paymentAccount: { findFirst: vi.fn() },
    paymentSubmission: { findFirst: vi.fn(), count: vi.fn(), create: vi.fn() },
    payment: { update: vi.fn() },
    $transaction: vi.fn(),
}));

vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));
// no real environment / .env needed in CI
vi.mock("../../../config/env.js", () => ({
    envVars: {
        NODE_ENV: "test",
        CLOUDINARY_CLOUD_NAME: "dummy",
        CLOUDINARY_API_KEY: "dummy",
        CLOUDINARY_API_SECRET: "dummy",
        STRIPE_SECRET_KEY: "sk_test_dummy",
        STRIPE_WEBHOOK_SECRET: "whsec_dummy",
        UNPAID_BOOKING_TTL_MINUTES: 30,
        PAY_LATER_HOLD_HOURS: 24,
        PRODUCTION: { SERVER_URL: "", APP_URL: "" },
    },
    isProduction: false,
    appUrl: "http://localhost:3000",
}));
vi.mock("../paymentSettings.service.js", () => ({
    getPaymentSettings: vi.fn(async () => ({
        enabled_methods: ["BKASH", "NAGAD", "ROCKET", "STRIPE"],
        allowed_account_types: ["PERSONAL", "MERCHANT", "AGENT"],
        receiver_mode: "OWNER",
        hold_minutes: 30,
        verify_hours: 2,
        screenshot_required: false,
        instructions: null,
        default_cancellation_policy: "MODERATE",
    })),
    getReceivingAccounts: vi.fn(async () => []),
    receivingAccountWhere: vi.fn(() => ({})),
    publicAccountSelect: {},
}));

const { paymentSubmissionService } = await import("../paymentSubmission.service.js");

const USER = "user-1";
const booking = () => ({
    id: "b-1",
    slot_id: "s-1",
    seats: 2,
    status: "PENDING",
    payment_status: "UNPAID",
    total_amount: 5000,
    expires_at: new Date(Date.now() + 20 * 60 * 1000),
    payment_reference: "CW-ABC234",
    payment: { id: "p-1", method: "BKASH", receiver: "OWNER" },
    slot: { id: "s-1", status: "OPEN", start_at: new Date(Date.now() + 3 * 86400000), end_at: new Date(Date.now() + 3 * 86400000 + 7200000) },
    event: { id: "e-1", title: "Surf", location: "Inani", images: [], owner_id: "o-1", cancellation_policy: null },
    customer: { id: "c-1", user_id: USER, name: "Ayesha", phone_number: null },
    payment_submissions: [],
});

const payload = { method: "BKASH" as const, trx_id: "9ab7c6d5e4", sender_number: "01711234567" };

beforeEach(() => {
    vi.clearAllMocks();
    db.booking.findUnique.mockResolvedValue(booking());
    db.paymentAccount.findFirst.mockResolvedValue({ id: "acc-1", method: "BKASH", account_type: "PERSONAL" });
    db.paymentSubmission.count.mockResolvedValue(0);
    db.paymentSubmission.findFirst.mockResolvedValue(null);
    db.booking.updateMany.mockResolvedValue({ count: 1 });
    db.paymentSubmission.create.mockImplementation(async ({ data }) => ({ id: "sub-1", ...data }));
    db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));
});

describe("A2 submitPayment", () => {
    it("stores a normalized TrxID and moves the booking to PAYMENT_SUBMITTED", async () => {
        const result = await paymentSubmissionService.submitPayment("b-1", USER, payload);
        expect(result.booking_status).toBe("PAYMENT_SUBMITTED");
        expect(db.paymentSubmission.create).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ trx_id: "9AB7C6D5E4", sender_number: "01711234567", amount_claimed: 5000 }) }),
        );
        expect(db.booking.updateMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({ id: "b-1", status: "PENDING" }),
                data: { status: "PAYMENT_SUBMITTED", expires_at: null },
            }),
        );
    });

    it("refuses a TrxID that was already used (409) without touching the booking", async () => {
        db.paymentSubmission.findFirst.mockResolvedValue({ id: "old", booking_id: "b-0" });
        await expect(paymentSubmissionService.submitPayment("b-1", USER, { ...payload, trx_id: "9AB7 C6D5 E4" })).rejects.toMatchObject({
            statusCode: 409,
        });
        expect(db.$transaction).not.toHaveBeenCalled();
    });

    it("maps the unique-constraint race (P2002) to 409", async () => {
        db.paymentSubmission.create.mockRejectedValue(
            new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
                code: "P2002",
                clientVersion: "7",
                meta: { target: ["method", "trx_id"] },
            }),
        );
        await expect(paymentSubmissionService.submitPayment("b-1", USER, payload)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejects another customer's booking (404), invalid TrxIDs (400) and double submissions (409)", async () => {
        await expect(paymentSubmissionService.submitPayment("b-1", "someone-else", payload)).rejects.toMatchObject({ statusCode: 404 });
        await expect(paymentSubmissionService.submitPayment("b-1", USER, { ...payload, trx_id: "PAIDPAID" })).rejects.toMatchObject({
            statusCode: 400,
        });
        db.booking.findUnique.mockResolvedValue({ ...booking(), status: "PAYMENT_SUBMITTED" });
        await expect(paymentSubmissionService.submitPayment("b-1", USER, payload)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("pauses QR payments after repeated rejections (B7)", async () => {
        db.paymentSubmission.count.mockResolvedValue(3);
        await expect(paymentSubmissionService.submitPayment("b-1", USER, payload)).rejects.toMatchObject({ statusCode: 429 });
    });
});
