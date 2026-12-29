import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { reviewService } from "./review.service.js";
import { ModerationSuggestion, ReviewStatus } from "../../../generated/prisma/enums.js";
import { auditContextOf } from "../audit/audit.service.js";
import { reviewModerationService } from "./reviewModeration.service.js";
import { paginationFromQuery } from "../../utils/calculatePagination.js";

const createReview = catchAsync(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const result = await reviewService.createReview(userId, req.body);

    sendResponse(res, {
        httpStatusCode: status.CREATED,
        success: true,
        message: 'Review created successfully',
        data: result
    });
});

const getAllReviews = catchAsync(async (req: Request, res: Response) => {
    const filters = {
        searchTerm: typeof req.query.searchTerm === "string" ? req.query.searchTerm : undefined,
        status:
            typeof req.query.status === "string" && (Object.values(ReviewStatus) as string[]).includes(req.query.status)
                ? (req.query.status as ReviewStatus)
                : undefined,
        event_id: typeof req.query.event_id === "string" ? req.query.event_id : undefined,
        suggestion:
            typeof req.query.suggestion === "string" && (Object.values(ModerationSuggestion) as string[]).includes(req.query.suggestion)
                ? (req.query.suggestion as ModerationSuggestion)
                : undefined,
    };

    const result = await reviewService.getAllReviews(filters, paginationFromQuery(req.query), req.user?.role ?? null, req.user?.id ?? null);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Reviews retrieved successfully',
        data: result
    });
});

const getReviewById = catchAsync(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const result = await reviewService.getReviewById(id);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Review retrieved successfully',
        data: result
    });
});

const updateReview = catchAsync(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const userId = req.user!.id;
    const result = await reviewService.updateReview(id, userId, req.body);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Review updated successfully',
        data: result
    });
});

const updateApprovalStatus = catchAsync(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const reviewStatus = req.body.status as ReviewStatus;
    const result = await reviewService.updateApprovalStatus(id, reviewStatus, auditContextOf(req));

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Review approval status updated successfully',
        data: result
    });
});

const deleteReview = catchAsync(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const userId = req.user!.id;
    await reviewService.deleteReview(id, userId, req.user!.role);

    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: 'Review deleted successfully',
        data: null
    });
});

/** B3 (admin): re-run the moderation agent on one review */
const analyzeReview = catchAsync(async (req: Request, res: Response) => {
    const result = await reviewModerationService.analyzeAndStore(req.params.id as string, { notifyAdmins: false });
    sendResponse(res, {
        httpStatusCode: result ? status.OK : status.NOT_FOUND,
        success: Boolean(result),
        message: result ? 'Review analysed' : 'Review not found or could not be analysed',
        data: result
    });
});

/** B3 (admin): analyse every PENDING review that has no suggestion yet */
const analyzePendingReviews = catchAsync(async (_req: Request, res: Response) => {
    const result = await reviewModerationService.analyzePending();
    sendResponse(res, {
        httpStatusCode: status.OK,
        success: true,
        message: `${result.analysed} review(s) analysed`,
        data: result
    });
});

export const reviewController = {
    analyzeReview,
    analyzePendingReviews,
    createReview,
    getAllReviews,
    getReviewById,
    updateReview,
    updateApprovalStatus,
    deleteReview
};
