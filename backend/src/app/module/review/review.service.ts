import status from "http-status";
import AppError from "../../errorHelpers/AppError.js";
import { prisma } from "../../lib/prisma.js";
import { ICreateReview, IReviewFilters, IUpdateReview } from "./review.interface.js";
import { IPaginationOptions } from "../../interfaces/pagination.interface.js";
import { calculatePagination } from "../../utils/calculatePagination.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { BookingStatus, ReviewStatus, Role } from "../../../generated/prisma/enums.js";
import { reviewModerationService } from "./reviewModeration.service.js";
import { AuditAction, IAuditContext, recordAudit } from "../audit/audit.service.js";

export const REVIEW_SORT_FIELDS = ["createdAt", "updatedAt", "rating"] as const;

type Tx = Prisma.TransactionClient;

/** average_rating / total_reviews are computed from APPROVED reviews only. */
export const recalculateEventRating = async (tx: Tx, eventId: string) => {
    const stats = await tx.review.aggregate({
        where: { event_id: eventId, status: ReviewStatus.APPROVED },
        _avg: { rating: true },
        _count: { id: true },
    });

    await tx.event.update({
        where: { id: eventId },
        data: {
            average_rating: Math.round((stats._avg.rating ?? 0) * 100) / 100,
            total_reviews: stats._count.id,
        },
    });
};

const publicReviewSelect = {
    id: true,
    event_id: true,
    rating: true,
    comment: true,
    createdAt: true,
    customer: { select: { name: true, profile_picture: true } },
    event: { select: { id: true, title: true } },
} satisfies Prisma.ReviewSelect;

const createReview = async (userId: string, payload: ICreateReview) => {
    const customer = await prisma.customer.findUnique({ where: { user_id: userId } });

    if (!customer || customer.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Customer profile not found. Please setup a customer profile.");
    }

    const event = await prisma.event.findUnique({ where: { id: payload.event_id } });
    if (!event || event.isDeleted) {
        throw new AppError(status.NOT_FOUND, "Event not found");
    }

    const attended = await prisma.booking.findFirst({
        where: {
            event_id: payload.event_id,
            customer_id: customer.id,
            status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
        },
        select: { id: true },
    });

    if (!attended) {
        throw new AppError(status.FORBIDDEN, "You can only review events you have a confirmed booking for");
    }

    const existingReview = await prisma.review.findUnique({
        where: {
            unique_event_customer_review: {
                event_id: payload.event_id,
                customer_id: customer.id,
            },
        },
    });

    if (existingReview) {
        throw new AppError(status.CONFLICT, "You have already reviewed this event");
    }

    const created = await prisma.$transaction(async (tx) => {
        const createdReview = await tx.review.create({
            data: {
                event_id: payload.event_id,
                customer_id: customer.id,
                rating: payload.rating,
                comment: payload.comment ?? null,
                status: ReviewStatus.PENDING,
            },
        });

        await recalculateEventRating(tx, payload.event_id);
        return createdReview;
    });

    // B3: rule-based moderation suggestion for the admin (never fails the request)
    await reviewModerationService.analyzeAndStore(created.id);
    return created;
};

/**
 * Admin: every review with full details.
 * Others: APPROVED reviews (plus a customer's own reviews of any status), minimal reviewer info.
 */
const getAllReviews = async (
    filters: IReviewFilters,
    options: IPaginationOptions,
    role: Role | null,
    userId: string | null,
) => {
    const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options, REVIEW_SORT_FIELDS);

    const andConditions: Prisma.ReviewWhereInput[] = [];

    const searchTerm = filters.searchTerm?.trim();
    if (searchTerm) andConditions.push({ comment: { contains: searchTerm, mode: "insensitive" } });
    if (filters.event_id) andConditions.push({ event_id: filters.event_id });
    if (filters.status) andConditions.push({ status: filters.status });
    if (role === Role.ADMIN && filters.suggestion) andConditions.push({ analysis: { is: { suggestion: filters.suggestion } } });

    if (role !== Role.ADMIN) {
        andConditions.push(
            role === Role.CUSTOMER && userId
                ? { OR: [{ status: ReviewStatus.APPROVED }, { customer: { user_id: userId } }] }
                : { status: ReviewStatus.APPROVED },
        );
        // anonymous / non-admin: never show reviews of deleted events
        andConditions.push({ event: { isDeleted: false } });
    }

    const whereCondition: Prisma.ReviewWhereInput = andConditions.length > 0 ? { AND: andConditions } : {};
    const orderBy = { [sortBy]: sortOrder };

    const [reviews, total] = await Promise.all([
        role === Role.ADMIN
            ? prisma.review.findMany({
                  where: whereCondition,
                  include: {
                      customer: { select: { id: true, name: true, email: true, profile_picture: true } },
                      event: { select: { id: true, title: true } },
                      analysis: true,
                  },
                  skip,
                  take: limit,
                  orderBy,
              })
            : prisma.review.findMany({
                  where: whereCondition,
                  select: { ...publicReviewSelect, status: true },
                  skip,
                  take: limit,
                  orderBy,
              }),
        prisma.review.count({ where: whereCondition }),
    ]);

    return {
        meta: { page, limit, total },
        data: reviews,
    };
};

/** Public: only APPROVED reviews, safe fields only. */
const getReviewById = async (id: string) => {
    const review = await prisma.review.findFirst({
        where: { id, status: ReviewStatus.APPROVED, event: { isDeleted: false } },
        select: publicReviewSelect,
    });

    if (!review) {
        throw new AppError(status.NOT_FOUND, "Review not found");
    }

    return review;
};

const updateReview = async (id: string, userId: string, payload: IUpdateReview) => {
    const review = await prisma.review.findUnique({
        where: { id },
        include: { customer: true },
    });

    if (!review) {
        throw new AppError(status.NOT_FOUND, "Review not found");
    }

    if (review.customer.user_id !== userId) {
        throw new AppError(status.FORBIDDEN, "You are not authorized to update this review");
    }

    const updated = await prisma.$transaction(async (tx) => {
        const updatedReview = await tx.review.update({
            where: { id },
            data: {
                ...(payload.rating !== undefined ? { rating: payload.rating } : {}),
                ...(payload.comment !== undefined ? { comment: payload.comment } : {}),
                // an edited review must be moderated again
                status: ReviewStatus.PENDING,
            },
        });

        await recalculateEventRating(tx, review.event_id);
        return updatedReview;
    });

    // B3: an edited review is analysed again
    await reviewModerationService.analyzeAndStore(updated.id);
    return updated;
};

const updateApprovalStatus = async (id: string, reviewStatus: ReviewStatus, audit?: IAuditContext) => {
    const review = await prisma.review.findUnique({ where: { id } });

    if (!review) {
        throw new AppError(status.NOT_FOUND, "Review not found");
    }

    const updated = await prisma.$transaction(async (tx) => {
        const updatedReview = await tx.review.update({
            where: { id },
            data: { status: reviewStatus },
        });

        await recalculateEventRating(tx, review.event_id);
        return updatedReview;
    });

    if (audit) {
        // B3 human decision next to the AI suggestion + C6 audit entry
        await reviewModerationService.recordDecision(id, reviewStatus, audit.actor.id ?? "");
        await recordAudit(audit, {
            action: AuditAction.REVIEW_STATUS_CHANGED,
            entity: "review",
            entity_id: id,
            before: { status: review.status },
            after: { status: updated.status },
        });
    }
    return updated;
};

const deleteReview = async (id: string, userId: string, role: Role) => {
    const review = await prisma.review.findUnique({
        where: { id },
        include: { customer: true },
    });

    if (!review) {
        throw new AppError(status.NOT_FOUND, "Review not found");
    }

    if (review.customer.user_id !== userId && role !== Role.ADMIN) {
        throw new AppError(status.FORBIDDEN, "You are not authorized to delete this review");
    }

    await prisma.$transaction(async (tx) => {
        await tx.review.delete({ where: { id } });
        await recalculateEventRating(tx, review.event_id);
    });

    return null;
};

export const reviewService = {
    createReview,
    getAllReviews,
    getReviewById,
    updateReview,
    updateApprovalStatus,
    deleteReview,
};
