import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { getAdminSiteSettings, getPublicSiteSettings, updateSiteSettings } from "./siteSettings.service.js";

const getPublic = catchAsync(async (_req, res) => {
    // short public cache: header / footer read this on every page
    res.setHeader("Cache-Control", "public, max-age=30");
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Site settings retrieved", data: await getPublicSiteSettings() });
});

const getAdmin = catchAsync(async (_req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Site settings retrieved", data: await getAdminSiteSettings() });
});

const update = catchAsync(async (req, res) => {
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Site settings updated",
        data: await updateSiteSettings(req.user!.id, req.body),
    });
});

export const siteSettingsController = { getPublic, getAdmin, update };
