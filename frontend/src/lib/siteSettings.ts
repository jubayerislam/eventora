import "server-only";

import type { IPublicSiteSettings } from "@/types/settings.types";
import { DEFAULT_SITE_SETTINGS, SITE_SETTINGS_TAG } from "./siteSettings.shared";

const REVALIDATE_SECONDS = 60;

/**
 * C2: public white-label settings for the header, footer, theme and metadata.
 * Cached (tag `site-settings`, refreshed when an admin saves) and never throws: falls back to the built-in brand.
 */
export const getPublicSiteSettings = async (): Promise<IPublicSiteSettings> => {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "");
  if (!base) return DEFAULT_SITE_SETTINGS;
  try {
    const response = await fetch(`${base}/settings`, {
      next: { revalidate: REVALIDATE_SECONDS, tags: [SITE_SETTINGS_TAG] },
      signal: AbortSignal.timeout(4_000),
    });
    if (!response.ok) return DEFAULT_SITE_SETTINGS;
    const body = (await response.json()) as { data?: Partial<IPublicSiteSettings> };
    return { ...DEFAULT_SITE_SETTINGS, ...(body.data ?? {}), social_links: body.data?.social_links ?? {} };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
};
