import { z } from "zod";
import { SiteMode } from "../../../generated/prisma/enums.js";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

/** http(s) URL or a site-relative path such as /eventora-icon.png */
const urlOrPath = z
    .string()
    .trim()
    .max(2000)
    .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v) || /^\/[^\s]*$/.test(v), {
        message: "Must be an http(s) URL or a path starting with /",
    })
    .nullable()
    .optional();

const socialUrl = z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), { message: "Must be an http(s) URL" })
    .optional();

export const SOCIAL_KEYS = ["facebook", "instagram", "youtube", "whatsapp", "website"] as const;

export const updateSiteSettingsSchema = z
    .object({
        site_name: z.string().trim().min(2, "Site name is required").max(60).optional(),
        tagline: optionalText(160),
        logo_url: urlOrPath,
        favicon_url: urlOrPath,
        primary_color: z
            .string()
            .trim()
            .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour such as #0284c7")
            .optional(),
        banner_title: optionalText(120),
        banner_subtitle: optionalText(300),
        banner_image_url: urlOrPath,
        contact_phone: optionalText(30),
        contact_email: z.union([z.literal(""), z.email("Invalid e-mail")]).nullable().optional(),
        contact_address: optionalText(300),
        social_links: z
            .object(Object.fromEntries(SOCIAL_KEYS.map((k) => [k, socialUrl])) as Record<(typeof SOCIAL_KEYS)[number], typeof socialUrl>)
            .strict()
            .nullable()
            .optional(),
        footer_text: optionalText(500),
        currency: z
            .string()
            .trim()
            .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code such as BDT")
            .optional(),
        commission_percent: z.coerce.number().min(0).max(100).optional(),
        mode: z.enum(SiteMode).optional(),
        single_owner_id: z.string().trim().min(1).nullable().optional(),
        terms_text: optionalText(50_000),
        privacy_text: optionalText(50_000),
        refund_text: optionalText(50_000),
    })
    .strict();

export type TUpdateSiteSettings = z.infer<typeof updateSiteSettingsSchema>;
