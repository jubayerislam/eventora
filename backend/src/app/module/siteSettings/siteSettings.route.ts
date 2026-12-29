import { NextFunction, Request, Response, Router } from "express";
import status from "http-status";
import { Role, SiteMode } from "../../../generated/prisma/enums.js";
import AppError from "../../errorHelpers/AppError.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { siteSettingsController as c } from "./siteSettings.controller.js";
import { getSiteSettings } from "./siteSettings.service.js";
import { updateSiteSettingsSchema } from "./siteSettings.validation.js";

/** Mounted under /settings. GET / is public (header, footer, theme); /admin and PATCH are admin only. */
export const siteSettingsRoutes: Router = Router();
siteSettingsRoutes.get("/", c.getPublic);
siteSettingsRoutes.get("/admin", checkAuth(Role.ADMIN), c.getAdmin);
siteSettingsRoutes.patch("/", checkAuth(Role.ADMIN), validateRequest(updateSiteSettingsSchema), c.update);

/** C3: adding owners is a marketplace feature; in single-business mode the site has exactly one owner. */
export const marketplaceOnly = async (_req: Request, _res: Response, next: NextFunction) => {
    try {
        const settings = await getSiteSettings();
        if (settings.mode === SiteMode.SINGLE_BUSINESS && settings.single_owner_id) {
            throw new AppError(status.FORBIDDEN, "The site runs in single-business mode. Switch to marketplace mode to add owners.");
        }
        next();
    } catch (error) {
        next(error);
    }
};
