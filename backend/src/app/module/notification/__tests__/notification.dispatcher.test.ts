import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../../../../generated/prisma/client.js";

/**
 * A5 failure-safety: a broken SMTP server, SMS gateway or database must never make dispatchNotification /
 * notify.* throw (they run after the business action has already succeeded). Failures are recorded on the
 * delivery row so the scheduler can retry them.
 */
const db = vi.hoisted(() => ({
    notification: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn() },
    notificationDelivery: { createManyAndReturn: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    booking: { findUnique: vi.fn(), findMany: vi.fn() },
}));
const mail = vi.hoisted(() => ({ sendEmail: vi.fn() }));

vi.mock("../../../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../../../utils/email.js", () => mail);

const { dispatchNotification, retryFailedDeliveries, MAX_DELIVERY_ATTEMPTS } = await import("../notification.dispatcher.js");
const { registerSmsProvider, normalizeSmsNumber } = await import("../smsProvider.js");
const { notify } = await import("../notification.events.js");

const message = {
    userId: "user-1",
    type: "BOOKING_CONFIRMED",
    title: "Booking confirmed",
    body: "Surf lesson · 2 seats",
    email: { to: "c@example.com", name: "Customer" },
    sms: { to: "+8801712345678" },
};

const deliveryRows = (data: { channel: string; recipient: string; subject?: string | null; body: string }[]) =>
    data.map((d, i) => ({ id: `d-${i}`, channel: d.channel, recipient: d.recipient, subject: d.subject ?? null, body: d.body, payload: null, attempts: 0 }));

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    registerSmsProvider({ name: "test-sms", send: vi.fn(async () => ({ id: "sms-1" })) });
    db.notification.findUnique.mockResolvedValue(null);
    db.notification.create.mockResolvedValue({ id: "n-1" });
    db.notificationDelivery.createManyAndReturn.mockImplementation(async ({ data }) => deliveryRows(data));
    db.notificationDelivery.update.mockResolvedValue({});
    mail.sendEmail.mockResolvedValue(undefined);
});

const statusUpdates = () => db.notificationDelivery.update.mock.calls.map(([arg]) => ({ id: arg.where.id, status: arg.data.status, error: arg.data.last_error }));

describe("dispatchNotification", () => {
    it("creates the in-app notification and sends email + SMS", async () => {
        const result = await dispatchNotification(message, { waitForDelivery: true });
        expect(result.notificationId).toBe("n-1");
        expect(result.deliveryIds).toHaveLength(2);
        expect(db.notificationDelivery.createManyAndReturn.mock.calls[0]![0].data.map((d: { recipient: string }) => d.recipient)).toEqual([
            "c@example.com",
            "01712345678",
        ]);
        expect(mail.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "c@example.com", templateName: "notification" }));
        expect(statusUpdates().map((u) => u.status)).toEqual(["SENT", "SENT"]);
    });

    it("does not throw when SMTP fails: the email is recorded as FAILED for a retry", async () => {
        mail.sendEmail.mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1:2525"));
        const result = await dispatchNotification(message, { waitForDelivery: true });
        expect(result.notificationId).toBe("n-1");
        const updates = statusUpdates();
        expect(updates.find((u) => u.id === "d-0")).toMatchObject({ status: "FAILED", error: expect.stringContaining("ECONNREFUSED") });
        expect(updates.find((u) => u.id === "d-1")).toMatchObject({ status: "SENT" });
    });

    it("does not throw when the SMS gateway fails", async () => {
        registerSmsProvider({ name: "broken", send: vi.fn(async () => { throw new Error("gateway 503"); }) });
        await expect(dispatchNotification(message, { waitForDelivery: true })).resolves.toBeDefined();
        expect(statusUpdates().find((u) => u.id === "d-1")).toMatchObject({ status: "FAILED" });
    });

    it("records SMS as SKIPPED when SMS is turned off", async () => {
        registerSmsProvider(null);
        await dispatchNotification(message, { waitForDelivery: true });
        expect(statusUpdates().find((u) => u.id === "d-1")).toMatchObject({ status: "SKIPPED" });
    });

    it("does not wait for email by default (a hanging SMTP server never blocks the request)", async () => {
        mail.sendEmail.mockImplementation(() => new Promise(() => undefined)); // never settles
        const result = await dispatchNotification(message);
        expect(result.notificationId).toBe("n-1");
    });

    it("does not throw when the database is down", async () => {
        db.notification.create.mockRejectedValue(new Error("db down"));
        db.notificationDelivery.createManyAndReturn.mockRejectedValue(new Error("db down"));
        const result = await dispatchNotification(message, { waitForDelivery: true });
        expect(result).toEqual({ notificationId: null, duplicate: false, deliveryIds: [] });
    });

    it("does not throw when recording the delivery result fails", async () => {
        mail.sendEmail.mockRejectedValue(new Error("smtp down"));
        db.notificationDelivery.update.mockRejectedValue(new Error("db down"));
        await expect(dispatchNotification(message, { waitForDelivery: true })).resolves.toMatchObject({ notificationId: "n-1" });
    });

    it("skips duplicates by dedupe key (reminders)", async () => {
        db.notification.findUnique.mockResolvedValue({ id: "n-old" });
        const result = await dispatchNotification({ ...message, dedupeKey: "reminder:b-1" }, { waitForDelivery: true });
        expect(result).toMatchObject({ duplicate: true, notificationId: "n-old" });
        expect(db.notification.create).not.toHaveBeenCalled();
        expect(mail.sendEmail).not.toHaveBeenCalled();
    });

    it("treats a unique-key race as a duplicate, without sending email twice", async () => {
        db.notification.create.mockRejectedValue(
            new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "7" }),
        );
        const result = await dispatchNotification({ ...message, dedupeKey: "reminder:b-1" }, { waitForDelivery: true });
        expect(result.duplicate).toBe(true);
        expect(mail.sendEmail).not.toHaveBeenCalled();
    });

    it("ignores invalid phone numbers and missing emails", async () => {
        const result = await dispatchNotification({ ...message, email: { to: "" }, sms: { to: "12345" } }, { waitForDelivery: true });
        expect(result.deliveryIds).toEqual([]);
        expect(db.notificationDelivery.createManyAndReturn).not.toHaveBeenCalled();
    });
});

describe("retryFailedDeliveries", () => {
    it("retries FAILED rows below the attempt limit and never throws", async () => {
        db.notificationDelivery.findMany.mockResolvedValue(deliveryRows([{ channel: "EMAIL", recipient: "c@example.com", body: "x" }]));
        expect(await retryFailedDeliveries()).toEqual({ retried: 1, sent: 1 });
        expect(db.notificationDelivery.findMany.mock.calls[0]![0].where.attempts).toEqual({ lt: MAX_DELIVERY_ATTEMPTS });

        db.notificationDelivery.findMany.mockRejectedValue(new Error("db down"));
        expect(await retryFailedDeliveries()).toEqual({ retried: 0, sent: 0 });
    });
});

describe("notify.* business events", () => {
    it("never throw, even when loading the booking fails", async () => {
        db.booking.findUnique.mockRejectedValue(new Error("db down"));
        await expect(notify.bookingConfirmed("b-1", "manual")).resolves.toBeNull();
        await expect(notify.paymentRejected("b-1", "wrong TrxID", false)).resolves.toBeNull();
        await expect(notify.refundDone("b-1")).resolves.toBeNull();
        await expect(notify.bookingCancelled("b-1", "slot_cancelled")).resolves.toBeNull();
    });

    it("payment verified → customer (in-app + email + SMS) and owner (in-app only)", async () => {
        db.booking.findUnique.mockResolvedValue({
            id: "b-1",
            seats: 2,
            total_amount: 5000,
            status: "CONFIRMED",
            refund_amount: null,
            refund_status: null,
            refund_trx_id: null,
            customer: { user_id: "cust-user", name: "Rahim", email: "rahim@example.com", phone_number: "01812345678" },
            event: { id: "e-1", title: "Surf lesson", owner: { user_id: "owner-user", name: "Owner", email: "o@example.com" } },
            slot: { start_at: new Date("2027-01-10T04:00:00Z") },
        });
        mail.sendEmail.mockRejectedValue(new Error("smtp down"));
        const results = await notify.bookingConfirmed("b-1", "manual", { waitForDelivery: true });
        expect(results).toHaveLength(2);
        const created = db.notification.create.mock.calls.map(([a]) => a.data);
        expect(created.map((d) => [d.user_id, d.type])).toEqual([
            ["cust-user", "PAYMENT_VERIFIED"],
            ["owner-user", "NEW_BOOKING"],
        ]);
        // only the customer gets email + SMS
        expect(db.notificationDelivery.createManyAndReturn).toHaveBeenCalledTimes(1);
    });

    it("reminders: one per booking, already-reminded bookings are skipped", async () => {
        db.booking.findMany.mockResolvedValue([{ id: "b-1" }, { id: "b-2" }]);
        db.notification.findMany.mockResolvedValue([{ dedupe_key: "reminder:b-1" }]);
        db.booking.findUnique.mockResolvedValue({
            id: "b-2",
            seats: 1,
            total_amount: 1000,
            status: "CONFIRMED",
            refund_amount: null,
            refund_status: null,
            refund_trx_id: null,
            customer: { user_id: "cust-user", name: "Rahim", email: "rahim@example.com", phone_number: null },
            event: { id: "e-1", title: "Boat trip", owner: { user_id: "owner-user", name: "Owner", email: "o@example.com" } },
            slot: { start_at: new Date(Date.now() + 5 * 60 * 60 * 1000) },
        });
        expect(await notify.sendDueReminders()).toEqual({ reminded: 1 });
        expect(db.notification.create.mock.calls[0]![0].data).toMatchObject({ type: "BOOKING_REMINDER", dedupe_key: "reminder:b-2" });
    });
});

describe("normalizeSmsNumber", () => {
    it("accepts Bangladeshi mobile numbers only", () => {
        expect(normalizeSmsNumber("+880 1712-345678")).toBe("01712345678");
        expect(normalizeSmsNumber("01712345678")).toBe("01712345678");
        expect(normalizeSmsNumber("01212345678")).toBeNull();
        expect(normalizeSmsNumber(null)).toBeNull();
    });
});
