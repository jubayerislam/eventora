/**
 * A5: SMS goes through this interface so a Bangladeshi gateway (BulkSMSBD, SSL Wireless, ...) can be plugged in
 * later with registerSmsProvider(). Until then the console provider only logs the message (no cost, no network).
 *
 * SMS_PROVIDER=none (or SMS_ENABLED=false) turns SMS off: deliveries are recorded as SKIPPED.
 */
export interface ISmsResult {
    /** Gateway message id, when the provider returns one */
    id?: string;
}

export interface SmsProvider {
    readonly name: string;
    send(to: string, text: string): Promise<ISmsResult>;
}

/** Development / demo stub: prints the SMS instead of sending it. */
export const consoleSmsProvider: SmsProvider = {
    name: "console",
    async send(to, text) {
        console.log(`[sms:console] to ${to}: ${text}`);
        return { id: `console-${Date.now()}` };
    },
};

let provider: SmsProvider | null | undefined;

export const registerSmsProvider = (next: SmsProvider | null) => {
    provider = next;
};

const smsDisabledByEnv = () =>
    process.env.SMS_ENABLED === "false" || (process.env.SMS_PROVIDER ?? "").toLowerCase() === "none";

/** The active provider, or null when SMS is turned off. */
export const getSmsProvider = (): SmsProvider | null => {
    if (provider !== undefined) return provider;
    return smsDisabledByEnv() ? null : consoleSmsProvider;
};

/** Bangladeshi mobile numbers only (01XXXXXXXXX, optionally with +880 / 880). Returns 01XXXXXXXXX or null. */
export const normalizeSmsNumber = (raw: string | null | undefined): string | null => {
    if (!raw) return null;
    const digits = raw.replace(/[^\d]/g, "");
    const local = digits.startsWith("880") ? `0${digits.slice(3)}` : digits;
    return /^01[3-9]\d{8}$/.test(local) ? local : null;
};
