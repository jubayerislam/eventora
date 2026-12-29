/**
 * A5 / B3 / C6 demo data, used by `pnpm seed:demo` (fresh data set) and `pnpm seed:demo --notifications`
 * (adds it to an existing demo data set). Idempotent.
 *
 * - B3: two flagged PENDING reviews (one abusive, one spam) are added for demo customers, then every PENDING demo
 *   review without a suggestion is analysed by the moderation agent (rules), so the admin review page shows badges;
 * - A5: a few in-app notifications for a demo customer, a demo owner and the admins (no emails are sent);
 * - C6: a handful of audit entries (event approval, payment verified, refund, settings change, owner approval).
 */
import { BookingStatus, EventStatus, ReviewStatus, Role } from "../../generated/prisma/enums.js";
import { prisma } from "../lib/prisma.js";
import { dispatchNotification } from "../module/notification/notification.dispatcher.js";
import { NotificationType } from "../module/notification/notification.events.js";
import { reviewModerationService } from "../module/review/reviewModeration.service.js";
import { AuditAction, IAuditContext, IAuditEntry, recordAudit } from "../module/audit/audit.service.js";

const DEMO_OWNER_EMAILS = [
    "tanvir@inanisurfclub.com",
    "nusrat@marinedriveadventures.com",
    "rafiq@stmartinseatours.com",
    "farhana@himchariparagliding.com",
    "mahmud@sonadiaecocamp.com",
    "sadia@laboniwatersports.com",
];

const FLAGGED_REVIEWS: { rating: number; comment: string }[] = [
    { rating: 1, comment: "Total scam! The guide was an idiot and the owner is a harami. শালা বাটপার সব!" },
    { rating: 5, comment: "Best price jet ski! Call now 01712-345678 or visit www.cheap-coxtours.xyz for discount" },
];

const DEMO_UA = "demo-seed";
const HOUR = 60 * 60 * 1000;

export const seedDemoNotifications = async (tag = "") => {
    const owners = await prisma.owner.findMany({
        where: { email: { in: DEMO_OWNER_EMAILS.map((e) => tag + e) } },
        select: { id: true, name: true, email: true, user_id: true },
    });
    if (owners.length === 0) {
        console.log("Demo notifications: no demo owners found.");
        return;
    }
    const ownerIds = owners.map((o) => o.id);

    // ---- B3: flagged reviews ----
    let flaggedCreated = 0;
    const alreadyFlagged = await prisma.review.count({ where: { comment: { in: FLAGGED_REVIEWS.map((r) => r.comment) } } });
    if (alreadyFlagged === 0) {
        const candidates = await prisma.booking.findMany({
            where: {
                status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
                event: { owner_id: { in: ownerIds } },
            },
            select: { event_id: true, customer_id: true },
            orderBy: { createdAt: "asc" },
            take: 200,
        });
        const existing = new Set(
            (await prisma.review.findMany({ where: { event: { owner_id: { in: ownerIds } } }, select: { event_id: true, customer_id: true } })).map(
                (r) => `${r.event_id}:${r.customer_id}`,
            ),
        );
        const used = new Set<string>();
        for (const c of candidates) {
            if (flaggedCreated >= FLAGGED_REVIEWS.length) break;
            const key = `${c.event_id}:${c.customer_id}`;
            if (existing.has(key) || used.has(key)) continue;
            used.add(key);
            const r = FLAGGED_REVIEWS[flaggedCreated]!;
            await prisma.review.create({
                data: { event_id: c.event_id, customer_id: c.customer_id, rating: r.rating, comment: r.comment, status: ReviewStatus.PENDING },
            });
            flaggedCreated++;
        }
    }
    const { analysed } = await reviewModerationService.analyzePending();

    // ---- A5: in-app notifications (dedupe keys keep it idempotent; no emails) ----
    const owner = owners[0]!;
    const customer = await prisma.booking.findFirst({
        where: { event: { owner_id: { in: ownerIds } }, status: BookingStatus.CONFIRMED },
        select: { id: true, event: { select: { title: true } }, customer: { select: { user_id: true, name: true } } },
        orderBy: { createdAt: "desc" },
    });
    const admins = await prisma.user.findMany({ where: { role: Role.ADMIN, isDeleted: false }, select: { id: true, name: true, email: true } });
    const pendingEvent = await prisma.event.findFirst({ where: { owner_id: { in: ownerIds } }, select: { id: true, title: true } });

    const messages = [
        ...(customer
            ? [
                  {
                      userId: customer.customer.user_id,
                      type: NotificationType.PAYMENT_VERIFIED,
                      title: "Payment verified, booking confirmed",
                      body: `${customer.event.title}: your bKash payment was verified. Your QR e-ticket is ready.`,
                      link: "/customer-dashboard/booking",
                      dedupeKey: `demo:${tag}payment-verified:${customer.id}`,
                  },
                  {
                      userId: customer.customer.user_id,
                      type: NotificationType.BOOKING_REMINDER,
                      title: "Reminder: your trip is coming up",
                      body: `${customer.event.title} starts within 24 hours. Please arrive 15 minutes early.`,
                      link: "/customer-dashboard/booking",
                      dedupeKey: `demo:${tag}reminder:${customer.id}`,
                  },
              ]
            : []),
        {
            userId: owner.user_id,
            type: NotificationType.NEW_BOOKING,
            title: "New confirmed booking",
            body: `${customer?.customer.name ?? "A customer"} booked ${customer?.event.title ?? "one of your events"}.`,
            link: "/owner-dashboard/booking",
            dedupeKey: `demo:${tag}new-booking:${owner.id}`,
        },
        {
            userId: owner.user_id,
            type: NotificationType.REFUND_DONE,
            title: "Refund marked as sent",
            body: "A refund of ৳1,200 to a customer has been recorded.",
            link: "/owner-dashboard/refunds",
            dedupeKey: `demo:${tag}refund:${owner.id}`,
        },
        ...admins.map((a) => ({
            userId: a.id,
            type: NotificationType.EVENT_PENDING,
            title: "New event waiting for approval",
            body: `${owner.name} submitted "${pendingEvent?.title ?? "a new event"}".`,
            link: "/admin-dashboard/event",
            dedupeKey: `demo:${tag}event-pending:${a.id}`,
        })),
    ];
    let notifications = 0;
    for (const m of messages) {
        const r = await dispatchNotification({ ...m, inApp: true }, { waitForDelivery: true });
        if (r.notificationId && !r.duplicate) notifications++;
    }

    // ---- C6: audit entries ----
    let audits = 0;
    const admin = admins[0];
    if (admin && (await prisma.auditLog.count({ where: { user_agent: DEMO_UA } })) === 0) {
        const ctx: IAuditContext = { actor: { id: admin.id, role: Role.ADMIN, name: admin.name, email: admin.email }, ip: "127.0.0.1", user_agent: DEMO_UA };
        const ownerCtx: IAuditContext = { actor: { id: owner.user_id, role: Role.OWNER, name: owner.name, email: owner.email }, ip: "127.0.0.1", user_agent: DEMO_UA };
        const events = await prisma.event.findMany({ where: { owner_id: { in: ownerIds }, status: EventStatus.APPROVED }, select: { id: true, title: true }, take: 2 });
        const entries: [IAuditContext, IAuditEntry][] = [
            ...events.map((e) => [ctx, { action: AuditAction.EVENT_STATUS_CHANGED, entity: "event", entity_id: e.id, before: { title: e.title, status: "PENDING" }, after: { status: "APPROVED" } }] as [IAuditContext, IAuditEntry]),
            [ctx, { action: AuditAction.OWNER_APPROVAL_CHANGED, entity: "owner", entity_id: owner.id, before: { name: owner.name, isApproved: false }, after: { isApproved: true } }],
            [ctx, { action: AuditAction.PAYMENT_SETTINGS_UPDATED, entity: "payment_settings", entity_id: "default", before: { hold_minutes: 30 }, after: { hold_minutes: 45 } }],
            [ownerCtx, { action: AuditAction.PAYMENT_VERIFIED, entity: "payment_submission", entity_id: customer?.id ?? null, before: { submission_status: "SUBMITTED", booking_status: "PAYMENT_SUBMITTED" }, after: { status: "CONFIRMED", payment_status: "PAID" } }],
            [ownerCtx, { action: AuditAction.REFUND_MARKED, entity: "booking", entity_id: customer?.id ?? null, before: { refund_status: "PENDING" }, after: { refund_status: "REFUNDED", refund_amount: 1200, refund_trx_id: "DEMO8REFUND" } }],
        ];
        for (const [c, e] of entries) {
            await recordAudit(c, e);
            audits++;
        }
        // spread the demo entries over the last few days
        const rows = await prisma.auditLog.findMany({ where: { user_agent: DEMO_UA }, select: { id: true }, orderBy: { createdAt: "asc" } });
        for (const [i, row] of rows.entries()) {
            await prisma.auditLog.update({ where: { id: row.id }, data: { createdAt: new Date(Date.now() - (rows.length - i) * 9 * HOUR) } });
        }
    }

    console.log(
        `Demo notifications: ${flaggedCreated} flagged review(s) added, ${analysed} review(s) analysed, ${notifications} notification(s), ${audits} audit entr${audits === 1 ? "y" : "ies"}.`,
    );
};
