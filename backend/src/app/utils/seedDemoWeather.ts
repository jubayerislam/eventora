/**
 * B2 demo data, used by `pnpm seed:demo` (fresh data set) and `pnpm seed:demo --weather` (adds it to an
 * existing demo data set).
 *
 * - the next "Sunrise Surf Session" slot (Inani Surf Club, tanvir@inanisurfclub.com) is marked 🔴 UNSAFE
 *   (waves 2.8 m) and gets two paid bKash bookings if it has none, so the owner can try "Cancel & refund";
 * - the next "Coral Snorkeling Experience" slot (St. Martin Sea Tours) is marked 🟡 CAUTION (waves 1.8 m).
 *
 * The rows look exactly like an agent run (same rules, same template text) and the agent's last run time is
 * set to now, so they stay visible until the next scheduled run (interval in the admin's weather settings,
 * 3 h by default) replaces them with the live Open-Meteo forecast.
 */
import { v7 as uuidv7 } from "uuid";
import { Prisma } from "../../generated/prisma/client.js";
import { BookingStatus, PaymentMethod, PaymentReceiver, PaymentStatus, PaymentSubmissionStatus, SlotStatus } from "../../generated/prisma/enums.js";
import { prisma } from "../lib/prisma.js";
import { calculateTotal } from "./money.js";
import { generatePaymentReference } from "./manualPayment.js";
import { generateTicketCode } from "./ticket.js";
import { getWeatherSettings, thresholdsOf, WEATHER_SETTINGS_ID } from "../module/weather/weather.service.js";
import { assessRisk, IWindowMetrics } from "../module/weather/weatherRules.js";
import { templateMessage } from "../module/weather/weatherMessage.js";

const HOUR = 60 * 60 * 1000;

const DEMO_ALERTS: { ownerEmail: string; title: string; location: { key: string; name: string }; metrics: IWindowMetrics; addBookings: boolean }[] = [
    {
        ownerEmail: "tanvir@inanisurfclub.com",
        title: "Sunrise Surf Session",
        location: { key: "inani", name: "Inani" },
        metrics: { wave_m: 2.8, wind_kmh: 38, gust_kmh: 52, rain_prob: 40, rain_mm: 0.4, thunder: false, hours: 3 },
        addBookings: true,
    },
    {
        ownerEmail: "rafiq@stmartinseatours.com",
        title: "Coral Snorkeling Experience",
        location: { key: "st-martin", name: "St. Martin's Island" },
        metrics: { wave_m: 1.8, wind_kmh: 24, gust_kmh: 33, rain_prob: 35, rain_mm: 0, thunder: false, hours: 3 },
        addBookings: false,
    },
];

const ACTIVE = [BookingStatus.PENDING, BookingStatus.PAYMENT_SUBMITTED, BookingStatus.CONFIRMED];

/** Two paid bKash bookings (owner-received) on the slot. */
const addPaidBookings = async (slot: { id: string; event_id: string; remaining_seats: number }, owner: { id: string; user_id: string }, price: number) => {
    const plans = [2, 1].filter((_, i, arr) => arr.slice(0, i + 1).reduce((a, b) => a + b, 0) <= slot.remaining_seats);
    if (plans.length === 0) return 0;
    const customers = await prisma.customer.findMany({
        where: { isDeleted: false, email: { endsWith: ".com" } },
        select: { id: true, phone_number: true },
        orderBy: { createdAt: "asc" },
        skip: 6,
        take: plans.length,
    });
    if (customers.length < plans.length) return 0;
    const account = await prisma.paymentAccount.findFirst({
        where: { owner_id: owner.id, method: PaymentMethod.BKASH, isDeleted: false },
        select: { id: true },
    });

    const seatsUsed = plans.reduce((a, b) => a + b, 0);
    await prisma.$transaction(async (tx) => {
        const updated = await tx.eventSlot.updateMany({
            where: { id: slot.id, status: SlotStatus.OPEN, remaining_seats: { gte: seatsUsed } },
            data: { remaining_seats: { decrement: seatsUsed } },
        });
        if (updated.count !== 1) throw new Error("Demo weather slot has no free seats");
        for (const [i, seats] of plans.entries()) {
            const total = calculateTotal(price, seats);
            const createdAt = new Date(Date.now() - (30 - i * 5) * HOUR);
            const booking = await tx.booking.create({
                data: {
                    event_id: slot.event_id,
                    slot_id: slot.id,
                    customer_id: customers[i]!.id,
                    seats,
                    total_amount: total,
                    status: BookingStatus.CONFIRMED,
                    payment_status: PaymentStatus.PAID,
                    payment_reference: generatePaymentReference(),
                    ticket_code: generateTicketCode(),
                    ticket_issued_at: new Date(createdAt.getTime() + 20 * 60 * 1000),
                    createdAt,
                },
            });
            await tx.payment.create({
                data: {
                    booking_id: booking.id,
                    amount: total,
                    transaction_id: uuidv7(),
                    status: PaymentStatus.PAID,
                    method: PaymentMethod.BKASH,
                    receiver: PaymentReceiver.OWNER,
                    createdAt,
                },
            });
            await tx.paymentSubmission.create({
                data: {
                    booking_id: booking.id,
                    account_id: account?.id ?? null,
                    method: PaymentMethod.BKASH,
                    trx_id: `WX${uuidv7().replace(/-/g, "").slice(-8).toUpperCase()}`,
                    sender_number: customers[i]!.phone_number ?? `0171${String(1000000 + i * 7919).slice(-7)}`,
                    amount_claimed: total,
                    status: PaymentSubmissionStatus.CONFIRMED,
                    verified_by: owner.user_id,
                    verified_at: new Date(createdAt.getTime() + 15 * 60 * 1000),
                    createdAt,
                },
            });
        }
    });
    return plans.length;
};

export const seedDemoWeather = async (tag = "") => {
    const settings = await getWeatherSettings();
    const thresholds = thresholdsOf(settings);
    const now = new Date();
    let alerts = 0;
    let bookings = 0;

    for (const demo of DEMO_ALERTS) {
        const owner = await prisma.owner.findUnique({ where: { email: tag + demo.ownerEmail }, select: { id: true, user_id: true } });
        if (!owner) continue;
        const event = await prisma.event.findFirst({
            where: { owner_id: owner.id, title: demo.title, isDeleted: false },
            select: { id: true, title: true, per_person_price: true },
        });
        if (!event) continue;
        // next slot 3–48 h ahead
        const slot = await prisma.eventSlot.findFirst({
            where: { event_id: event.id, status: SlotStatus.OPEN, start_at: { gt: new Date(now.getTime() + 3 * HOUR), lte: new Date(now.getTime() + 48 * HOUR) } },
            orderBy: { start_at: "asc" },
            select: { id: true, event_id: true, start_at: true, remaining_seats: true },
        });
        if (!slot) continue;

        if (demo.addBookings) {
            const active = await prisma.booking.count({ where: { slot_id: slot.id, status: { in: ACTIVE }, payment_status: PaymentStatus.PAID } });
            if (active === 0) bookings += await addPaidBookings(slot, owner, event.per_person_price);
        }

        const paid = await prisma.booking.findMany({
            where: { slot_id: slot.id, status: { in: ACTIVE } },
            select: { total_amount: true, payment_status: true, status: true },
        });
        const refundTotal = paid
            .filter((b) => b.payment_status === PaymentStatus.PAID || b.status === BookingStatus.PAYMENT_SUBMITTED)
            .reduce((sum, b) => sum + b.total_amount, 0);

        const assessment = assessRisk(demo.metrics, settings.signal_level, thresholds);
        const message = templateMessage({
            level: assessment.level,
            event_title: event.title,
            slot_start: slot.start_at,
            location_name: demo.location.name,
            reasons: assessment.reasons,
            active_bookings: paid.length,
            refund_total: refundTotal,
            stale: false,
        });
        const fields = {
            event_id: event.id,
            level: assessment.level,
            reasons: assessment.reasons.map((r) => r.en),
            reasons_bn: assessment.reasons.map((r) => r.bn),
            message_en: message.en,
            message_bn: message.bn,
            metrics: demo.metrics as unknown as Prisma.InputJsonValue,
            signal_level: settings.signal_level,
            location_key: demo.location.key,
            location_name: demo.location.name,
            forecast_at: now,
            assessed_at: now,
            stale: false,
            stale_reason: null,
            status: "OPEN" as const,
            decided_by: null,
            decided_at: null,
            decided_level: null,
            decision_note: null,
        };
        await prisma.safetyAlert.upsert({ where: { slot_id: slot.id }, create: { slot_id: slot.id, ...fields }, update: fields });
        await prisma.aiLog.create({
            data: {
                agent: "weather",
                action: "assess_slot",
                provider: "demo-seed",
                ref_type: "slot",
                ref_id: slot.id,
                input: { event: event.title, start_at: slot.start_at, location: demo.location.key, metrics: demo.metrics } as unknown as Prisma.InputJsonValue,
                output: { level: assessment.level, reasons: fields.reasons },
            },
        });
        alerts++;
    }

    if (alerts > 0) {
        await prisma.weatherSettings.update({ where: { id: WEATHER_SETTINGS_ID }, data: { last_run_at: now, last_run_ok: true, last_run_error: null } });
    }
    console.log(`Demo weather: ${alerts} sea-safety alert(s) (UNSAFE + CAUTION), ${bookings} paid booking(s) added to the unsafe slot.`);
    return { alerts, bookings };
};
