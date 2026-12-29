import { Request, Response } from "express";
import { sendResponse } from "../../shared/sendResponse.js";
import { CustomerService } from "./customer.service.js";
import { catchAsync } from "../../shared/catchAsync.js";
import status from "http-status";


const getCustomerProfile = catchAsync(async (req: Request, res: Response) => {
    const userId = req.user?.id as string;
    const result = await CustomerService.getCustomerProfile(userId);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Customer profile retrieved successfully',
        data: result
    });
});

const updateCustomerProfile = catchAsync(async (req: Request, res: Response) => {
    const userId = req.user?.id as string;
    const files = req.files as | { [fieldname: string]: Express.Multer.File[] } | undefined;




    const result = await CustomerService.updateCustomerProfile(userId, req.body, files);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Customer profile updated successfully',
        data: result
    });
});

export const CustomerController = {
  getCustomerProfile,
  updateCustomerProfile
};