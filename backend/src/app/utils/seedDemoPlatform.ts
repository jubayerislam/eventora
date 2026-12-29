/**
 * C2-C5 demo data, used by `pnpm seed:demo` (fresh data set) and `pnpm seed:demo --platform` (adds it to an
 * existing demo data set). Idempotent.
 *
 * - C2: white-label site settings (brand, contact, footer, 10 % commission) unless they were already edited;
 * - C4: ledger backfill for every paid / refunded booking, plus one paid payout for the first owner with a
 *   positive balance (so the earnings page shows a payout);
 * - C5: one staff member for Farhana Akter (Himchari Paragliding): staff@himchariparagliding.com / Staff@12345.
 */
import { randomUUID } from "node:crypto";
import { v7 as uuidv7 } from "uuid";
import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { LedgerEntryType, PayoutKind, PayoutMethod, PayoutStatus, Role } from "../../generated/prisma/enums.js";
import { backfillLedger } from "../module/ledger/ledger.service.js";
import { payoutDelta } from "../module/ledger/ledger.math.js";
import { clearSiteSettingsCache, SITE_SETTINGS_ID } from "../module/siteSettings/siteSettings.service.js";
import { roundMoney } from "./money.js";

export const STAFF_PASSWORD = "Staff@12345";
const STAFF_OWNER_EMAIL = "farhana@himchariparagliding.com";
const STAFF_EMAIL = "staff@himchariparagliding.com";

const seedSettings = async () => {
    const existing = await prisma.siteSetting.findUnique({ where: { id: SITE_SETTINGS_ID }, select: { updated_by: true } });
    if (existing?.updated_by) return false; // an admin already customised them
    const data = {
        site_name: "Eventora",
        tagline: "Discover. Connect. Participate",
        logo_url: "/eventora-icon.png",
        primary_color: "#0284c7",
        contact_phone: "+880 1926287071",
        contact_email: "info@coxwave.com",
        contact_address: "Cox's Bazar, Bangladesh",
        social_links: { facebook: "https://facebook.com/coxwave", instagram: "https://instagram.com/coxwave" },
        footer_text: "Verified local providers · secure payments · instant e-tickets.",
        currency: "BDT",
        commission_percent: 10,
    };
    await prisma.siteSetting.upsert({ where: { id: SITE_SETTINGS_ID }, create: { id: SITE_SETTINGS_ID, ...data }, update: data });
    clearSiteSettingsCache();
    return true;
};

const seedStaff = async (tag: string) => {
    const owner = await prisma.owner.findUnique({ where: { email: tag + STAFF_OWNER_EMAIL }, select: { id: true } });
    if (!owner) return null;
    const email = tag + STAFF_EMAIL;
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) return email;

    const ctx = await auth.$context;
    const hash = await ctx.password.hash(STAFF_PASSWORD);
    const id = randomUUID().replace(/-/g, "");
    await prisma.$transaction(async (tx) => {
        await tx.user.create({ data: { id, name: "Rahim Uddin", email, emailVerified: true, role: Role.STAFF } });
        await tx.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash } });
        await tx.staff.create({ data: { user_id: id, owner_id: owner.id, name: "Rahim Uddin", email, phone_number: "+8801711000111" } });
    });
    return email;
};

/** One paid payout (half of the balance) for the owner with the largest positive balance, once. */
const seedPayout = async () => {
    if ((await prisma.payout.count()) > 0) return null;
    const balances = await prisma.ledgerEntry.groupBy({ by: ["owner_id"], _sum: { balance_delta: true } });
    const best = balances.sort((a, b) => (b._sum.balance_delta ?? 0) - (a._sum.balance_delta ?? 0))[0];
    const balance = roundMoney(best?._sum.balance_delta ?? 0);
    if (!best || balance < 100) return null;
    const amount = roundMoney(Math.floor(balance / 2));
    const admin = await prisma.user.findFirst({ where: { role: Role.ADMIN }, select: { id: true } });
    const payoutId = uuidv7();
    const reference = `DEMO${Date.now().toString(36).toUpperCase()}`;
    await prisma.$transaction(async (tx) => {
        await tx.payout.create({
            data: {
                id: payoutId,
                owner_id: best.owner_id,
                kind: PayoutKind.PAYOUT,
                amount,
                method: PayoutMethod.BKASH,
                account_details: "bKash 01711000222",
                reference,
                status: PayoutStatus.PAID,
                requested_by: admin?.id ?? null,
                processed_by: admin?.id ?? null,
                processed_at: new Date(),
            },
        });
        await tx.ledgerEntry.create({
            data: {
                owner_id: best.owner_id,
                type: LedgerEntryType.PAYOUT,
                payout_id: payoutId,
                balance_delta: payoutDelta(amount),
                description: `Payout to owner · ${reference}`,
                created_by: admin?.id ?? null,
            },
        });
    });
    return amount;
};

export const seedDemoPlatform = async (tag = "") => {
    const settings = await seedSettings();
    const ledger = await backfillLedger();
    const payout = await seedPayout();
    const staffEmail = await seedStaff(tag);
    console.log(
        `Demo platform: settings ${settings ? "written" : "kept (already customised)"}, ledger ${ledger.entries_created} entries ` +
            `for ${ledger.bookings} paid bookings${payout ? `, a ${payout} BDT payout` : ""}.`,
    );
    if (staffEmail) console.log(`Log in as staff with ${staffEmail} / ${STAFF_PASSWORD}`);
    return { settings, ledger, payout, staffEmail };
};
