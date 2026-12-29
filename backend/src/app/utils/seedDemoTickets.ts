/**
 * A3 demo data, used by `pnpm seed:demo` (fresh data set) and `pnpm seed:demo --tickets` (adds it to an
 * existing demo data set).
 *
 * - every CONFIRMED / COMPLETED paid demo booking gets a ticket code (the QR e-ticket);
 * - past COMPLETED bookings: most were checked in at the gate, a few are recorded as no-shows;
 * - "today" (Asia/Dhaka): a live slot of Tandem Paragliding Flight (Farhana Akter) with confirmed guests,
 *   two already checked in, plus one unpaid booking — so the check-in page has something to show.
 *   Idempotent per day: nothing is added when today's demo slot already exists.
 */
import { v7 as uuidv7 } from "uuid";
import { prisma } from "../lib/prisma.js";
import { BookingStatus, PaymentStatus, SlotStatus } from "../../generated/prisma/enums.js";
import { calculateTotal } from "./money.js";
import { generatePaymentReference } from "./manualPayment.js";
import { generateTicketCode } from "./ticket.js";

const MINUTE = 60 * 1000;
const DEMO_OWNER_EMAILS = [
    "tanvir@inanisurfclub.com",
    "nusrat@marinedriveadventures.com",
    "rafiq@stmartinseatours.com",
    "farhana@himchariparagliding.com",
    "mahmud@sonadiaecocamp.com",
    "sadia@laboniwatersports.com",
];
const TODAY_EVENT_TITLE = "Tandem Paragliding Flight";
const TODAY_OWNER_EMAIL = "farhana@himchariparagliding.com";

export const seedDemoTickets = async (tag = "") => {
    const owners = await prisma.owner.findMany({
        where: { email: { in: DEMO_OWNER_EMAILS.map((e) => tag + e) } },
        select: { id: true, email: true, user_id: true },
    });
    if (owners.length === 0) {
        console.log("Demo tickets: no demo owners found.");
        return { tickets: 0, checkedIn: 0, todayBookings: 0 };
    }
    const ownerUserByOwnerId = new Map(owners.map((o) => [o.id, o.user_id]));

    // ---- tickets for confirmed / completed paid bookings ----
    const eligible = await prisma.booking.findMany({
        where: {
            ticket_code: null,
            status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
            payment_status: PaymentStatus.PAID,
            event: { owner_id: { in: owners.map((o) => o.id) } },
        },
        select: { id: true, status: true, createdAt: true, event: { select: { owner_id: true } }, slot: { select: { start_at: true, end_at: true } } },
        orderBy: { createdAt: "asc" },
    });

    let tickets = 0;
    let checkedIn = 0;
    for (const [i, b] of eligible.entries()) {
        const issuedAt = new Date(Math.min(b.createdAt.getTime() + 5 * MINUTE, Date.now()));
        const past = b.status === BookingStatus.COMPLETED;
        // completed: 4 of 5 checked in at the gate (10–40 min before the start), every 5th a no-show
        const attendance = past
            ? i % 5 === 4
                ? { no_show_at: new Date(b.slot.start_at.getTime() + 30 * MINUTE), no_show_by: ownerUserByOwnerId.get(b.event.owner_id) ?? null }
                : {
                      checked_in_at: new Date(b.slot.start_at.getTime() - (10 + (i % 4) * 10) * MINUTE),
                      checked_in_by: ownerUserByOwnerId.get(b.event.owner_id) ?? null,
                  }
            : {};
        await prisma.booking.update({
            where: { id: b.id },
            data: { ticket_code: generateTicketCode(), ticket_issued_at: issuedAt, ...attendance },
        });
        tickets++;
        if ("checked_in_at" in attendance) checkedIn++;
    }

    // ---- today's live slot with guests ----
    const todayOwner = owners.find((o) => o.email === tag + TODAY_OWNER_EMAIL);
    const event = todayOwner
        ? await prisma.event.findFirst({
              where: { owner_id: todayOwner.id, title: TODAY_EVENT_TITLE, isDeleted: false },
              select: { id: true, per_person_price: true, capacity: true },
          })
        : null;
    const customers = await prisma.customer.findMany({
        where: { isDeleted: false, email: { endsWith: ".com" } },
        select: { id: true },
        orderBy: { createdAt: "asc" },
        take: 6,
    });

    let todayBookings = 0;
    if (todayOwner && event && customers.length > 0) {
        const now = Date.now();
        // started 30 minutes ago (rounded to 5 min), runs for 2 hours — check-in is open now
        const start = new Date(Math.floor((now - 30 * MINUTE) / (5 * MINUTE)) * 5 * MINUTE);
        const end = new Date(start.getTime() + 120 * MINUTE);
        const existing = await prisma.eventSlot.findFirst({
            where: { event_id: event.id, start_at: { gte: new Date(now - 12 * 60 * MINUTE), lte: new Date(now + 3 * 60 * MINUTE) }, bookings: { some: { ticket_code: { not: null } } } },
            select: { id: true },
        });
        if (!existing) {
            const plans = [
                { seats: 2, checkedInAgo: 25, status: BookingStatus.CONFIRMED },
                { seats: 1, checkedInAgo: 12, status: BookingStatus.CONFIRMED },
                { seats: 3, checkedInAgo: null, status: BookingStatus.CONFIRMED },
                { seats: 1, checkedInAgo: null, status: BookingStatus.CONFIRMED },
                { seats: 2, checkedInAgo: null, status: BookingStatus.PENDING },
            ];
            const seatsUsed = plans.reduce((sum, p) => sum + p.seats, 0);
            const capacity = Math.max(event.capacity, seatsUsed + 2);
            await prisma.$transaction(async (tx) => {
                const slot = await tx.eventSlot.create({
                    data: {
                        event_id: event.id,
                        start_at: start,
                        end_at: end,
                        capacity,
                        remaining_seats: capacity - seatsUsed,
                        status: SlotStatus.OPEN,
                    },
                });
                for (const [i, plan] of plans.entries()) {
                    const paid = plan.status === BookingStatus.CONFIRMED;
                    const createdAt = new Date(now - (3 - i * 0.3) * 24 * 60 * MINUTE);
                    const total = calculateTotal(event.per_person_price, plan.seats);
                    const booking = await tx.booking.create({
                        data: {
                            event_id: event.id,
                            slot_id: slot.id,
                            customer_id: customers[i % customers.length]!.id,
                            seats: plan.seats,
                            total_amount: total,
                            status: plan.status,
                            payment_status: paid ? PaymentStatus.PAID : PaymentStatus.UNPAID,
                            payment_reference: generatePaymentReference(),
                            expires_at: paid ? null : start,
                            ticket_code: paid ? generateTicketCode() : null,
                            ticket_issued_at: paid ? new Date(createdAt.getTime() + 10 * MINUTE) : null,
                            checked_in_at: plan.checkedInAgo ? new Date(now - plan.checkedInAgo * MINUTE) : null,
                            checked_in_by: plan.checkedInAgo ? todayOwner.user_id : null,
                            createdAt,
                        },
                    });
                    await tx.payment.create({
                        data: {
                            booking_id: booking.id,
                            amount: total,
                            transaction_id: uuidv7(),
                            status: booking.payment_status,
                            createdAt,
                        },
                    });
                    todayBookings++;
                    if (plan.checkedInAgo) checkedIn++;
                    if (paid) tickets++;
                }
            });
        }
    }

    console.log(`Demo tickets: ${tickets} ticket(s) issued, ${checkedIn} guest booking(s) checked in, ${todayBookings} booking(s) on today's live slot.`);
    return { tickets, checkedIn, todayBookings };
};
