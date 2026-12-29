import { Request } from "express";
import { Prisma } from "../../../generated/prisma/client.js";
import { Role } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { TListAuditQuery } from "./audit.validation.js";

/**
 * C6: audit log of sensitive admin / owner actions (who, what, which record, before → after, IP, time).
 * recordAudit never throws: an audit failure is logged and the action still succeeds.
 */
export const AuditAction = {
    EVENT_STATUS_CHANGED: "EVENT_STATUS_CHANGED",
    OWNER_APPROVAL_CHANGED: "OWNER_APPROVAL_CHANGED",
    OWNER_CREATED: "OWNER_CREATED",
    OWNER_DELETED: "OWNER_DELETED",
    PAYMENT_VERIFIED: "PAYMENT_VERIFIED",
    PAYMENT_REJECTED: "PAYMENT_REJECTED",
    REFUND_MARKED: "REFUND_MARKED",
    PAYMENT_SETTINGS_UPDATED: "PAYMENT_SETTINGS_UPDATED",
    PAYMENT_ACCOUNT_REVIEWED: "PAYMENT_ACCOUNT_REVIEWED",
    BOOKING_STATUS_CHANGED: "BOOKING_STATUS_CHANGED",
    SLOT_CANCELLED: "SLOT_CANCELLED",
    REVIEW_STATUS_CHANGED: "REVIEW_STATUS_CHANGED",
    REVIEW_DELETED: "REVIEW_DELETED",
} as const;

export interface IAuditActor {
    id?: string | null;
    role?: Role | null;
    name?: string | null;
    email?: string | null;
}

export interface IAuditEntry {
    action: string;
    entity: string;
    entity_id?: string | null;
    before?: unknown;
    after?: unknown;
}

export interface IAuditContext {
    actor: IAuditActor;
    ip?: string | null;
    user_agent?: string | null;
}

const toJson = (value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull =>
    value === undefined || value === null ? Prisma.DbNull : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue);

/** Actor, IP and user agent of an authenticated request. */
export const auditContextOf = (req: Request): IAuditContext => ({
    actor: { id: req.user?.id ?? null, role: req.user?.role ?? null, name: req.user?.name ?? null, email: req.user?.email ?? null },
    ip: (req.ip ?? req.socket?.remoteAddress ?? null)?.slice(0, 100) ?? null,
    user_agent: (req.get?.("user-agent") ?? null)?.slice(0, 300) ?? null,
});

export const recordAudit = async (ctx: IAuditContext | Request, entry: IAuditEntry) => {
    try {
        const c: IAuditContext = "actor" in ctx ? (ctx as IAuditContext) : auditContextOf(ctx as Request);
        await prisma.auditLog.create({
            data: {
                actor_id: c.actor.id ?? null,
                actor_role: c.actor.role ?? null,
                actor_name: c.actor.name ?? null,
                actor_email: c.actor.email ?? null,
                action: entry.action,
                entity: entry.entity,
                entity_id: entry.entity_id ?? null,
                before: toJson(entry.before),
                after: toJson(entry.after),
                ip: c.ip ?? null,
                user_agent: c.user_agent ?? null,
            },
        });
    } catch (error) {
        console.error(`[audit] ${entry.action} not recorded:`, (error as Error)?.message ?? error);
    }
};

const dateBound = (value: string | undefined, endOfDay: boolean) => {
    if (!value) return undefined;
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+06:00` : value);
    return Number.isNaN(d.getTime()) ? undefined : d;
};

const listAuditLogs = async (query: TListAuditQuery) => {
    const { page, limit, skip } = calculatePagination({ page: query.page, limit: query.limit ?? 25 });
    const and: Prisma.AuditLogWhereInput[] = [];
    if (query.action) and.push({ action: query.action });
    if (query.entity) and.push({ entity: query.entity });
    if (query.entity_id) and.push({ entity_id: query.entity_id });
    if (query.actor_id) and.push({ actor_id: query.actor_id });
    if (query.actor_role) and.push({ actor_role: query.actor_role });
    const from = dateBound(query.from, false);
    const to = dateBound(query.to, true);
    if (from || to) and.push({ createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } });
    const term = query.searchTerm?.trim();
    if (term) {
        and.push({
            OR: [
                { actor_name: { contains: term, mode: "insensitive" } },
                { actor_email: { contains: term, mode: "insensitive" } },
                { entity_id: { contains: term, mode: "insensitive" } },
                { action: { contains: term, mode: "insensitive" } },
            ],
        });
    }
    const where: Prisma.AuditLogWhereInput = and.length ? { AND: and } : {};
    const [data, total, actions, entities] = await Promise.all([
        prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip, take: limit }),
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
        prisma.auditLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
    ]);
    return {
        meta: { page, limit, total },
        filters: { actions: actions.map((a) => a.action), entities: entities.map((e) => e.entity) },
        data,
    };
};

export const auditService = { listAuditLogs };

/** Small "before" snapshots for controllers that only get the updated record back from their service. */
export const auditBefore = {
    event: (id: string) =>
        prisma.event.findUnique({ where: { id }, select: { title: true, status: true, isActive: true } }).catch(() => null),
    owner: (id: string) =>
        prisma.owner.findUnique({ where: { id }, select: { name: true, email: true, isApproved: true, isDeleted: true } }).catch(() => null),
    booking: (id: string) =>
        prisma.booking.findUnique({ where: { id }, select: { status: true, payment_status: true, refund_status: true } }).catch(() => null),
    slot: (id: string) =>
        prisma.eventSlot.findUnique({ where: { id }, select: { event_id: true, start_at: true, status: true, capacity: true } }).catch(() => null),
    paymentAccount: (id: string) =>
        prisma.paymentAccount.findUnique({ where: { id }, select: { method: true, number: true, status: true, owner_id: true } }).catch(() => null),
};
