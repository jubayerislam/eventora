import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import {
    PaymentAccountStatus,
    PaymentMethod,
    PaymentReceiver,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import { describePolicy } from "../../utils/refundPolicy.js";
import { METHOD_LABEL, QR_METHODS, QrMethod } from "../../utils/manualPayment.js";
import { TUpdatePaymentSettings } from "./manualPayment.validation.js";

export const PAYMENT_SETTINGS_ID = "default";

type Db = Prisma.TransactionClient | typeof prisma;

export type PaymentSettingsRow = Awaited<ReturnType<typeof getPaymentSettings>>;

/** The singleton settings row (created with the defaults on first use). */
export const getPaymentSettings = async (db: Db = prisma) => {
    const existing = await db.paymentSettings.findUnique({ where: { id: PAYMENT_SETTINGS_ID } });
    if (existing) return existing;
    return db.paymentSettings.upsert({
        where: { id: PAYMENT_SETTINGS_ID },
        create: { id: PAYMENT_SETTINGS_ID },
        update: {},
    });
};

export const updatePaymentSettings = async (userId: string, payload: TUpdatePaymentSettings) => {
    await getPaymentSettings();
    const data: Prisma.PaymentSettingsUpdateInput = { updated_by: userId };
    if (payload.enabled_methods !== undefined) data.enabled_methods = [...new Set(payload.enabled_methods)];
    if (payload.allowed_account_types !== undefined) data.allowed_account_types = [...new Set(payload.allowed_account_types)];
    if (payload.receiver_mode !== undefined) data.receiver_mode = payload.receiver_mode;
    if (payload.hold_minutes !== undefined) data.hold_minutes = payload.hold_minutes;
    if (payload.verify_hours !== undefined) data.verify_hours = payload.verify_hours;
    if (payload.screenshot_required !== undefined) data.screenshot_required = payload.screenshot_required;
    if (payload.instructions !== undefined) data.instructions = payload.instructions || null;
    if (payload.default_cancellation_policy !== undefined) data.default_cancellation_policy = payload.default_cancellation_policy;

    const enabled = (data.enabled_methods as PaymentMethod[] | undefined) ?? undefined;
    if (enabled && enabled.length === 0) {
        throw new AppError(status.BAD_REQUEST, "Enable at least one payment method");
    }

    return prisma.paymentSettings.update({ where: { id: PAYMENT_SETTINGS_ID }, data });
};

/** Admin view: settings + counters for the settings page. */
export const getAdminPaymentSettings = async () => {
    const settings = await getPaymentSettings();
    const [pendingAccounts, platformAccounts] = await Promise.all([
        prisma.paymentAccount.count({ where: { status: PaymentAccountStatus.PENDING, isDeleted: false, owner_id: { not: null } } }),
        prisma.paymentAccount.count({ where: { owner_id: null, isDeleted: false } }),
    ]);
    return { ...settings, pending_owner_accounts: pendingAccounts, platform_accounts: platformAccounts };
};

/** Where `owner_id` points for the receiving account of an event in the current receiver mode. */
const receiverOwnerId = (settings: PaymentSettingsRow, eventOwnerId: string): string | null =>
    settings.receiver_mode === PaymentReceiver.PLATFORM ? null : eventOwnerId;

export const receivingAccountWhere = (
    settings: PaymentSettingsRow,
    eventOwnerId: string,
    method?: QrMethod,
): Prisma.PaymentAccountWhereInput => ({
    owner_id: receiverOwnerId(settings, eventOwnerId),
    ...(method ? { method } : { method: { in: [...QR_METHODS] } }),
    status: PaymentAccountStatus.APPROVED,
    is_active: true,
    isDeleted: false,
    account_type: { in: settings.allowed_account_types },
});

export const publicAccountSelect = {
    id: true,
    method: true,
    account_type: true,
    number: true,
    holder_name: true,
    qr_image_url: true,
} satisfies Prisma.PaymentAccountSelect;

/** The approved receiving account per enabled QR method for an event owner (latest approved wins). */
export const getReceivingAccounts = async (settings: PaymentSettingsRow, eventOwnerId: string, db: Db = prisma) => {
    const enabledQr = QR_METHODS.filter((m) => settings.enabled_methods.includes(m));
    if (enabledQr.length === 0) return [];
    const accounts = await db.paymentAccount.findMany({
        where: { ...receivingAccountWhere(settings, eventOwnerId), method: { in: enabledQr } },
        select: publicAccountSelect,
        orderBy: [{ reviewed_at: "desc" }, { createdAt: "desc" }],
    });
    const byMethod = new Map<PaymentMethod, (typeof accounts)[number]>();
    for (const account of accounts) if (!byMethod.has(account.method)) byMethod.set(account.method, account);
    return enabledQr.filter((m) => byMethod.has(m)).map((m) => byMethod.get(m)!);
};

/** Public: which payment methods an event accepts right now (booking page). */
export const getEventPaymentOptions = async (eventId: string) => {
    const event = await prisma.event.findFirst({
        where: { id: eventId, isDeleted: false },
        select: { id: true, owner_id: true, cancellation_policy: true },
    });
    if (!event) throw new AppError(status.NOT_FOUND, "Event not found");

    const settings = await getPaymentSettings();
    const accounts = await getReceivingAccounts(settings, event.owner_id);
    const policy = event.cancellation_policy ?? settings.default_cancellation_policy;

    return {
        qr_methods: accounts.map((a) => ({ method: a.method, label: METHOD_LABEL[a.method], account_type: a.account_type })),
        stripe_enabled: settings.enabled_methods.includes(PaymentMethod.STRIPE),
        hold_minutes: settings.hold_minutes,
        screenshot_required: settings.screenshot_required,
        receiver_mode: settings.receiver_mode,
        cancellation_policy: policy,
        cancellation_tiers: describePolicy(policy),
    };
};
