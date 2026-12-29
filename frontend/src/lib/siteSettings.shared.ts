/**
 * C2 white-label settings: defaults + helpers shared by server and client code.
 * The defaults equal the built-in Eventora brand, so the site looks the same when the API is unreachable.
 */
import { siteConfig } from "@/config/site";
import type { IPublicSiteSettings } from "@/types/settings.types";

export const SITE_SETTINGS_TAG = "site-settings";
export const DEFAULT_PRIMARY = "#0284c7";

export const DEFAULT_SITE_SETTINGS: IPublicSiteSettings = {
  site_name: siteConfig.name,
  tagline: siteConfig.tagline,
  logo_url: null,
  favicon_url: null,
  primary_color: DEFAULT_PRIMARY,
  banner_title: null,
  banner_subtitle: null,
  banner_image_url: null,
  contact_phone: siteConfig.contact.phone,
  contact_email: siteConfig.contact.email,
  contact_address: siteConfig.contact.address,
  social_links: {},
  footer_text: null,
  currency: "BDT",
  mode: "MARKETPLACE",
  single_owner: null,
  terms_text: null,
  privacy_text: null,
  refund_text: null,
};

/** "#0284c7" → "200 98% 39%" (the HSL channel format of the theme variables in globals.css). */
export const hexToHslChannels = (hex: string): string | null => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const n = parseInt(match[1]!, 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
};

/** CSS that overrides the brand colour variables, or "" for the default colour. */
export const themeCss = (primaryColor: string | null | undefined): string => {
  if (!primaryColor || primaryColor.toLowerCase() === DEFAULT_PRIMARY) return "";
  const hsl = hexToHslChannels(primaryColor);
  if (!hsl) return "";
  return `:root{--primary:${hsl};--ring:${hsl};--sidebar-primary:${hsl};--sidebar-ring:${hsl};}`;
};

/** tel: link for a display phone number. */
export const phoneHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** "Eventora" → ["Event", "ora"] so the header can keep its two-tone wordmark; other names stay in one piece. */
export const splitBrandName = (name: string): [string, string] => {
  if (name === "Eventora") return ["Event", "ora"];
  return [name, ""];
};

/**
 * Admin-written legal text → sections: blocks are separated by a blank line; a block with more than one line
 * uses its first line as the heading.
 */
export const textToSections = (text: string): { title: string; content: string }[] =>
  text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block, i) => {
      const [first, ...rest] = block.split("\n");
      return rest.length ? { title: first!.trim(), content: rest.join("\n").trim() } : { title: i === 0 ? "Overview" : `Section ${i + 1}`, content: block };
    });
