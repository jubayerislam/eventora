/** C2 settings API for React Query — throws client-side with the backend message. */
import { unwrap } from "@/lib/api/unwrap";
import type { IUpdateSiteSettings } from "@/types/settings.types";
import { getAdminSiteSettingsAction, updateSiteSettingsAction } from "./settings.actions";

export const getAdminSiteSettings = () => unwrap(getAdminSiteSettingsAction());
export const updateSiteSettings = (payload: IUpdateSiteSettings) => unwrap(updateSiteSettingsAction(payload));
