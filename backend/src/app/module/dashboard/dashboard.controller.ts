import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { DashboardService } from "./dashboard.service.js";
import { sendResponse } from "../../shared/sendResponse.js";

const getDashboardOverview = catchAsync(async (req: Request, res: Response) => {
    const result = await DashboardService.getOverviewStats(req.user!.role, req.user!.id);
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Dashboard overview stats retrieved successfully",
        data: result,
    });
});

const getDashboardCharts = catchAsync(async (req: Request, res: Response) => {
    const result = await DashboardService.getChartData(req.user!.role, req.user!.id);
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Dashboard chart data retrieved successfully",
        data: result,
    });
});

const getRecentBookings = catchAsync(async (req: Request, res: Response) => {
    const parsed = Number.parseInt(String(req.query.limit ?? ""), 10);
    const limit = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), 50) : 10;

    const result = await DashboardService.getRecentBookings(req.user!.role, req.user!.id, limit);
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Recent bookings retrieved successfully",
        data: result,
    });
});

const getCustomerDashboard = catchAsync(async (req: Request, res: Response) => {
    const result = await DashboardService.getCustomerDashboard(req.user!.id);
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: "Customer dashboard retrieved successfully",
        data: result,
    });
});

export const DashboardController = {
    getCustomerDashboard,
    getDashboardOverview,
    getDashboardCharts,
    getRecentBookings,
};
