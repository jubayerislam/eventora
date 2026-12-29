"use server";

import { updateTag } from "next/cache";
import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { IAdminSiteSettings, IUpdateSiteSettings } from "@/types/settings.types";
import { SITE_SETTINGS_TAG } from "@/lib/siteSettings.shared";

/** Admin: full settings row + owners for single-business mode. */
export async function getAdminSiteSettingsAction(): Promise<ApiResult<IAdminSiteSettings>> {
  return safeRequest(() => httpClient.get<IAdminSiteSettings>("/settings/admin"), "Failed to load the site settings");
}

export async function updateSiteSettingsAction(payload: IUpdateSiteSettings): Promise<ApiResult<IAdminSiteSettings>> {
  const result = await safeRequest(() => httpClient.patch<IAdminSiteSettings>("/settings", payload), "Failed to save the site settings");
  // header / footer / theme read the cached public settings
  if (result.success) updateTag(SITE_SETTINGS_TAG);
  return result;
}
