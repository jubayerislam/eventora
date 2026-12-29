import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { MAX_RECOMMENDATIONS, recommendationService } from "./recommendation.service.js";

const intParam = (value: unknown, fallback: number, max: number) => {
    const n = typeof value === "string" ? Number.parseInt(value, 10) : NaN;
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : fallback;
};

/** GET /recommendations/for-you?limit=8 — personal for logged-in customers, popular otherwise */
const getForYou = catchAsync(async (req: Request, res: Response) => {
    const result = await recommendationService.getForYou(
        req.user ? { id: req.user.id, role: req.user.role } : undefined,
        intParam(req.query.limit, 8, MAX_RECOMMENDATIONS),
    );
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Recommendations retrieved successfully", data: result });
});

/** GET /recommendations/similar/:eventId?limit=6 */
const getSimilar = catchAsync(async (req: Request, res: Response) => {
    const result = await recommendationService.getSimilar(
        req.params.eventId as string,
        intParam(req.query.limit, 6, MAX_RECOMMENDATIONS),
    );
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Similar events retrieved successfully", data: result });
});

const recompute = catchAsync(async (_req: Request, res: Response) => {
    const result = await recommendationService.recomputeAll();
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Recommendations recomputed", data: result });
});

const getStatus = catchAsync(async (_req: Request, res: Response) => {
    const result = await recommendationService.getStatus();
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Recommendation status retrieved", data: result });
});

/** GET /recommendations/evaluate?k=5 — precision@k / recall@k on the newest 20% of bookings */
const evaluate = catchAsync(async (req: Request, res: Response) => {
    const result = await recommendationService.evaluate(intParam(req.query.k, 5, 20));
    sendResponse(res, { httpStatusCode: status.OK, success: true, message: "Recommendation evaluation completed", data: result });
});

export const recommendationController = { getForYou, getSimilar, recompute, getStatus, evaluate };
