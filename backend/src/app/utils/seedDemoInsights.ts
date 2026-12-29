/**
 * B4 / B5 / B8 / B7 demo data, used by `pnpm seed:demo` (fresh data set) and `pnpm seed:demo --insights`
 * (adds it to an existing demo data set).
 *
 * - 12 months of GENERATED booking history for the approved demo events (two past slots a week per event,
 *   COMPLETED + PAID bookings, ~8 % customer cancellations with refunds). Demand follows the Cox's Bazar
 *   season (Nov–Mar high, Jun–Sep monsoon low) and weekdays (Friday/Saturday busier), with seeded noise,
 *   so the forecast, weekday chart and price suggestions have something meaningful to show.
 *   This history is synthetic — say so when presenting the forecast (FEATURE_SPEC B5).
 * - B7: three customers paying from the same bKash number (real submissions → the scan raises the flag),
 *   plus example duplicate-TrxID, booking-spam and many-cancellations flags and one reviewed flag.
 *
 * Idempotent: the history is only generated when the demo events have no slot older than 120 days, and
 * risk flags merge into the existing open flag for the same subject.
 */
import { v7 as uuidv7 } from "uuid";
import { BookingStatus, EventStatus, PaymentMethod, PaymentReceiver, PaymentStatus, PaymentSubmissionStatus, RefundStatus, Role, RiskFlagStatus, SlotStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../lib/prisma.js";
import { calculateTotal } from "./money.js";
import { dhakaDateKey, dhakaLocalToUtc, dhakaTimeKey } from "./slotSchedule.js";
import { riskService } from "../module/risk/risk.service.js";
import { bookingSpamSignal, detectManyCancellations, duplicateTrxSignal } from "../module/risk/riskRules.js";

const DAY = 24 * 60 * 60 * 1000;
const DEMO_OWNER_EMAILS = [
    "tanvir@inanisurfclub.com",
    "nusrat@marinedriveadventures.com",
    "rafiq@stmartinseatours.com",
    "farhana@himchariparagliding.com",
    "sadia@laboniwatersports.com",
];
const HISTORY_WEEKS = 52;
const SHARED_SENDER = "01700000999";
const DEMO_RISK_TRX_PREFIX = "CWRISK";

/** Deterministic PRNG (mulberry32) so the demo looks the same on every machine. */
const rng = (seed: number) => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const SEASON_FACTOR = [1.25, 1.2, 1.05, 0.85, 0.75, 0.55, 0.45, 0.45, 0.6, 0.85, 1.1, 1.3]; // Jan..Dec
const WEEKDAY_FACTOR = [1.0, 0.8, 0.8, 0.85, 0.95, 1.35, 1.25]; // Sun..Sat

/** Days between booking and slot: mostly a few days ahead, sometimes two weeks. */
const leadDays = (random: () => number) => 0.3 + random() ** 1.5 * 14;
const DEMO_MARKER = { demo: "insights" };
const DEMO_UPCOMING_MARKER = { demo: "insights-upcoming" };

const chunk = <T>(rows: T[], size: number) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size));

const seedHistory = async (tag: string) => {
    const events = await prisma.event.findMany({
        where: {
            owner: { email: { in: DEMO_OWNER_EMAILS.map((e) => tag + e) }, isApproved: true },
            status: EventStatus.APPROVED,
            isActive: true,
            isDeleted: false,
            per_person_price: { gt: 0 },
        },
        select: { id: true, title: true, capacity: true, per_person_price: true, owner_id: true, slots: { select: { start_at: true }, orderBy: { start_at: "asc" }, take: 1 } },
        orderBy: { createdAt: "asc" },
    });
    if (events.length === 0) return { events: 0, slots: 0, bookings: 0 };
    const old = await prisma.eventSlot.count({ where: { event_id: { in: events.map((e) => e.id) }, start_at: { lt: new Date(Date.now() - 120 * DAY) } } });
    if (old > 0) return { events: events.length, slots: 0, bookings: 0, skipped: true };

    const customers = await prisma.customer.findMany({ where: { isDeleted: false, email: { endsWith: ".com" } }, select: { id: true }, orderBy: { createdAt: "asc" }, take: 12 });
    if (customers.length === 0) return { events: events.length, slots: 0, bookings: 0 };

    const random = rng(20261224);
    const now = Date.now();
    const slots: Array<{ id: string; event_id: string; start_at: Date; end_at: Date; capacity: number; remaining_seats: number; status: SlotStatus; createdAt: Date }> = [];
    const bookings: Array<Record<string, unknown>> = [];
    const payments: Array<Record<string, unknown>> = [];

    events.forEach((event, eventIndex) => {
        const time = event.slots[0] ? dhakaTimeKey(event.slots[0].start_at) : "08:00";
        const capacity = Math.max(4, event.capacity || 10);
        const popularity = 0.45 + (eventIndex % 4) * 0.08; // some events sell better than others
        const days = [5, [2, 6, 3, 0][eventIndex % 4]!]; // Friday + one other weekday
        for (let w = HISTORY_WEEKS; w >= 1; w--) {
            for (const dow of days) {
                // the local date `w` weeks ago on weekday `dow`
                const ref = new Date(now - w * 7 * DAY);
                const refDow = new Date(ref.getTime() + 6 * 3600 * 1000).getUTCDay();
                const day = new Date(ref.getTime() + (dow - refDow) * DAY);
                const start = dhakaLocalToUtc(dhakaDateKey(day), time);
                if (start.getTime() >= now - DAY) continue;
                const month = new Date(start.getTime() + 6 * 3600 * 1000).getUTCMonth();
                const growth = 0.9 + 0.15 * ((HISTORY_WEEKS - w) / HISTORY_WEEKS);
                const demand = popularity * SEASON_FACTOR[month]! * WEEKDAY_FACTOR[dow]! * growth * (0.8 + random() * 0.4);
                const target = Math.min(capacity, Math.max(0, Math.round(capacity * Math.min(1, demand))));

                const slotId = uuidv7();
                let kept = 0;
                let left = target;
                while (left > 0) {
                    const seats = Math.min(left, 1 + Math.floor(random() * 4));
                    left -= seats;
                    const createdAt = new Date(Math.min(start.getTime() - leadDays(random) * DAY, now - 3600 * 1000));
                    const cancelled = random() < 0.08;
                    const total = calculateTotal(event.per_person_price, seats);
                    const bookingId = uuidv7();
                    const customerId = customers[Math.floor(random() * customers.length)]!.id;
                    if (!cancelled) kept += seats;
                    bookings.push({
                        id: bookingId,
                        event_id: event.id,
                        slot_id: slotId,
                        customer_id: customerId,
                        seats,
                        total_amount: total,
                        status: cancelled ? BookingStatus.CANCELLED : BookingStatus.COMPLETED,
                        payment_status: cancelled ? PaymentStatus.REFUNDED : PaymentStatus.PAID,
                        createdAt,
                        updatedAt: createdAt,
                        ...(cancelled
                            ? {
                                  cancelled_at: new Date((createdAt.getTime() + start.getTime()) / 2),
                                  cancelled_by_role: Role.CUSTOMER,
                                  refund_amount: total,
                                  refund_percent: 100,
                                  refund_status: RefundStatus.REFUNDED,
                                  refunded_at: new Date((createdAt.getTime() + start.getTime()) / 2 + 3600 * 1000),
                              }
                            : {}),
                    });
                    payments.push({
                        booking_id: bookingId,
                        amount: total,
                        transaction_id: uuidv7(),
                        status: cancelled ? PaymentStatus.REFUNDED : PaymentStatus.PAID,
                        method: PaymentMethod.STRIPE,
                        receiver: PaymentReceiver.PLATFORM,
                        payment_gateway_data: DEMO_MARKER,
                        createdAt,
                        updatedAt: createdAt,
                    });
                }
                slots.push({
                    id: slotId,
                    event_id: event.id,
                    start_at: start,
                    end_at: new Date(start.getTime() + 2 * 3600 * 1000),
                    capacity,
                    remaining_seats: capacity - Math.min(capacity, kept),
                    status: SlotStatus.OPEN,
                    createdAt: new Date(start.getTime() - 30 * DAY),
                });
            }
        }
    });

    await prisma.$transaction(
        async (tx) => {
            for (const part of chunk(slots, 500)) await tx.eventSlot.createMany({ data: part });
            for (const part of chunk(bookings, 500)) await tx.booking.createMany({ data: part as never });
            for (const part of chunk(payments, 500)) await tx.payment.createMany({ data: part as never });
        },
        { timeout: 120_000, maxWait: 10_000 },
    );
    return { events: events.length, slots: slots.length, bookings: bookings.length };
};

/**
 * Bookings already made for the upcoming slots (next 21 days) of the demo events, with the same demand model
 * and lead times as the history, so "how full are the upcoming slots" (B4) is realistic.
 */
const seedUpcoming = async (tag: string) => {
    const already = await prisma.payment.count({ where: { payment_gateway_data: { equals: DEMO_UPCOMING_MARKER } } });
    if (already > 0) return 0;
    const now = Date.now();
    const slots = await prisma.eventSlot.findMany({
        where: {
            status: SlotStatus.OPEN,
            start_at: { gt: new Date(now + 3600 * 1000), lt: new Date(now + 21 * DAY) },
            event: { owner: { email: { in: DEMO_OWNER_EMAILS.map((e) => tag + e) }, isApproved: true }, status: EventStatus.APPROVED, isActive: true, isDeleted: false, per_person_price: { gt: 0 } },
        },
        select: { id: true, event_id: true, start_at: true, capacity: true, remaining_seats: true, event: { select: { per_person_price: true } } },
        orderBy: { start_at: "asc" },
    });
    const customers = await prisma.customer.findMany({ where: { isDeleted: false, email: { endsWith: ".com" } }, select: { id: true }, orderBy: { createdAt: "asc" }, take: 12 });
    if (slots.length === 0 || customers.length === 0) return 0;
    const eventIndex = new Map<string, number>();
    const random = rng(1224);
    let created = 0;
    for (const slot of slots) {
        if (!eventIndex.has(slot.event_id)) eventIndex.set(slot.event_id, eventIndex.size);
        const idx = eventIndex.get(slot.event_id)!;
        const local = new Date(slot.start_at.getTime() + 6 * 3600 * 1000);
        const demand = (0.45 + (idx % 4) * 0.08) * SEASON_FACTOR[local.getUTCMonth()]! * WEEKDAY_FACTOR[local.getUTCDay()]! * 1.05 * (0.8 + random() * 0.4);
        let left = Math.min(slot.remaining_seats, Math.round(slot.capacity * Math.min(1, demand)));
        const rows: Array<{ seats: number; createdAt: Date }> = [];
        while (left > 0) {
            const seats = Math.min(left, 1 + Math.floor(random() * 4));
            left -= seats;
            const createdAt = new Date(slot.start_at.getTime() - leadDays(random) * DAY);
            if (createdAt.getTime() < now) rows.push({ seats, createdAt }); // only bookings that would exist by now
        }
        const seatsUsed = rows.reduce((a, r) => a + r.seats, 0);
        if (seatsUsed === 0) continue;
        await prisma.$transaction(async (tx) => {
            const updated = await tx.eventSlot.updateMany({ where: { id: slot.id, status: SlotStatus.OPEN, remaining_seats: { gte: seatsUsed } }, data: { remaining_seats: { decrement: seatsUsed } } });
            if (updated.count !== 1) return;
            for (const r of rows) {
                const total = calculateTotal(slot.event.per_person_price, r.seats);
                const booking = await tx.booking.create({
                    data: {
                        event_id: slot.event_id,
                        slot_id: slot.id,
                        customer_id: customers[Math.floor(random() * customers.length)]!.id,
                        seats: r.seats,
                        total_amount: total,
                        status: BookingStatus.CONFIRMED,
                        payment_status: PaymentStatus.PAID,
                        createdAt: r.createdAt,
                    },
                });
                await tx.payment.create({
                    data: {
                        booking_id: booking.id,
                        amount: total,
                        transaction_id: uuidv7(),
                        status: PaymentStatus.PAID,
                        method: PaymentMethod.STRIPE,
                        receiver: PaymentReceiver.PLATFORM,
                        payment_gateway_data: DEMO_UPCOMING_MARKER,
                        createdAt: r.createdAt,
                    },
                });
                created++;
            }
        });
    }
    return created;
};

/** Three customers paying from one bKash number (real submissions, so the hourly scan finds it). */
const seedSharedSender = async () => {
    const exists = await prisma.paymentSubmission.count({ where: { trx_id: { startsWith: DEMO_RISK_TRX_PREFIX } } });
    if (exists > 0) return 0;
    const candidates = await prisma.booking.findMany({
        where: { status: BookingStatus.COMPLETED, payment_status: PaymentStatus.PAID, createdAt: { gte: new Date(Date.now() - 60 * DAY) }, payment_submissions: { none: {} } },
        select: { id: true, customer_id: true, total_amount: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 200,
    });
    const picked: typeof candidates = [];
    for (const b of candidates) {
        if (picked.length === 3) break;
        if (!picked.some((p) => p.customer_id === b.customer_id)) picked.push(b);
    }
    if (picked.length < 3) return 0;
    await prisma.paymentSubmission.createMany({
        data: picked.map((b, i) => ({
            booking_id: b.id,
            method: PaymentMethod.BKASH,
            trx_id: `${DEMO_RISK_TRX_PREFIX}${String(i + 1).padStart(4, "0")}`,
            sender_number: SHARED_SENDER,
            amount_claimed: b.total_amount,
            status: PaymentSubmissionStatus.CONFIRMED,
            verified_at: new Date(b.createdAt.getTime() + 3600 * 1000),
            createdAt: b.createdAt,
        })),
    });
    return picked.length;
};

const seedRiskFlags = async () => {
    const customers = await prisma.customer.findMany({ where: { isDeleted: false, email: { endsWith: ".com" } }, select: { id: true }, orderBy: { createdAt: "asc" }, take: 12 });
    if (customers.length < 4) return 0;
    const recent = await prisma.booking.findMany({ where: { status: BookingStatus.COMPLETED }, select: { id: true, customer_id: true }, orderBy: { createdAt: "desc" }, take: 2 });
    const now = new Date();
    let n = 0;

    if (recent.length === 2) {
        await riskService.raiseFlag(
            duplicateTrxSignal({
                method: "BKASH",
                trx_id: "9AB7C6D5E4",
                booking_id: recent[0]!.id,
                customer_id: customers[3]!.id,
                first_booking_id: recent[1]!.id,
                first_customer_id: customers[4]!.id,
                at: new Date(now.getTime() - 3 * 3600 * 1000),
            }),
        );
        n++;
    }
    await riskService.raiseFlag(bookingSpamSignal(customers[5]!.id, 7, new Date(now.getTime() - 26 * 3600 * 1000), new Date(now.getTime() - 25.2 * 3600 * 1000), true));
    n++;
    const [cancel] = detectManyCancellations(
        Array.from({ length: 7 }, (_, i) => ({
            customer_id: customers[6]!.id,
            createdAt: new Date(now.getTime() - (i + 2) * DAY),
            cancelled: i < 6,
            cancelled_at: i < 6 ? new Date(now.getTime() - (i + 1) * DAY) : null,
            by_customer: i % 3 !== 0,
        })),
        now,
    );
    if (cancel) {
        await riskService.raiseFlag(cancel);
        n++;
    }

    // an already reviewed flag, to show the history
    const reviewedKey = "SHARED_IP:103.98.12.40";
    if ((await prisma.riskFlag.count({ where: { dedup_key: reviewedKey } })) === 0) {
        const admin = await prisma.user.findFirst({ where: { role: Role.ADMIN }, select: { id: true } });
        await prisma.riskFlag.create({
            data: {
                rule: "SHARED_IP",
                severity: "LOW",
                status: RiskFlagStatus.REVIEWED,
                dedup_key: reviewedKey,
                subject_type: "ip",
                subject_id: "103.98.12.40",
                subject_label: "103.98.12.40",
                title: "3 customer accounts signed in from 103.98.12.40",
                details: { ip: "103.98.12.40", accounts: 3, sessions: 5, window_days: 30 },
                first_seen_at: new Date(now.getTime() - 9 * DAY),
                last_seen_at: new Date(now.getTime() - 8 * DAY),
                reviewed_by: admin?.id ?? null,
                reviewed_at: new Date(now.getTime() - 7 * DAY),
                review_note: "Hotel Wi-Fi in Kolatoli — a family booking together. No action needed.",
            },
        });
        n++;
    }
    return n;
};

export const seedDemoInsights = async (tag = "") => {
    const history = await seedHistory(tag);
    if (history.skipped) console.log(`Demo insights: booking history already present for ${history.events} event(s).`);
    else console.log(`Demo insights: generated ${history.slots} past slots and ${history.bookings} bookings (12 months, synthetic) for ${history.events} event(s).`);

    const upcoming = await seedUpcoming(tag);
    if (upcoming) console.log(`Demo insights: ${upcoming} paid booking(s) on the upcoming slots (next 21 days).`);

    const shared = await seedSharedSender();
    const flags = await seedRiskFlags();
    const scan = await riskService.runScan();
    console.log(`Demo risk flags: ${flags} example flag(s), ${shared ? `${shared} shared-sender payments, ` : ""}scan → ${scan.created} new / ${scan.updated} updated.`);
};
