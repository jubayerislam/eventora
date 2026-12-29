import { Prisma } from "../../../generated/prisma/client.js";
import { NotificationChannel, NotificationDeliveryStatus } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { sendEmail } from "../../utils/email.js";
import { getSmsProvider, normalizeSmsNumber } from "./smsProvider.js";

/**
 * A5: NotificationService.send(event, user) from FEATURE_SPEC — one message, several channels:
 * - in-app: a `notification` row (bell icon), written right away;
 * - email (existing SMTP / nodemailer) and SMS (SmsProvider): a `notification_delivery` row ("job"), sent in the
 *   background so a slow or broken SMTP server never delays or breaks the request. Failures are logged on the row
 *   and retried by the scheduler (retryFailedDeliveries).
 *
 * Nothing in this file throws: notifications are a side effect and must never break the business action.
 */
export const MAX_DELIVERY_ATTEMPTS = 3;

export interface INotificationMessage {
    /** Auth user id of the recipient (in-app requires it) */
    userId?: string | null;
    type: string;
    title: string;
    body: string;
    /** Site path, e.g. /dashboard/my-bookings */
    link?: string | null;
    data?: Record<string, unknown>;
    /** Skip when a notification with this key already exists (e.g. reminders) */
    dedupeKey?: string | null;
    inApp?: boolean;
    email?: { to: string | null | undefined; name?: string | null; subject?: string } | null;
    sms?: { to: string | null | undefined; text?: string } | null;
}

export interface IDispatchOptions {
    /** Wait for email/SMS to finish (tests, scheduler). Default: fire-and-forget. */
    waitForDelivery?: boolean;
}

export interface IDispatchResult {
    notificationId: string | null;
    duplicate: boolean;
    deliveryIds: string[];
}

const errorText = (error: unknown) => String((error as Error)?.message ?? error).slice(0, 500);

const toJson = (value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull =>
    value === undefined || value === null ? Prisma.DbNull : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue);

const frontendUrl = () => (process.env.FRONTEND_URL ?? "http://localhost:3000").replace(/\/+$/, "");

type DeliveryRow = {
    id: string;
    channel: NotificationChannel;
    recipient: string;
    subject: string | null;
    body: string;
    payload: Prisma.JsonValue | null;
    attempts: number;
};

/** Sends one delivery row and records the outcome. Never throws. */
export const deliver = async (row: DeliveryRow): Promise<NotificationDeliveryStatus> => {
    let outcome: NotificationDeliveryStatus;
    let error: string | null = null;
    let providerName: string | null = null;
    try {
        if (row.channel === NotificationChannel.EMAIL) {
            providerName = "smtp";
            const payload = (row.payload ?? {}) as Record<string, unknown>;
            await sendEmail({
                to: row.recipient,
                subject: row.subject ?? "Eventora notification",
                templateName: "notification",
                templateData: { title: row.subject ?? "Eventora", body: row.body, name: null, url: null, ...payload },
            });
            outcome = NotificationDeliveryStatus.SENT;
        } else {
            const sms = getSmsProvider();
            if (!sms) {
                outcome = NotificationDeliveryStatus.SKIPPED;
                error = "SMS is turned off";
            } else {
                providerName = sms.name;
                await sms.send(row.recipient, row.body);
                outcome = NotificationDeliveryStatus.SENT;
            }
        }
    } catch (e) {
        outcome = NotificationDeliveryStatus.FAILED;
        error = errorText(e);
        console.warn(`[notify] ${row.channel} to ${row.recipient} failed (attempt ${row.attempts + 1}): ${error}`);
    }

    try {
        await prisma.notificationDelivery.update({
            where: { id: row.id },
            data: {
                status: outcome,
                attempts: { increment: outcome === NotificationDeliveryStatus.SKIPPED ? 0 : 1 },
                last_error: error,
                provider: providerName,
                sent_at: outcome === NotificationDeliveryStatus.SENT ? new Date() : null,
            },
        });
    } catch (e) {
        console.error("[notify] could not record delivery result:", errorText(e));
    }
    return outcome;
};

/** Sends a notification on every requested channel. Never throws. */
export const dispatchNotification = async (
    message: INotificationMessage,
    options: IDispatchOptions = {},
): Promise<IDispatchResult> => {
    const result: IDispatchResult = { notificationId: null, duplicate: false, deliveryIds: [] };

    try {
        if (message.dedupeKey) {
            const existing = await prisma.notification.findUnique({ where: { dedupe_key: message.dedupeKey }, select: { id: true } });
            if (existing) return { ...result, notificationId: existing.id, duplicate: true };
        }

        if (message.inApp !== false && message.userId) {
            try {
                const row = await prisma.notification.create({
                    data: {
                        user_id: message.userId,
                        type: message.type,
                        title: message.title.slice(0, 200),
                        body: message.body.slice(0, 2000),
                        link: message.link ?? null,
                        data: toJson(message.data),
                        dedupe_key: message.dedupeKey ?? null,
                    },
                    select: { id: true },
                });
                result.notificationId = row.id;
            } catch (error) {
                if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
                    return { ...result, duplicate: true }; // a concurrent run created it
                }
                console.error("[notify] in-app notification failed:", errorText(error));
            }
        }

        const rows: Prisma.NotificationDeliveryCreateManyInput[] = [];
        const email = message.email?.to?.trim();
        if (email) {
            rows.push({
                channel: NotificationChannel.EMAIL,
                recipient: email,
                user_id: message.userId ?? null,
                type: message.type,
                subject: message.email?.subject ?? message.title,
                body: message.body,
                payload: toJson({
                    title: message.title,
                    name: message.email?.name ?? null,
                    url: message.link ? `${frontendUrl()}${message.link}` : null,
                }),
            });
        }
        const phone = normalizeSmsNumber(message.sms?.to);
        if (phone) {
            rows.push({
                channel: NotificationChannel.SMS,
                recipient: phone,
                user_id: message.userId ?? null,
                type: message.type,
                subject: null,
                body: (message.sms?.text ?? `Eventora: ${message.title}. ${message.body}`).slice(0, 320),
            });
        }
        if (rows.length === 0) return result;

        const created = await prisma.notificationDelivery.createManyAndReturn({
            data: rows,
            select: { id: true, channel: true, recipient: true, subject: true, body: true, payload: true, attempts: true },
        });
        result.deliveryIds = created.map((r) => r.id);

        const sending = Promise.all(created.map((row) => deliver(row)));
        if (options.waitForDelivery) await sending;
        else void sending.catch(() => undefined);
    } catch (error) {
        console.error(`[notify] ${message.type} failed:`, errorText(error));
    }
    return result;
};

/** Many recipients, one by one (each failure is isolated). */
export const dispatchMany = async (messages: INotificationMessage[], options: IDispatchOptions = {}) => {
    const results: IDispatchResult[] = [];
    for (const m of messages) results.push(await dispatchNotification(m, options));
    return results;
};

/** Scheduler: retries FAILED email/SMS deliveries (max MAX_DELIVERY_ATTEMPTS, at least 5 minutes apart). */
export const retryFailedDeliveries = async (batchSize = 50) => {
    try {
        const rows = await prisma.notificationDelivery.findMany({
            where: {
                status: NotificationDeliveryStatus.FAILED,
                attempts: { lt: MAX_DELIVERY_ATTEMPTS },
                updatedAt: { lt: new Date(Date.now() - 5 * 60 * 1000) },
            },
            orderBy: { updatedAt: "asc" },
            take: batchSize,
            select: { id: true, channel: true, recipient: true, subject: true, body: true, payload: true, attempts: true },
        });
        let sent = 0;
        for (const row of rows) {
            if ((await deliver(row)) === NotificationDeliveryStatus.SENT) sent++;
        }
        return { retried: rows.length, sent };
    } catch (error) {
        console.error("[notify] retry failed deliveries:", errorText(error));
        return { retried: 0, sent: 0 };
    }
};
