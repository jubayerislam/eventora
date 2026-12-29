/**
 * B7 — fraud / abuse detection (rule-based).
 *
 * Live hooks (called from the booking and QR-payment flows):
 *   - assertCanBook: > 5 unpaid bookings in one hour → 429 + BOOKING_SPAM flag
 *   - flagDuplicateTrx: the A2 duplicate-TrxID 409 also raises a DUPLICATE_TRX flag
 *   - flagRepeatedRejections: the A2 "3 rejected TrxIDs in 24 h" pause also raises a flag
 * Scan (hourly scheduler + admin "Run checks now"): booking spam, many cancellations, repeated rejections,
 * one sender number across several accounts, several accounts from one IP.
 *
 * Signals for the same subject are merged into one OPEN flag. Admins review (REVIEWED) or dismiss
 * (DISMISSED) them on the "Risk flags" page; blocking accounts stays a human decision.
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { BookingStatus, PaymentStatus, PaymentSubmissionStatus, RiskFlagStatus, RiskRule, RiskSeverity, Role } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import AppError from "../../errorHelpers/AppError.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import {
    bookingSpamSignal,
    detectBookingSpam,
    detectManyCancellations,
    detectRepeatedRejections,
    detectSharedIps,
    detectSharedSenderNumbers,
    duplicateTrxSignal,
    IRiskSignal,
    isBookingSpam,
    maxSeverity,
    repeatedRejectionSignal,
    RISK_LIMITS,
    shouldReopen,
    TRiskSeverity,
} from "./riskRules.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const customerLabels = async (ids: string[]) => {
    if (ids.length === 0) return new Map<string, { label: string; user_id: string; name: string; email: string }>();
    const rows = await prisma.customer.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true, user_id: true } });
    return new Map(rows.map((r) => [r.id, { label: `${r.name} <${r.email}>`, user_id: r.user_id, name: r.name, email: r.email }]));
};

export type TRaiseResult = "created" | "updated" | "skipped";

/** Stores a signal: merges into the open flag for the same subject, or creates one (unless already reviewed). */
export const raiseFlag = async (signal: IRiskSignal, options: { increment?: boolean | undefined } = {}): Promise<TRaiseResult> => {
    const labels = await customerLabels(signal.customer_ids);
    const main = labels.get(signal.customer_ids[0] ?? "");
    const accounts = signal.customer_ids.map((id) => ({ customer_id: id, ...(labels.get(id) ? { name: labels.get(id)!.name, email: labels.get(id)!.email, user_id: labels.get(id)!.user_id } : {}) }));
    const details = JSON.parse(JSON.stringify({ ...signal.details, accounts })) as Prisma.InputJsonValue;
    const subjectLabel = signal.subject_type === "customer" ? (main?.label ?? signal.subject_id) : signal.subject_id;

    const open = await prisma.riskFlag.findFirst({ where: { dedup_key: signal.dedup_key, status: RiskFlagStatus.OPEN }, orderBy: { createdAt: "desc" } });
    if (open) {
        await prisma.riskFlag.update({
            where: { id: open.id },
            data: {
                severity: maxSeverity(open.severity as TRiskSeverity, signal.severity) as RiskSeverity,
                title: signal.title,
                details,
                last_seen_at: signal.evidence_at,
                ...(options.increment ? { occurrences: { increment: 1 } } : {}),
                ...(signal.auto_action ? { auto_action: signal.auto_action } : {}),
            },
        });
        return "updated";
    }
    const closed = await prisma.riskFlag.findFirst({
        where: { dedup_key: signal.dedup_key, status: { not: RiskFlagStatus.OPEN } },
        orderBy: { reviewed_at: "desc" },
        select: { reviewed_at: true },
    });
    if (closed && !shouldReopen(signal, closed.reviewed_at)) return "skipped";
    await prisma.riskFlag.create({
        data: {
            rule: signal.rule as RiskRule,
            severity: signal.severity as RiskSeverity,
            dedup_key: signal.dedup_key,
            subject_type: signal.subject_type,
            subject_id: signal.subject_id,
            subject_label: subjectLabel,
            user_id: main?.user_id ?? null,
            title: signal.title,
            details,
            auto_action: signal.auto_action ?? null,
            first_seen_at: signal.evidence_at,
            last_seen_at: signal.evidence_at,
        },
    });
    console.warn(`[B7] risk flag ${signal.rule} (${signal.severity}): ${signal.title}`);
    return "created";
};

/** Fire-and-forget wrapper: a risk flag must never break the user's request. */
const safely = (work: () => Promise<unknown>) =>
    work().catch((error) => console.error("[B7] risk flag failed:", (error as Error)?.message ?? error));

/* ---------------------------------- Live hooks -------------------------------- */

/** Booking spam guard (FEATURE_SPEC B7): more than 5 unpaid bookings in one hour → blocked + flag. */
const assertCanBook = async (userId: string, now: Date = new Date()) => {
    const customer = await prisma.customer.findUnique({ where: { user_id: userId }, select: { id: true } });
    if (!customer) return;
    const since = new Date(now.getTime() - RISK_LIMITS.spamWindowMs);
    const recent = await prisma.booking.findMany({
        where: { customer_id: customer.id, createdAt: { gte: since }, payment_status: { in: [PaymentStatus.UNPAID, PaymentStatus.FAILED] } },
        select: { createdAt: true },
        orderBy: { createdAt: "asc" },
    });
    if (!isBookingSpam(recent.length)) return;
    await safely(() => raiseFlag(bookingSpamSignal(customer.id, recent.length + 1, recent[0]?.createdAt ?? since, now, true), { increment: true }));
    throw new AppError(
        status.TOO_MANY_REQUESTS,
        "You have several unpaid bookings from the last hour. Please pay for or cancel them before booking again.",
    );
};

const flagDuplicateTrx = (input: { method: string; trx_id: string; booking_id: string; customer_id: string; first_booking_id: string }) =>
    safely(async () => {
        const first = await prisma.booking.findUnique({ where: { id: input.first_booking_id }, select: { customer_id: true } });
        await raiseFlag(duplicateTrxSignal({ ...input, first_customer_id: first?.customer_id ?? null, at: new Date() }), { increment: true });
    });

const flagRepeatedRejections = (customerId: string, rejected: number) =>
    safely(() => raiseFlag(repeatedRejectionSignal(customerId, rejected, new Date())));

/* ------------------------------------- Scan ----------------------------------- */

export interface IScanResult {
    signals: number;
    created: number;
    updated: number;
    skipped: number;
    by_rule: Record<string, number>;
}

/** Runs every scan rule over recent data and stores the signals. */
const runScan = async (now: Date = new Date()): Promise<IScanResult> => {
    const t = now.getTime();
    const [bookings, rejections, submissions, sessions] = await Promise.all([
        prisma.booking.findMany({
            where: { createdAt: { gte: new Date(t - RISK_LIMITS.cancellationWindowDays * DAY_MS) } },
            select: { customer_id: true, createdAt: true, status: true, payment_status: true, cancelled_at: true, cancelled_by_role: true },
        }),
        prisma.paymentSubmission.findMany({
            where: { status: PaymentSubmissionStatus.REJECTED, verified_at: { gte: new Date(t - DAY_MS) } },
            select: { verified_at: true, booking: { select: { customer_id: true } } },
        }),
        prisma.paymentSubmission.findMany({
            where: { createdAt: { gte: new Date(t - RISK_LIMITS.sharedSenderWindowDays * DAY_MS) } },
            select: { sender_number: true, createdAt: true, booking: { select: { customer_id: true } } },
        }),
        prisma.session.findMany({
            where: { createdAt: { gte: new Date(t - RISK_LIMITS.sharedIpWindowDays * DAY_MS) }, ipAddress: { not: null }, user: { role: Role.CUSTOMER } },
            select: { ipAddress: true, createdAt: true, user: { select: { customer: { select: { id: true } } } } },
        }),
    ]);

    const spamWindowStart = t - DAY_MS;
    const signals: IRiskSignal[] = [
        ...detectBookingSpam(
            bookings
                .filter((b) => b.createdAt.getTime() >= spamWindowStart)
                .map((b) => ({ customer_id: b.customer_id, createdAt: b.createdAt, paid: b.payment_status === PaymentStatus.PAID || b.payment_status === PaymentStatus.REFUNDED })),
        ),
        ...detectManyCancellations(
            bookings.map((b) => ({
                customer_id: b.customer_id,
                createdAt: b.createdAt,
                cancelled: b.status === BookingStatus.CANCELLED,
                cancelled_at: b.cancelled_at,
                by_customer: b.cancelled_by_role === Role.CUSTOMER,
            })),
            now,
        ),
        ...detectRepeatedRejections(
            rejections.filter((r) => r.verified_at).map((r) => ({ customer_id: r.booking.customer_id, verified_at: r.verified_at! })),
            now,
        ),
        ...detectSharedSenderNumbers(submissions.map((s) => ({ sender_number: s.sender_number, customer_id: s.booking.customer_id, createdAt: s.createdAt }))),
        ...detectSharedIps(
            sessions
                .filter((s) => s.user.customer)
                .map((s) => ({ ip: s.ipAddress, customer_id: s.user.customer!.id, createdAt: s.createdAt })),
        ),
    ];

    const result: IScanResult = { signals: signals.length, created: 0, updated: 0, skipped: 0, by_rule: {} };
    for (const signal of signals) {
        const outcome = await raiseFlag(signal);
        result[outcome]++;
        result.by_rule[signal.rule] = (result.by_rule[signal.rule] ?? 0) + 1;
    }
    return result;
};

/* ------------------------------------ Admin ----------------------------------- */

export interface IListFlagsQuery {
    status?: RiskFlagStatus | "ALL";
    rule?: RiskRule;
    severity?: RiskSeverity;
    page?: number | undefined;
    limit?: number | undefined;
}

const listFlags = async (query: IListFlagsQuery) => {
    const { page, limit, skip } = calculatePagination({ page: query.page, limit: query.limit });
    const where: Prisma.RiskFlagWhereInput = {
        ...(query.status && query.status !== "ALL" ? { status: query.status } : query.status === "ALL" ? {} : { status: RiskFlagStatus.OPEN }),
        ...(query.rule ? { rule: query.rule } : {}),
        ...(query.severity ? { severity: query.severity } : {}),
    };
    const [rows, total, open, high, byRule] = await Promise.all([
        prisma.riskFlag.findMany({ where, orderBy: [{ status: "asc" }, { last_seen_at: "desc" }], skip, take: limit }),
        prisma.riskFlag.count({ where }),
        prisma.riskFlag.count({ where: { status: RiskFlagStatus.OPEN } }),
        prisma.riskFlag.count({ where: { status: RiskFlagStatus.OPEN, severity: RiskSeverity.HIGH } }),
        prisma.riskFlag.groupBy({ by: ["rule"], where: { status: RiskFlagStatus.OPEN }, _count: { _all: true } }),
    ]);
    // severity order inside the page: HIGH first
    const rank: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    const sorted = where.status === RiskFlagStatus.OPEN ? [...rows].sort((a, b) => rank[a.severity]! - rank[b.severity]!) : rows;
    return {
        meta: { page, limit, total },
        data: sorted,
        summary: { open, open_high: high, by_rule: Object.fromEntries(byRule.map((r) => [r.rule, r._count._all])) },
    };
};

const getFlag = async (id: string) => {
    const flag = await prisma.riskFlag.findUnique({ where: { id } });
    if (!flag) throw new AppError(status.NOT_FOUND, "Risk flag not found");
    const [user, reviewer] = await Promise.all([
        flag.user_id ? prisma.user.findUnique({ where: { id: flag.user_id }, select: { id: true, name: true, email: true, status: true, role: true, createdAt: true } }) : null,
        flag.reviewed_by ? prisma.user.findUnique({ where: { id: flag.reviewed_by }, select: { id: true, name: true } }) : null,
    ]);
    return { ...flag, user, reviewer };
};

const reviewFlag = async (id: string, adminId: string, payload: { action: "REVIEWED" | "DISMISSED" | "REOPEN"; note?: string | undefined }) => {
    const flag = await prisma.riskFlag.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!flag) throw new AppError(status.NOT_FOUND, "Risk flag not found");
    if (payload.action === "REOPEN") {
        if (flag.status === RiskFlagStatus.OPEN) throw new AppError(status.CONFLICT, "This flag is already open");
        return prisma.riskFlag.update({ where: { id }, data: { status: RiskFlagStatus.OPEN, reviewed_by: null, reviewed_at: null, review_note: payload.note ?? null } });
    }
    const updated = await prisma.riskFlag.updateMany({
        where: { id, status: RiskFlagStatus.OPEN },
        data: { status: payload.action, reviewed_by: adminId, reviewed_at: new Date(), review_note: payload.note ?? null },
    });
    if (updated.count !== 1) throw new AppError(status.CONFLICT, `This flag was already ${flag.status.toLowerCase()}`);
    return prisma.riskFlag.findUniqueOrThrow({ where: { id } });
};

export const riskService = { assertCanBook, flagDuplicateTrx, flagRepeatedRejections, runScan, listFlags, getFlag, reviewFlag, raiseFlag };
