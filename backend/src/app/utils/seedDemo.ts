/**
 * `pnpm seed:demo` — professional demo data for local development / presentations.
 *
 * Creates 6 businesses (owners), 12 customers, 14 events with date/time slots (past + next 30 days),
 * ~45 bookings with payments and ~24 reviews (event ratings recalculated from APPROVED reviews).
 *
 * - Idempotent: does nothing when the first demo owner already exists
 *   (`--top-up-slots` then adds the next 30 days of slots to the existing demo events,
 *   `--payments` adds the A2/A6 demo data: payment accounts, payments to verify, refunds;
 *   `--tickets` adds the A3 demo data: QR e-tickets, past check-ins / no-shows and a live slot for today,
 *   `--weather` adds the B2 demo data: an UNSAFE (with paid bookings) and a CAUTION sea-safety alert,
 *   `--discovery` adds the A4/B1/C10 demo data: categories, tags, map pins and pre-computed recommendations).
 *   `--images` replaces the photos of the demo events with the current set.
 *   `--insights` adds the B4/B5/B8/B7 demo data: 12 months of synthetic booking history + example risk flags.
 * - Refuses to run when NODE_ENV=production unless `--force` is passed.
 * - Every demo user can log in: owners `Owner@12345`, customers `Customer@123` (e-mail already verified).
 *   Passwords are hashed with Better Auth's own password hasher, exactly like a normal sign-up.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { BookingStatus, EventStatus, PaymentStatus, ReviewStatus, Role, SlotStatus } from "../../generated/prisma/enums.js";
import { dhakaDateKey, dhakaLocalToUtc } from "./slotSchedule.js";
import { calculateTotal } from "./money.js";
import { seedDemoPayments } from "./seedDemoPayments.js";
import { seedDemoTickets } from "./seedDemoTickets.js";
import { seedDemoWeather } from "./seedDemoWeather.js";
import { seedDemoInsights } from "./seedDemoInsights.js";
import { seedDemoPlatform } from "./seedDemoPlatform.js";
import { seedDemoDiscovery } from "./seedDemoDiscovery.js";
import { seedDemoNotifications } from "./seedDemoNotifications.js";

/**
 * `--dry-run`: builds the whole data set inside a transaction with prefixed e-mails / business names
 * and rolls it back at the end — validates the seed against a database that already has demo data.
 */
const DRY_RUN = process.argv.includes("--dry-run");
const TAG = DRY_RUN ? "dryrun-" : "";

class DryRunRollback extends Error {
    constructor(public summary: { bookingCount: number; reviewCount: number; slotCount: number }) {
        super("dry run");
    }
}

const OWNER_PASSWORD = "Owner@12345";
const CUSTOMER_PASSWORD = "Customer@123";

const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=80`;
/** Real photos of Cox's Bazar served by the web client (credits: /photo-credits). */
const place = (name: string) => `/images/places/${name}.webp`;
const IMAGES = {
    surf: [img("photo-1502680390469-be75c86b636f"), place("inani-1")],
    wave: [img("photo-1505228395891-9a51e7e86bf6"), place("inani-2")],
    surfCamp: [img("photo-1519046904884-53103b34b206"), place("inani-1")],
    cycling: [place("marine-2"), place("marine-1"), place("marine-3")],
    jeep: [place("himchari-4"), place("himchari-1"), place("himchari-2")],
    cleanup: [place("cox-3"), place("cox-1")],
    island: [place("stmartin-1"), place("stmartin-2"), place("stmartin-3")],
    dive: [img("photo-1544551763-46a013bb70d5"), place("stmartin-3")],
    islandStay: [place("stmartin-2"), place("stmartin-1")],
    paragliding: [place("paragliding"), place("himchari-2")],
    kayak: [img("photo-1505228395891-9a51e7e86bf6"), place("moon-boats")],
    jetski: [place("jetski"), place("cox-1")],
    parasailing: [place("cox-2"), place("cox-1")],
} as const;

const OWNERS = [
    { name: "Tanvir Hasan", email: "tanvir@inanisurfclub.com", business: "Inani Surf Club", address: "Inani Beach, Ukhia, Cox's Bazar", phone: "+8801711234567", approved: true, desc: "Certified surf instructors running beginner and intermediate lessons on Inani Beach since 2019." },
    { name: "Nusrat Jahan", email: "nusrat@marinedriveadventures.com", business: "Marine Drive Adventures", address: "Kolatoli Road, Cox's Bazar", phone: "+8801812345678", approved: true, desc: "Guided cycling, jeep and sunrise tours along the Marine Drive coastline." },
    { name: "Rafiqul Islam", email: "rafiq@stmartinseatours.com", business: "St. Martin Sea Tours", address: "Teknaf Jetty, Cox's Bazar", phone: "+8801913456789", approved: true, desc: "Day trips and overnight sea tours to St. Martin's Island with licensed vessels." },
    { name: "Farhana Akter", email: "farhana@himchariparagliding.com", business: "Himchari Paragliding", address: "Himchari National Park, Cox's Bazar", phone: "+8801614567890", approved: true, desc: "Tandem paragliding flights over Himchari hills with certified pilots." },
    { name: "Mahmudul Karim", email: "mahmud@sonadiaecocamp.com", business: "Sonadia Eco Camp", address: "Sonadia Island, Maheshkhali", phone: "+8801515678901", approved: false, desc: "Low-impact island camping, mangrove kayaking and bird watching." },
    { name: "Sadia Rahman", email: "sadia@laboniwatersports.com", business: "Laboni Beach Watersports", address: "Laboni Point, Cox's Bazar", phone: "+8801316789012", approved: false, desc: "Jet ski, parasailing and banana boat rides at Laboni Beach." },
];

const CUSTOMERS: [string, string, string][] = [
    ["Ayesha Siddiqua", "ayesha.siddiqua@gmail.com", "Dhaka"],
    ["Rakibul Hasan", "rakib.hasan@yahoo.com", "Chattogram"],
    ["Tasnim Ferdous", "tasnim.f@gmail.com", "Sylhet"],
    ["Imran Hossain", "imran.hossain@outlook.com", "Dhaka"],
    ["Mehjabin Chowdhury", "mehjabin.c@gmail.com", "Khulna"],
    ["Shakil Ahmed", "shakil.ahmed@gmail.com", "Rajshahi"],
    ["Nabila Islam", "nabila.islam@gmail.com", "Dhaka"],
    ["Arif Mahmud", "arif.mahmud@gmail.com", "Cumilla"],
    ["Sumaiya Akter", "sumaiya.akter@gmail.com", "Narayanganj"],
    ["Fahim Rahman", "fahim.rahman@gmail.com", "Gazipur"],
    ["Lamia Haque", "lamia.haque@gmail.com", "Barishal"],
    ["Zubair Alam", "zubair.alam@gmail.com", "Mymensingh"],
];

type ImageKey = keyof typeof IMAGES;
interface DemoEvent {
    owner: number;
    title: string;
    location: string;
    price: number;
    capacity: number;
    status: EventStatus;
    active: boolean;
    image: ImageKey;
    description: string;
    /** Daily local start times (Asia/Dhaka) */
    times: string[];
    duration: number;
    /** Weekdays the activity runs (0 = Sunday) */
    days: number[];
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WEEKEND = [5, 6];

const EVENTS: DemoEvent[] = [
    { owner: 0, title: "Beginner Surf Lesson at Inani", location: "Inani Beach", price: 2500, capacity: 12, status: EventStatus.APPROVED, active: true, image: "surf", description: "A two-hour lesson with board, rash guard and a certified instructor. No experience needed.", times: ["08:00", "15:30"], duration: 120, days: EVERY_DAY },
    { owner: 0, title: "Sunrise Surf Session", location: "Inani Beach", price: 3200, capacity: 8, status: EventStatus.APPROVED, active: true, image: "wave", description: "Catch the calm morning waves with a small group and a coach. Includes tea and snacks.", times: ["06:00"], duration: 90, days: EVERY_DAY },
    { owner: 0, title: "Weekend Surf Camp (2 Days)", location: "Inani Beach", price: 8500, capacity: 10, status: EventStatus.PENDING, active: true, image: "surfCamp", description: "Two days of coaching, video analysis and beachside meals.", times: ["07:00"], duration: 2 * 24 * 60 - 14 * 60, days: [5] },
    { owner: 1, title: "Marine Drive Sunset Cycling Tour", location: "Marine Drive", price: 1800, capacity: 15, status: EventStatus.APPROVED, active: true, image: "cycling", description: "A guided 25 km ride along the world's longest marine drive, timed for sunset.", times: ["15:30"], duration: 180, days: EVERY_DAY },
    { owner: 1, title: "Himchari Waterfall Jeep Safari", location: "Himchari", price: 2200, capacity: 20, status: EventStatus.APPROVED, active: true, image: "jeep", description: "Open-jeep ride to Himchari waterfall and viewpoints with a local guide.", times: ["09:00", "14:00"], duration: 150, days: EVERY_DAY },
    { owner: 1, title: "Beach Cleanup Volunteer Morning", location: "Laboni Beach", price: 0, capacity: 40, status: EventStatus.APPROVED, active: true, image: "cleanup", description: "Join our monthly cleanup. Gloves, bags and breakfast provided. Free to join.", times: ["07:00"], duration: 180, days: WEEKEND },
    { owner: 2, title: "St. Martin's Island Day Trip", location: "St. Martin's Island", price: 4500, capacity: 30, status: EventStatus.APPROVED, active: true, image: "island", description: "Return ship from Teknaf, island walk, lunch and Chhera Dwip by local boat.", times: ["07:30"], duration: 600, days: EVERY_DAY },
    { owner: 2, title: "Coral Snorkeling Experience", location: "St. Martin's Island", price: 3800, capacity: 12, status: EventStatus.APPROVED, active: true, image: "dive", description: "Guided snorkeling over the coral patches with all gear and safety briefing.", times: ["10:00", "13:30"], duration: 120, days: EVERY_DAY },
    { owner: 2, title: "Overnight Island Stay Package", location: "St. Martin's Island", price: 9500, capacity: 16, status: EventStatus.PENDING, active: true, image: "islandStay", description: "Ship, one night resort stay, bonfire dinner and sunrise beach walk.", times: ["07:30"], duration: 26 * 60, days: [4, 5] },
    { owner: 3, title: "Tandem Paragliding Flight", location: "Himchari", price: 6500, capacity: 6, status: EventStatus.APPROVED, active: true, image: "paragliding", description: "A 15-minute tandem flight over the hills and sea with a certified pilot. Video included.", times: ["10:00", "15:00"], duration: 60, days: EVERY_DAY },
    { owner: 3, title: "Paragliding Intro Course", location: "Himchari", price: 15000, capacity: 4, status: EventStatus.REJECTED, active: false, image: "paragliding", description: "Three-day ground and flight training course.", times: ["09:00"], duration: 480, days: [0] },
    { owner: 4, title: "Mangrove Kayaking at Sonadia", location: "Sonadia Island", price: 2800, capacity: 10, status: EventStatus.PENDING, active: true, image: "kayak", description: "Paddle through quiet mangrove channels and spot migratory birds.", times: ["07:00"], duration: 180, days: WEEKEND },
    { owner: 5, title: "Jet Ski Ride (15 min)", location: "Laboni Beach", price: 1500, capacity: 25, status: EventStatus.APPROVED, active: true, image: "jetski", description: "High-speed jet ski ride with a trained operator and life jacket.", times: ["11:00", "16:00"], duration: 60, days: EVERY_DAY },
    { owner: 5, title: "Parasailing Over Laboni", location: "Laboni Beach", price: 3000, capacity: 18, status: EventStatus.APPROVED, active: false, image: "parasailing", description: "Soar 100 metres above the bay. Currently paused for the monsoon season.", times: ["16:00"], duration: 60, days: EVERY_DAY },
];

const COMMENTS: [number, string][] = [
    [5, "Absolutely loved it! The instructor was patient and made sure everyone felt safe."],
    [5, "Best experience of our Cox's Bazar trip. Well organised from start to finish."],
    [4, "Great value for money. Pickup was a little late but the tour itself was excellent."],
    [5, "Stunning views and a very professional team. Highly recommended for families."],
    [4, "Really enjoyed it. Would be perfect with slightly smaller groups."],
    [3, "Good experience overall, though the schedule felt a bit rushed."],
    [5, "Unforgettable! Already planning to come back next winter."],
    [4, "Friendly guides and clean equipment. Booking through Eventora was easy."],
    [2, "The boat was overcrowded and we waited over an hour at the jetty."],
    [5, "Worth every taka. The sunset view was incredible."],
    [1, "Event was cancelled at the last minute with no explanation."],
    [4, "Nice activity for beginners. Safety briefing was thorough."],
];

const DAY_MS = 24 * 60 * 60 * 1000;
const FUTURE_DAYS = 30;

/** Deterministic PRNG so every run produces the same demo story. */
let seed = 42;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;

/** `days` days ago at `hour`:15 local (Asia/Dhaka). */
const daysAgo = (days: number, hour = 10) =>
    dhakaLocalToUtc(dhakaDateKey(new Date(Date.now() - days * DAY_MS)), `${String(hour).padStart(2, "0")}:15`);

const userId = () => randomUUID().replace(/-/g, "");

interface SlotPlan {
    id: string;
    start_at: Date;
    end_at: Date;
    capacity: number;
    remaining: number;
}

/** Past slots: once a week since the event went live. Future slots: every scheduled day/time for 30 days. */
const planSlots = (event: DemoEvent, createdAt: Date): SlotPlan[] => {
    const slots: SlotPlan[] = [];
    const now = Date.now();
    const today = dhakaDateKey(new Date());
    const mk = (start: Date) =>
        slots.push({
            id: randomUUID(),
            start_at: start,
            end_at: new Date(start.getTime() + event.duration * 60 * 1000),
            capacity: event.capacity,
            remaining: event.capacity,
        });

    // past: weekly, first time of the day
    for (let t = createdAt.getTime() + 7 * DAY_MS; t < now - DAY_MS; t += 7 * DAY_MS) {
        mk(dhakaLocalToUtc(dhakaDateKey(new Date(t)), event.times[0]!));
    }

    // inactive / rejected events get only a handful of future slots
    const futureDays = event.active && event.status !== EventStatus.REJECTED ? FUTURE_DAYS : 7;
    const todayStart = dhakaLocalToUtc(today, "00:00").getTime();
    for (let d = 0; d <= futureDays; d++) {
        const dateKey = dhakaDateKey(new Date(todayStart + d * DAY_MS + 12 * 60 * 60 * 1000));
        const weekday = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
        if (!event.days.includes(weekday)) continue;
        for (const time of event.times) {
            const start = dhakaLocalToUtc(dateKey, time);
            if (start.getTime() > now) mk(start);
        }
    }
    return slots;
};

/**
 * `pnpm seed:demo --top-up-slots`: for an existing demo data set, adds the scheduled slots of the next 30 days
 * to every demo event (matched by title). Existing starts are skipped, so it can be run repeatedly.
 */
const topUpSlots = async () => {
    const now = Date.now();
    let created = 0;
    for (const def of EVENTS) {
        const events = await prisma.event.findMany({
            where: { title: def.title, isDeleted: false, owner: { email: { in: OWNERS.map((o) => o.email) } } },
            select: { id: true, capacity: true },
        });
        for (const event of events) {
            const planned = planSlots(def, new Date(now)).filter((s) => s.start_at.getTime() > now);
            const existingStarts = new Set(
                (
                    await prisma.eventSlot.findMany({
                        where: { event_id: event.id, start_at: { in: planned.map((s) => s.start_at) } },
                        select: { start_at: true },
                    })
                ).map((s) => s.start_at.getTime()),
            );
            const fresh = planned.filter((s) => !existingStarts.has(s.start_at.getTime()));
            if (fresh.length === 0) continue;
            const result = await prisma.eventSlot.createMany({
                data: fresh.map((s) => ({
                    event_id: event.id,
                    start_at: s.start_at,
                    end_at: s.end_at,
                    capacity: event.capacity || def.capacity,
                    remaining_seats: event.capacity || def.capacity,
                })),
            });
            created += result.count;
        }
    }
    console.log(`Added ${created} upcoming slot(s) to the demo events.`);
};

const seedDemo = async () => {
    const force = process.argv.includes("--force");
    if (process.env.NODE_ENV === "production" && !force) {
        console.error("Refusing to seed demo data with NODE_ENV=production. Pass --force if you really mean it.");
        process.exitCode = 1;
        return;
    }

    const existing = await prisma.owner.findUnique({ where: { email: TAG + OWNERS[0]!.email }, select: { id: true } });
    if (existing) {
        if (process.argv.includes("--images")) {
            // refresh the photos of the existing demo events
            for (const def of EVENTS) {
                await prisma.event.updateMany({
                    where: { title: def.title, owner: { email: OWNERS[def.owner]!.email } },
                    data: { images: [...IMAGES[def.image]] },
                });
            }
            console.log("Demo event photos updated.");
            return;
        }
        const topUp = process.argv.includes("--top-up-slots");
        const payments = process.argv.includes("--payments");
        const tickets = process.argv.includes("--tickets");
        const weather = process.argv.includes("--weather");
        const discovery = process.argv.includes("--discovery");
        if (topUp) await topUpSlots();
        if (payments) await seedDemoPayments(TAG);
        if (tickets) await seedDemoTickets(TAG);
        if (weather) await seedDemoWeather(TAG);
        if (discovery) await seedDemoDiscovery(TAG);
        const platform = process.argv.includes("--platform"); // C2-C5
        if (platform) await seedDemoPlatform(TAG);
        const notifications = process.argv.includes("--notifications"); // A5 / B3 / C6
        if (notifications) await seedDemoNotifications(TAG);
        const insights = process.argv.includes("--insights"); // B4 / B5 / B8 history + B7 risk flags
        if (insights) await seedDemoInsights(TAG);
        if (topUp || payments || tickets || weather || discovery || platform || notifications || insights) return;
        console.log(
            "Demo data already present — nothing to do. (Use --top-up-slots to add the next 30 days of slots, " +
                "--payments for the QR payment demo, --tickets for QR e-tickets and today's check-in demo, " +
                "--weather for the sea-safety alerts demo, --discovery for categories / map pins / recommendations, --platform for settings / ledger / staff, --notifications for notifications / flagged reviews / audit log, --insights for 12 months of booking history + risk flags.)",
        );
        return;
    }
    const takenEmails = await prisma.user.count({
        where: { email: { in: [...OWNERS.map((o) => TAG + o.email), ...CUSTOMERS.map((c) => TAG + c[1])] } },
    });
    if (takenEmails > 0) {
        throw new Error("Some demo e-mail addresses are already registered; refusing to create a partial demo data set.");
    }

    const ctx = await auth.$context;
    const ownerHash = await ctx.password.hash(OWNER_PASSWORD);
    const customerHash = await ctx.password.hash(CUSTOMER_PASSWORD);

    const summary = await prisma.$transaction(
        async (tx) => {
            const mkUser = async (name: string, email: string, role: Role, passwordHash: string, createdAt: Date) => {
                const id = userId();
                await tx.user.create({
                    data: { id, name, email, emailVerified: true, role, createdAt, updatedAt: createdAt },
                });
                await tx.account.create({
                    data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: passwordHash, createdAt, updatedAt: createdAt },
                });
                return id;
            };

            const ownerIds: string[] = [];
            for (const [i, o] of OWNERS.entries()) {
                const createdAt = daysAgo(200 - i * 25);
                const uid = await mkUser(o.name, TAG + o.email, Role.OWNER, ownerHash, createdAt);
                const owner = await tx.owner.create({
                    data: {
                        name: o.name,
                        email: TAG + o.email,
                        phone_number: o.phone,
                        address: o.address,
                        business_name: TAG + o.business,
                        description: o.desc,
                        business_address: o.address,
                        bank_account: `${TAG}20${5000000000 + i * 7919}`,
                        isApproved: o.approved,
                        user_id: uid,
                        createdAt,
                    },
                });
                ownerIds.push(owner.id);
            }

            const customerIds: string[] = [];
            for (const [i, [name, email, city]] of CUSTOMERS.entries()) {
                const createdAt = daysAgo(180 - i * 12, 14);
                const uid = await mkUser(name, TAG + email, Role.CUSTOMER, customerHash, createdAt);
                const customer = await tx.customer.create({
                    data: {
                        name,
                        email: TAG + email,
                        phone_number: `+88017${String(10000000 + i * 1234567).slice(0, 8)}`,
                        address: `${city}, Bangladesh`,
                        user_id: uid,
                        createdAt,
                    },
                });
                customerIds.push(customer.id);
            }

            const events: { id: string; def: DemoEvent; createdAt: Date; slots: SlotPlan[] }[] = [];
            for (const [i, def] of EVENTS.entries()) {
                const createdAt = daysAgo(170 - i * 9);
                const event = await tx.event.create({
                    data: {
                        title: def.title,
                        description: def.description,
                        location: def.location,
                        images: [...IMAGES[def.image]],
                        capacity: def.capacity,
                        remaining_seats: def.capacity,
                        per_person_price: def.price,
                        status: def.status,
                        isActive: def.active,
                        owner_id: ownerIds[def.owner]!,
                        createdAt,
                    },
                });
                const slots = planSlots(def, createdAt);
                await tx.eventSlot.createMany({
                    data: slots.map((slot) => ({
                        id: slot.id,
                        event_id: event.id,
                        start_at: slot.start_at,
                        end_at: slot.end_at,
                        capacity: slot.capacity,
                        remaining_seats: slot.capacity,
                        status: SlotStatus.OPEN,
                        createdAt,
                    })),
                });
                events.push({ id: event.id, def, createdAt, slots });
            }

            // Bookings only on approved events
            const now = Date.now();
            const bookable = events.filter((e) => e.def.status === EventStatus.APPROVED);
            const reviewable: { event: string; customer: string; createdAt: Date }[] = [];
            let bookingCount = 0;

            for (let n = 0; n < 48; n++) {
                const e = pick(bookable);
                const seats = 1 + Math.floor(rand() * 4);
                const customer = pick(customerIds);
                const age = Math.floor(rand() * 150) + 1;
                const createdAt = daysAgo(age, 9 + Math.floor(rand() * 10));
                const roll = rand();

                let bookingStatus: BookingStatus;
                let pay: PaymentStatus;
                if (e.def.price === 0 || roll < 0.45) {
                    bookingStatus = age > 30 ? BookingStatus.COMPLETED : BookingStatus.CONFIRMED;
                    pay = PaymentStatus.PAID;
                } else if (roll < 0.65) {
                    bookingStatus = BookingStatus.CONFIRMED;
                    pay = PaymentStatus.PAID;
                } else if (roll < 0.8) {
                    bookingStatus = BookingStatus.PENDING;
                    pay = PaymentStatus.UNPAID;
                } else if (roll < 0.92) {
                    bookingStatus = BookingStatus.CANCELLED;
                    pay = PaymentStatus.REFUNDED;
                } else {
                    bookingStatus = BookingStatus.CANCELLED;
                    pay = PaymentStatus.UNPAID;
                }

                // COMPLETED → a slot that already ended after the booking was made; open bookings → a future slot
                const candidates = e.slots.filter((s) => {
                    if (s.start_at <= createdAt) return false;
                    if (bookingStatus === BookingStatus.COMPLETED) return s.end_at.getTime() < now;
                    if (bookingStatus === BookingStatus.CANCELLED) return true;
                    return s.start_at.getTime() > now;
                });
                const holdsSeats = bookingStatus !== BookingStatus.CANCELLED;
                const slot = candidates.length ? pick(holdsSeats ? candidates.filter((s) => s.remaining >= seats) : candidates) : undefined;
                if (!slot) continue;
                if (holdsSeats) slot.remaining -= seats;

                const total = calculateTotal(e.def.price, seats);
                const booking = await tx.booking.create({
                    data: {
                        event_id: e.id,
                        slot_id: slot.id,
                        customer_id: customer,
                        seats,
                        total_amount: total,
                        status: bookingStatus,
                        payment_status: pay,
                        expires_at:
                            bookingStatus === BookingStatus.PENDING
                                ? new Date(Math.min(now + DAY_MS, slot.start_at.getTime()))
                                : null,
                        createdAt,
                        updatedAt: createdAt,
                    },
                });
                await tx.payment.create({
                    data: {
                        booking_id: booking.id,
                        amount: total,
                        transaction_id: randomUUID(),
                        status: pay,
                        createdAt,
                        updatedAt: createdAt,
                    },
                });
                bookingCount++;
                if (bookingStatus === BookingStatus.CONFIRMED || bookingStatus === BookingStatus.COMPLETED) {
                    reviewable.push({ event: e.id, customer, createdAt });
                }
            }

            // Seats held by the bookings above
            for (const e of events) {
                for (const slot of e.slots) {
                    if (slot.remaining !== slot.capacity) {
                        await tx.eventSlot.update({ where: { id: slot.id }, data: { remaining_seats: slot.remaining } });
                    }
                }
            }

            // Reviews (one per event + customer)
            const seen = new Set<string>();
            let reviewCount = 0;
            for (const r of reviewable) {
                const key = `${r.event}:${r.customer}`;
                if (seen.has(key) || reviewCount >= 24) continue;
                seen.add(key);
                const [rating, comment] = pick(COMMENTS);
                const s = rand();
                const reviewStatus =
                    rating <= 2
                        ? s < 0.5
                            ? ReviewStatus.REJECTED
                            : ReviewStatus.PENDING
                        : s < 0.7
                          ? ReviewStatus.APPROVED
                          : ReviewStatus.PENDING;
                const createdAt = new Date(Math.min(r.createdAt.getTime() + 2 * DAY_MS, now));
                await tx.review.create({
                    data: { event_id: r.event, customer_id: r.customer, rating, comment, status: reviewStatus, createdAt, updatedAt: createdAt },
                });
                reviewCount++;
            }

            // Ratings from APPROVED reviews only (matches the review service)
            for (const e of events) {
                const agg = await tx.review.aggregate({
                    where: { event_id: e.id, status: ReviewStatus.APPROVED },
                    _avg: { rating: true },
                    _count: { _all: true },
                });
                const upcomingRemaining = e.slots
                    .filter((s) => s.start_at.getTime() > now)
                    .reduce((sum, s) => sum + s.remaining, 0);
                await tx.event.update({
                    where: { id: e.id },
                    data: {
                        average_rating: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : 0,
                        total_reviews: agg._count._all,
                        // legacy column: informational total over future slots
                        remaining_seats: upcomingRemaining,
                    },
                });
            }
            for (const ownerId of ownerIds) {
                const agg = await tx.event.aggregate({ where: { owner_id: ownerId }, _sum: { total_reviews: true } });
                await tx.owner.update({ where: { id: ownerId }, data: { total_reviews: agg._sum.total_reviews ?? 0 } });
            }

            const result = { bookingCount, reviewCount, slotCount: events.reduce((sum, e) => sum + e.slots.length, 0) };
            if (DRY_RUN) throw new DryRunRollback(result);
            return result;
        },
        { timeout: 120_000, maxWait: 10_000 },
    );

    console.log(
        `Demo data created: ${OWNERS.length} owners, ${CUSTOMERS.length} customers, ${EVENTS.length} events, ` +
            `${summary.slotCount} slots, ${summary.bookingCount} bookings, ${summary.reviewCount} reviews.`,
    );
    console.log(`Log in as an owner with e.g. ${OWNERS[0]!.email} / ${OWNER_PASSWORD}`);
    console.log(`Log in as a customer with e.g. ${CUSTOMERS[0]![1]} / ${CUSTOMER_PASSWORD}`);

    if (!DRY_RUN) {
        await seedDemoPayments(TAG);
        await seedDemoTickets(TAG);
        await seedDemoWeather(TAG);
        await seedDemoDiscovery(TAG);
        await seedDemoInsights(TAG); // B4 / B5 / B8 / B7
        await seedDemoPlatform(TAG); // C2-C5
        await seedDemoNotifications(TAG); // A5 / B3 / C6
    }
};

seedDemo()
    .catch((error) => {
        if (error instanceof DryRunRollback) {
            const { slotCount, bookingCount, reviewCount } = error.summary;
            console.log(`Dry run OK (rolled back): would create ${slotCount} slots, ${bookingCount} bookings, ${reviewCount} reviews.`);
            return;
        }
        console.error("Demo seed failed:", (error as Error)?.message ?? error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());

