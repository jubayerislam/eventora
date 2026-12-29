import { Request, Response } from "express";
import { sendResponse } from "../../shared/sendResponse.js";

import { catchAsync } from "../../shared/catchAsync.js";
import status from "http-status";
import { AdminService } from "./admin.service.js";


const getAdminProfile = catchAsync(async (req: Request, res: Response) => {
    const userId = req.user?.id as string;
    const result = await AdminService.getAdminProfile(userId);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Admin profile retrieved successfully',
        data: result
    });
});

const updateAdminProfile = catchAsync(async (req: Request, res: Response) => {
    const userId = req.user?.id as string;
    const files = req.files as | { [fieldname: string]: Express.Multer.File[] } | undefined;




    const result = await AdminService.updateAdminProfile(userId, req.body, files);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Admin profile updated successfully',
        data: result
    });
});

export const AdminController = {
  getAdminProfile,
  updateAdminProfile
};