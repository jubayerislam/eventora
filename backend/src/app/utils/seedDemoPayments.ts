/**
 * A2 / A6 demo data, used by `pnpm seed:demo` (fresh data set) and `pnpm seed:demo --payments`
 * (adds it to an existing demo data set). Idempotent: accounts are only created when missing and the demo
 * bookings only when no demo TrxID exists yet.
 *
 * - approved demo owners get APPROVED bKash / Nagad (/ Rocket) accounts with placeholder QR images;
 * - an unapproved owner gets a PENDING account (admin approvals page);
 * - the platform gets an approved bKash merchant account (used in PLATFORM receiver mode);
 * - a few bookings wait in PAYMENT_SUBMITTED (Payments to verify page, one of them overdue);
 * - one cancelled booking has a refund due and one was refunded (Refunds page).
 */
import { createHash } from "node:crypto";
import { v7 as uuidv7 } from "uuid";
import { prisma } from "../lib/prisma.js";
import {
    BookingStatus,
    EventStatus,
    PaymentAccountStatus,
    PaymentAccountType,
    PaymentMethod,
    PaymentReceiver,
    PaymentStatus,
    PaymentSubmissionStatus,
    RefundStatus,
    Role,
    SlotStatus,
} from "../../generated/prisma/enums.js";
import { calculateTotal } from "./money.js";
import { generatePaymentReference } from "./manualPayment.js";

const MINUTE = 60 * 1000;

const METHOD_COLOR: Record<string, string> = { BKASH: "#E2136E", NAGAD: "#F6921E", ROCKET: "#8C3494" };

/**
 * A QR-looking placeholder (not scannable) as an inline SVG data URL: three finder patterns plus a
 * deterministic module pattern derived from the number, and a "DEMO QR" label in the method colour.
 */
export const placeholderQrDataUrl = (method: string, number: string): string => {
    const size = 25;
    const cell = 8;
    const hash = createHash("sha256").update(`${method}:${number}`).digest();
    const isFinder = (x: number, y: number) =>
        (x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8);
    let rects = "";
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (isFinder(x, y)) continue;
            const bit = (hash[(x * 7 + y * 13) % hash.length]! >> ((x + y) % 8)) & 1;
            if (bit) rects += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}"/>`;
        }
    }
    const finder = (x: number, y: number) =>
        `<rect x="${x * cell}" y="${y * cell}" width="${7 * cell}" height="${7 * cell}"/>` +
        `<rect x="${(x + 1) * cell}" y="${(y + 1) * cell}" width="${5 * cell}" height="${5 * cell}" fill="#fff"/>` +
        `<rect x="${(x + 2) * cell}" y="${(y + 2) * cell}" width="${3 * cell}" height="${3 * cell}"/>`;
    const px = size * cell;
    const color = METHOD_COLOR[method] ?? "#111827";
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 ${px + 32} ${px + 64}" width="${px + 32}" height="${px + 64}">` +
        `<rect x="-16" y="-16" width="${px + 32}" height="${px + 64}" rx="12" fill="#fff"/>` +
        `<g fill="#111827">${rects}${finder(0, 0)}${finder(size - 7, 0)}${finder(0, size - 7)}</g>` +
        `<text x="${px / 2}" y="${px + 34}" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${color}">` +
        `DEMO QR · ${method}</text></svg>`;
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
};

interface DemoAccount {
    method: PaymentMethod;
    type: PaymentAccountType;
    number: string;
}

/** owner e-mail → accounts. Owners not approved by the admin get a PENDING account. */
const OWNER_ACCOUNTS: Record<string, { status: PaymentAccountStatus; accounts: DemoAccount[] }> = {
    "tanvir@inanisurfclub.com": {
        status: PaymentAccountStatus.APPROVED,
        accounts: [
            { method: PaymentMethod.BKASH, type: PaymentAccountType.MERCHANT, number: "01711234567" },
            { method: PaymentMethod.NAGAD, type: PaymentAccountType.PERSONAL, number: "01711234567" },
            { method: PaymentMethod.ROCKET, type: PaymentAccountType.PERSONAL, number: "017112345674" },
        ],
    },
    "nusrat@marinedriveadventures.com": {
        status: PaymentAccountStatus.APPROVED,
        accounts: [
            { method: PaymentMethod.BKASH, type: PaymentAccountType.PERSONAL, number: "01812345678" },
            { method: PaymentMethod.NAGAD, type: PaymentAccountType.MERCHANT, number: "01812345678" },
        ],
    },
    "rafiq@stmartinseatours.com": {
        status: PaymentAccountStatus.APPROVED,
        accounts: [
            { method: PaymentMethod.BKASH, type: PaymentAccountType.MERCHANT, number: "01913456789" },
            { method: PaymentMethod.ROCKET, type: PaymentAccountType.PERSONAL, number: "019134567891" },
        ],
    },
    "farhana@himchariparagliding.com": {
        status: PaymentAccountStatus.APPROVED,
        accounts: [{ method: PaymentMethod.BKASH, type: PaymentAccountType.PERSONAL, number: "01614567890" }],
    },
    "mahmud@sonadiaecocamp.com": {
        status: PaymentAccountStatus.PENDING,
        accounts: [{ method: PaymentMethod.BKASH, type: PaymentAccountType.PERSONAL, number: "01515678901" }],
    },
};

const PLATFORM_ACCOUNT: DemoAccount = { method: PaymentMethod.BKASH, type: PaymentAccountType.MERCHANT, number: "01700000000" };

const DEMO_TRX_PREFIX = "DEMO";

export const seedDemoPayments = async (tag = "") => {
    await prisma.paymentSettings.upsert({ where: { id: "default" }, create: { id: "default" }, update: {} });
    const admin = await prisma.user.findFirst({ where: { role: Role.ADMIN }, select: { id: true } });

    let accountsCreated = 0;
    const ensureAccount = async (ownerId: string | null, holder: string, account: DemoAccount, accountStatus: PaymentAccountStatus) => {
        const existing = await prisma.paymentAccount.findFirst({
            where: { owner_id: ownerId, method: account.method, isDeleted: false },
            select: { id: true },
        });
        if (existing) return existing.id;
        const approved = accountStatus === PaymentAccountStatus.APPROVED;
        const created = await prisma.paymentAccount.create({
            data: {
                owner_id: ownerId,
                method: account.method,
                account_type: account.type,
                number: account.number,
                holder_name: holder,
                qr_image_url: placeholderQrDataUrl(account.method, account.number),
                status: accountStatus,
                reviewed_by: approved ? (admin?.id ?? null) : null,
                reviewed_at: approved ? new Date() : null,
            },
            select: { id: true },
        });
        accountsCreated++;
        return created.id;
    };

    await ensureAccount(null, "Eventora Platform", PLATFORM_ACCOUNT, PaymentAccountStatus.APPROVED);

    const owners = await prisma.owner.findMany({
        where: { email: { in: Object.keys(OWNER_ACCOUNTS).map((e) => tag + e) }, isDeleted: false },
        select: { id: true, email: true, name: true },
    });
    const accountByOwnerMethod = new Map<string, string>();
    for (const owner of owners) {
        const plan = OWNER_ACCOUNTS[owner.email.slice(tag.length)]!;
        for (const account of plan.accounts) {
            const id = await ensureAccount(owner.id, owner.name, account, plan.status);
            accountByOwnerMethod.set(`${owner.id}:${account.method}`, id);
        }
    }

    // ---- bookings for the verify / refunds pages (only once) ----
    const already = await prisma.paymentSubmission.count({ where: { trx_id: { startsWith: DEMO_TRX_PREFIX } } });
    if (already > 0) {
        console.log(`Demo payments: ${accountsCreated} account(s) added; demo payment bookings already present.`);
        return { accountsCreated, submissions: 0 };
    }

    const approvedOwnerIds = owners.filter((o) => OWNER_ACCOUNTS[o.email.slice(tag.length)]!.status === PaymentAccountStatus.APPROVED).map((o) => o.id);
    const slots = await prisma.eventSlot.findMany({
        where: {
            status: SlotStatus.OPEN,
            start_at: { gt: new Date(Date.now() + 3 * 24 * 60 * MINUTE) },
            remaining_seats: { gte: 3 },
            event: { owner_id: { in: approvedOwnerIds }, status: EventStatus.APPROVED, isActive: true, isDeleted: false, per_person_price: { gt: 0 } },
        },
        include: { event: { select: { id: true, owner_id: true, per_person_price: true } } },
        orderBy: { start_at: "asc" },
        take: 200,
    });
    const customers = await prisma.customer.findMany({
        where: { isDeleted: false, email: { endsWith: ".com" } },
        select: { id: true, phone_number: true },
        orderBy: { createdAt: "asc" },
        take: 8,
    });
    if (slots.length === 0 || customers.length === 0) {
        console.log(`Demo payments: ${accountsCreated} account(s) added; no future slots/customers for demo bookings.`);
        return { accountsCreated, submissions: 0 };
    }

    // pick slots of different events
    const seenEvents = new Set<string>();
    const picked = slots.filter((s) => (seenEvents.has(s.event.id) ? false : (seenEvents.add(s.event.id), true)));

    const plans: { kind: "submitted" | "refund_due" | "refunded"; method: PaymentMethod; seats: number; agoMin: number }[] = [
        { kind: "submitted", method: PaymentMethod.BKASH, seats: 2, agoMin: 12 },
        { kind: "submitted", method: PaymentMethod.NAGAD, seats: 1, agoMin: 45 },
        { kind: "submitted", method: PaymentMethod.BKASH, seats: 3, agoMin: 95 },
        { kind: "submitted", method: PaymentMethod.ROCKET, seats: 2, agoMin: 190 },
        { kind: "refund_due", method: PaymentMethod.BKASH, seats: 2, agoMin: 60 * 26 },
        { kind: "refunded", method: PaymentMethod.NAGAD, seats: 1, agoMin: 60 * 50 },
    ];

    let submissions = 0;
    for (const [i, plan] of plans.entries()) {
        // a slot whose owner has an account for this method
        const slot = picked.find((s, j) => j >= i && accountByOwnerMethod.has(`${s.event.owner_id}:${plan.method}`)) ??
            picked.find((s) => accountByOwnerMethod.has(`${s.event.owner_id}:${plan.method}`));
        if (!slot) continue;
        const accountId = accountByOwnerMethod.get(`${slot.event.owner_id}:${plan.method}`)!;
        const customer = customers[i % customers.length]!;
        const createdAt = new Date(Date.now() - plan.agoMin * MINUTE);
        const total = calculateTotal(slot.event.per_person_price, plan.seats);
        const sender = `0181${String(5550000 + i * 1111).padStart(7, "0")}`;
        const trxId = `${DEMO_TRX_PREFIX}${(7 + i).toString(36).toUpperCase()}${String(482910 + i * 7919).slice(0, 6)}`;
        const holdsSeats = plan.kind === "submitted";

        await prisma.$transaction(async (tx) => {
            if (holdsSeats) {
                const seat = await tx.eventSlot.updateMany({
                    where: { id: slot.id, status: SlotStatus.OPEN, remaining_seats: { gte: plan.seats } },
                    data: { remaining_seats: { decrement: plan.seats } },
                });
                if (seat.count !== 1) return;
            }
            const refundAmount = plan.kind === "refund_due" ? Math.round(total * 0.5 * 100) / 100 : total;
            const booking = await tx.booking.create({
                data: {
                    event_id: slot.event.id,
                    slot_id: slot.id,
                    customer_id: customer.id,
                    seats: plan.seats,
                    total_amount: total,
                    status: holdsSeats ? BookingStatus.PAYMENT_SUBMITTED : BookingStatus.CANCELLED,
                    payment_status:
                        plan.kind === "submitted" ? PaymentStatus.UNPAID : plan.kind === "refunded" ? PaymentStatus.REFUNDED : PaymentStatus.PAID,
                    payment_reference: generatePaymentReference(),
                    createdAt,
                    ...(holdsSeats
                        ? {}
                        : {
                              cancelled_at: new Date(createdAt.getTime() + 30 * MINUTE),
                              cancelled_by_role: Role.CUSTOMER,
                              refund_amount: refundAmount,
                              refund_percent: plan.kind === "refund_due" ? 50 : 100,
                              refund_status: plan.kind === "refund_due" ? RefundStatus.PENDING : RefundStatus.REFUNDED,
                              refund_to_number: sender,
                              ...(plan.kind === "refunded"
                                  ? { refund_trx_id: `RF${String(91827364 + i)}`, refunded_at: new Date(createdAt.getTime() + 90 * MINUTE) }
                                  : {}),
                          }),
                },
            });
            await tx.payment.create({
                data: {
                    booking_id: booking.id,
                    amount: total,
                    transaction_id: uuidv7(),
                    status: booking.payment_status,
                    method: plan.method,
                    receiver: PaymentReceiver.OWNER,
                    createdAt,
                },
            });
            await tx.paymentSubmission.create({
                data: {
                    booking_id: booking.id,
                    account_id: accountId,
                    method: plan.method,
                    trx_id: trxId,
                    sender_number: sender,
                    amount_claimed: total,
                    status: holdsSeats ? PaymentSubmissionStatus.SUBMITTED : PaymentSubmissionStatus.CONFIRMED,
                    verified_at: holdsSeats ? null : new Date(createdAt.getTime() + 10 * MINUTE),
                    createdAt: new Date(createdAt.getTime() + 3 * MINUTE),
                },
            });
            submissions++;
        });
    }

    console.log(`Demo payments: ${accountsCreated} account(s) added, ${submissions} demo payment booking(s) created.`);
    return { accountsCreated, submissions };
};
