/**
 * B7 — fraud / abuse rules (pure, no database). FEATURE_SPEC B7:
 *
 * | rule                                   | action                                   |
 * |----------------------------------------|------------------------------------------|
 * | > 5 unpaid bookings by one user in 1 h | new booking blocked + flag               |
 * | same TrxID submitted twice (A2)        | blocked (409) + flag                     |
 * | 3 TrxIDs of one customer rejected/24 h | QR payments paused (A2) + flag           |
 * | many cancellations                     | flag                                     |
 * | same sender number, many accounts      | flag                                     |
 * | many accounts from one IP              | flag                                     |
 *
 * The detectors only produce signals; the service stores them as RiskFlag rows for an admin to review.
 */
export const RISK_LIMITS = {
    /** "more than 5 unpaid bookings in one hour": the 6th is blocked */
    spamUnpaidPerHour: 5,
    spamWindowMs: 60 * 60 * 1000,
    cancellationWindowDays: 30,
    cancellationsMin: 5,
    cancellationsHigh: 10,
    /** share of the customer's bookings in the window */
    cancellationRatio: 0.5,
    rejectionsPerDay: 3,
    sharedSenderAccounts: 3,
    sharedSenderHigh: 5,
    sharedSenderWindowDays: 90,
    sharedIpAccounts: 3,
    sharedIpHigh: 6,
    sharedIpWindowDays: 30,
} as const;

export type TRiskRule = "DUPLICATE_TRX" | "REPEATED_REJECTIONS" | "BOOKING_SPAM" | "MANY_CANCELLATIONS" | "SHARED_SENDER_NUMBER" | "SHARED_IP";
export type TRiskSeverity = "LOW" | "MEDIUM" | "HIGH";

export interface IRiskSignal {
    rule: TRiskRule;
    severity: TRiskSeverity;
    subject_type: "customer" | "trx" | "sender_number" | "ip";
    subject_id: string;
    dedup_key: string;
    title: string;
    details: Record<string, unknown>;
    /** Time of the newest evidence (a closed flag reviewed after this is not re-opened) */
    evidence_at: Date;
    /** Customer ids involved (labels are resolved by the service) */
    customer_ids: string[];
    auto_action?: string | null;
}

export const SEVERITY_RANK: Record<TRiskSeverity, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };
export const maxSeverity = (a: TRiskSeverity, b: TRiskSeverity): TRiskSeverity => (SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b);

/** Largest number of timestamps inside any window of `windowMs` (sliding window). */
export const maxInWindow = (times: Date[], windowMs: number): { count: number; from: Date | null; to: Date | null } => {
    const sorted = [...times].sort((a, b) => a.getTime() - b.getTime());
    let best = { count: 0, from: null as Date | null, to: null as Date | null };
    let start = 0;
    for (let end = 0; end < sorted.length; end++) {
        while (sorted[end]!.getTime() - sorted[start]!.getTime() >= windowMs) start++;
        const count = end - start + 1;
        if (count > best.count) best = { count, from: sorted[start]!, to: sorted[end]! };
    }
    return best;
};

/** Live guard: `unpaidLastHour` = unpaid bookings the user created in the last hour (before this one). */
export const isBookingSpam = (unpaidLastHour: number) => unpaidLastHour >= RISK_LIMITS.spamUnpaidPerHour;

const groupBy = <T>(rows: T[], key: (row: T) => string | null | undefined) => {
    const map = new Map<string, T[]>();
    for (const row of rows) {
        const k = key(row);
        if (!k) continue;
        const list = map.get(k);
        if (list) list.push(row);
        else map.set(k, [row]);
    }
    return map;
};

const latest = (dates: Date[]) => new Date(Math.max(...dates.map((d) => d.getTime())));

export const bookingSpamSignal = (customerId: string, count: number, from: Date | null, to: Date | null, blocked: boolean): IRiskSignal => ({
    rule: "BOOKING_SPAM",
    severity: count >= RISK_LIMITS.spamUnpaidPerHour * 2 ? "HIGH" : "MEDIUM",
    subject_type: "customer",
    subject_id: customerId,
    dedup_key: `BOOKING_SPAM:${customerId}`,
    title: `${count} unpaid bookings within one hour`,
    details: { unpaid_bookings_in_hour: count, window_from: from, window_to: to, limit: RISK_LIMITS.spamUnpaidPerHour },
    evidence_at: to ?? new Date(),
    customer_ids: [customerId],
    auto_action: blocked ? "New bookings blocked for one hour" : null,
});

/** Customers with more than the limit of unpaid bookings inside any one-hour window. */
export const detectBookingSpam = (rows: Array<{ customer_id: string; createdAt: Date; paid: boolean }>): IRiskSignal[] => {
    const out: IRiskSignal[] = [];
    for (const [customerId, list] of groupBy(rows.filter((r) => !r.paid), (r) => r.customer_id)) {
        const w = maxInWindow(list.map((r) => r.createdAt), RISK_LIMITS.spamWindowMs);
        if (w.count > RISK_LIMITS.spamUnpaidPerHour) out.push(bookingSpamSignal(customerId, w.count, w.from, w.to, false));
    }
    return out;
};

/** Many cancellations (by the customer, or holds left to expire) in the window, and at least half of the bookings. */
export const detectManyCancellations = (
    rows: Array<{ customer_id: string; createdAt: Date; cancelled: boolean; cancelled_at: Date | null; by_customer: boolean }>,
    now: Date = new Date(),
): IRiskSignal[] => {
    const since = now.getTime() - RISK_LIMITS.cancellationWindowDays * 24 * 60 * 60 * 1000;
    const out: IRiskSignal[] = [];
    for (const [customerId, list] of groupBy(rows.filter((r) => r.createdAt.getTime() >= since), (r) => r.customer_id)) {
        const cancelled = list.filter((r) => r.cancelled);
        const ratio = cancelled.length / list.length;
        if (cancelled.length < RISK_LIMITS.cancellationsMin || ratio < RISK_LIMITS.cancellationRatio) continue;
        const byCustomer = cancelled.filter((r) => r.by_customer).length;
        out.push({
            rule: "MANY_CANCELLATIONS",
            severity: cancelled.length >= RISK_LIMITS.cancellationsHigh ? "HIGH" : "MEDIUM",
            subject_type: "customer",
            subject_id: customerId,
            dedup_key: `MANY_CANCELLATIONS:${customerId}`,
            title: `${cancelled.length} of ${list.length} bookings cancelled in ${RISK_LIMITS.cancellationWindowDays} days`,
            details: {
                bookings: list.length,
                cancelled: cancelled.length,
                cancelled_by_customer: byCustomer,
                expired_unpaid: cancelled.length - byCustomer,
                ratio: Math.round(ratio * 100) / 100,
                window_days: RISK_LIMITS.cancellationWindowDays,
            },
            evidence_at: latest(cancelled.map((r) => r.cancelled_at ?? r.createdAt)),
            customer_ids: [customerId],
        });
    }
    return out;
};

export const repeatedRejectionSignal = (customerId: string, count: number, at: Date): IRiskSignal => ({
    rule: "REPEATED_REJECTIONS",
    severity: "HIGH",
    subject_type: "customer",
    subject_id: customerId,
    dedup_key: `REPEATED_REJECTIONS:${customerId}`,
    title: `${count} payment TrxIDs rejected within 24 hours`,
    details: { rejected_in_24h: count, limit: RISK_LIMITS.rejectionsPerDay },
    evidence_at: at,
    customer_ids: [customerId],
    auto_action: "Mobile (QR) payments paused for 24 hours",
});

/** Customers with at least the limit of rejected TrxIDs in the last 24 hours. */
export const detectRepeatedRejections = (rows: Array<{ customer_id: string; verified_at: Date }>, now: Date = new Date()): IRiskSignal[] => {
    const since = now.getTime() - 24 * 60 * 60 * 1000;
    const out: IRiskSignal[] = [];
    for (const [customerId, list] of groupBy(rows.filter((r) => r.verified_at.getTime() >= since), (r) => r.customer_id)) {
        if (list.length >= RISK_LIMITS.rejectionsPerDay) out.push(repeatedRejectionSignal(customerId, list.length, latest(list.map((r) => r.verified_at))));
    }
    return out;
};

export const duplicateTrxSignal = (input: {
    method: string;
    trx_id: string;
    booking_id: string;
    customer_id: string;
    first_booking_id: string;
    first_customer_id: string | null;
    at: Date;
}): IRiskSignal => {
    const otherCustomer = input.first_customer_id !== null && input.first_customer_id !== input.customer_id;
    return {
        rule: "DUPLICATE_TRX",
        severity: otherCustomer ? "HIGH" : "MEDIUM",
        subject_type: "trx",
        subject_id: `${input.method}:${input.trx_id}`,
        dedup_key: `DUPLICATE_TRX:${input.method}:${input.trx_id}`,
        title: otherCustomer ? `TrxID ${input.trx_id} reused by a different customer` : `TrxID ${input.trx_id} submitted again`,
        details: {
            method: input.method,
            trx_id: input.trx_id,
            attempted_booking_id: input.booking_id,
            first_booking_id: input.first_booking_id,
            different_customer: otherCustomer,
        },
        evidence_at: input.at,
        customer_ids: [input.customer_id, ...(otherCustomer && input.first_customer_id ? [input.first_customer_id] : [])],
        auto_action: "Submission blocked (409)",
    };
};

/** One sender number paying for several customer accounts. */
export const detectSharedSenderNumbers = (rows: Array<{ sender_number: string; customer_id: string; createdAt: Date }>): IRiskSignal[] => {
    const out: IRiskSignal[] = [];
    for (const [number, list] of groupBy(rows, (r) => r.sender_number)) {
        const customers = [...new Set(list.map((r) => r.customer_id))];
        if (customers.length < RISK_LIMITS.sharedSenderAccounts) continue;
        out.push({
            rule: "SHARED_SENDER_NUMBER",
            severity: customers.length >= RISK_LIMITS.sharedSenderHigh ? "HIGH" : "MEDIUM",
            subject_type: "sender_number",
            subject_id: number,
            dedup_key: `SHARED_SENDER_NUMBER:${number}`,
            title: `Sender number ${number} paid for ${customers.length} accounts`,
            details: { sender_number: number, accounts: customers.length, submissions: list.length, window_days: RISK_LIMITS.sharedSenderWindowDays },
            evidence_at: latest(list.map((r) => r.createdAt)),
            customer_ids: customers,
        });
    }
    return out;
};

/** Loopback / unknown addresses are never grouped (local development, proxies without forwarding). */
export const isIgnoredIp = (ip: string | null | undefined) => {
    if (!ip) return true;
    const v = ip.trim().toLowerCase();
    return v === "" || v === "::1" || v === "unknown" || v.startsWith("127.") || v === "::ffff:127.0.0.1";
};

/** Several customer accounts signing in from the same IP address. */
export const detectSharedIps = (rows: Array<{ ip: string | null; customer_id: string; createdAt: Date }>): IRiskSignal[] => {
    const out: IRiskSignal[] = [];
    for (const [ip, list] of groupBy(rows, (r) => (isIgnoredIp(r.ip) ? null : r.ip!.trim()))) {
        const customers = [...new Set(list.map((r) => r.customer_id))];
        if (customers.length < RISK_LIMITS.sharedIpAccounts) continue;
        out.push({
            rule: "SHARED_IP",
            severity: customers.length >= RISK_LIMITS.sharedIpHigh ? "MEDIUM" : "LOW",
            subject_type: "ip",
            subject_id: ip,
            dedup_key: `SHARED_IP:${ip}`,
            title: `${customers.length} customer accounts signed in from ${ip}`,
            details: { ip, accounts: customers.length, sessions: list.length, window_days: RISK_LIMITS.sharedIpWindowDays },
            evidence_at: latest(list.map((r) => r.createdAt)),
            customer_ids: customers,
        });
    }
    return out;
};

/**
 * Should a signal create a new flag? Not when a closed (reviewed / dismissed) flag for the same subject was
 * reviewed after the newest evidence — the admin already looked at exactly this.
 */
export const shouldReopen = (signal: Pick<IRiskSignal, "evidence_at">, lastClosedReviewedAt: Date | null) =>
    lastClosedReviewedAt === null || signal.evidence_at.getTime() > lastClosedReviewedAt.getTime();
