/**
 * C2 white-label settings + C3 site mode. One row (id = "default"), created with the defaults on first use.
 * Reads are cached in memory for a few seconds (they are needed on every public event listing).
 */
import status from "http-status";
import { Prisma } from "../../../generated/prisma/client.js";
import { SiteMode } from "../../../generated/prisma/enums.js";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { TUpdateSiteSettings } from "./siteSettings.validation.js";

export const SITE_SETTINGS_ID = "default";
const CACHE_MS = 15_000;

type Db = Prisma.TransactionClient | typeof prisma;
export type SiteSettingsRow = Prisma.SiteSettingGetPayload<object>;

let cache: { row: SiteSettingsRow; at: number } | null = null;

export const clearSiteSettingsCache = () => {
    cache = null;
};

export const getSiteSettings = async (db: Db = prisma): Promise<SiteSettingsRow> => {
    if (db === prisma && cache && Date.now() - cache.at < CACHE_MS) return cache.row;
    const row =
        (await db.siteSetting.findUnique({ where: { id: SITE_SETTINGS_ID } })) ??
        (await db.siteSetting.upsert({ where: { id: SITE_SETTINGS_ID }, create: { id: SITE_SETTINGS_ID }, update: {} }));
    if (db === prisma) cache = { row, at: Date.now() };
    return row;
};

/** Single-business mode with a chosen owner → that owner's id, otherwise null (marketplace). */
export const singleBusinessOwnerId = (settings: Pick<SiteSettingsRow, "mode" | "single_owner_id">): string | null =>
    settings.mode === SiteMode.SINGLE_BUSINESS ? settings.single_owner_id : null;

/** C4: commission charged on a sale right now (no commission in single-business mode). */
export const effectiveCommissionPercent = (settings: Pick<SiteSettingsRow, "mode" | "commission_percent">): number =>
    settings.mode === SiteMode.SINGLE_BUSINESS ? 0 : settings.commission_percent;

/** Extra condition for public event listings (C3: only the business's own events in single-business mode). */
export const siteModeEventWhere = async (): Promise<Prisma.EventWhereInput> => {
    const ownerId = singleBusinessOwnerId(await getSiteSettings());
    return ownerId ? { owner_id: ownerId } : {};
};

const ownerSummary = (ownerId: string | null) =>
    ownerId
        ? prisma.owner.findFirst({
              where: { id: ownerId, isDeleted: false },
              select: { id: true, name: true, business_name: true, profile_picture: true, phone_number: true, email: true },
          })
        : Promise.resolve(null);

/** Public: everything the client needs for header / footer / theme / legal pages (no commission or audit fields). */
export const getPublicSiteSettings = async () => {
    const s = await getSiteSettings();
    const singleOwner = await ownerSummary(singleBusinessOwnerId(s));
    return {
        site_name: s.site_name,
        tagline: s.tagline,
        logo_url: s.logo_url,
        favicon_url: s.favicon_url,
        primary_color: s.primary_color,
        banner_title: s.banner_title,
        banner_subtitle: s.banner_subtitle,
        banner_image_url: s.banner_image_url,
        contact_phone: s.contact_phone,
        contact_email: s.contact_email,
        contact_address: s.contact_address,
        social_links: (s.social_links ?? {}) as Record<string, string>,
        footer_text: s.footer_text,
        currency: s.currency,
        mode: s.mode,
        single_owner: singleOwner,
        terms_text: s.terms_text,
        privacy_text: s.privacy_text,
        refund_text: s.refund_text,
        updatedAt: s.updatedAt,
    };
};

/** Admin: full row + the owners that can be chosen for single-business mode. */
export const getAdminSiteSettings = async () => {
    const [settings, owners] = await Promise.all([
        getSiteSettings(),
        prisma.owner.findMany({
            where: { isDeleted: false },
            select: { id: true, name: true, business_name: true, isApproved: true },
            orderBy: { name: "asc" },
        }),
    ]);
    return { ...settings, owners };
};

const nullIfEmpty = (value: string | null | undefined) => (value === undefined ? undefined : value?.trim() ? value.trim() : null);

export const updateSiteSettings = async (userId: string, payload: TUpdateSiteSettings) => {
    const current = await getSiteSettings(prisma);
    const data: Prisma.SiteSettingUpdateInput = { updated_by: userId };

    for (const key of ["site_name", "primary_color", "currency"] as const) {
        if (payload[key] !== undefined) data[key] = payload[key];
    }
    for (const key of [
        "tagline",
        "logo_url",
        "favicon_url",
        "banner_title",
        "banner_subtitle",
        "banner_image_url",
        "contact_phone",
        "contact_email",
        "contact_address",
        "footer_text",
        "terms_text",
        "privacy_text",
        "refund_text",
    ] as const) {
        const value = nullIfEmpty(payload[key]);
        if (value !== undefined) data[key] = value;
    }
    if (payload.commission_percent !== undefined) data.commission_percent = Math.round(payload.commission_percent * 100) / 100;
    if (payload.social_links !== undefined) {
        const links = Object.fromEntries(Object.entries(payload.social_links ?? {}).filter(([, v]) => typeof v === "string" && v.trim()));
        data.social_links = Object.keys(links).length ? links : Prisma.JsonNull;
    }

    const mode = payload.mode ?? current.mode;
    let singleOwnerId = payload.single_owner_id !== undefined ? payload.single_owner_id : current.single_owner_id;

    if (mode === SiteMode.SINGLE_BUSINESS) {
        if (!singleOwnerId) {
            // Only one owner on the platform → pick it automatically
            const owners = await prisma.owner.findMany({ where: { isDeleted: false }, select: { id: true }, take: 2 });
            if (owners.length !== 1) {
                throw new AppError(status.BAD_REQUEST, "Choose the business (owner) whose events the site shows");
            }
            singleOwnerId = owners[0]!.id;
        }
        const owner = await prisma.owner.findFirst({ where: { id: singleOwnerId, isDeleted: false }, select: { id: true } });
        if (!owner) throw new AppError(status.BAD_REQUEST, "The selected owner does not exist");
    }

    if (payload.mode !== undefined) data.mode = payload.mode;
    if (payload.single_owner_id !== undefined || singleOwnerId !== current.single_owner_id) data.single_owner_id = singleOwnerId ?? null;

    const updated = await prisma.siteSetting.update({ where: { id: SITE_SETTINGS_ID }, data });
    clearSiteSettingsCache();

    // Single business: the owner runs the site, so their profile is approved
    if (updated.mode === SiteMode.SINGLE_BUSINESS && updated.single_owner_id) {
        await prisma.owner.updateMany({ where: { id: updated.single_owner_id, isApproved: false }, data: { isApproved: true } });
    }
    return updated;
};
