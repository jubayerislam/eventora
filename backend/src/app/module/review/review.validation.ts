import { z } from "zod";
import { ReviewStatus } from "../../../generated/prisma/enums.js";

const rating = z.coerce.number().int().min(1, { message: "Rating must be between 1 and 5" }).max(5, { message: "Rating must be between 1 and 5" });
const comment = z.string().trim().max(1000, { message: "Comment is too long" }).optional();

const createReviewValidationSchema = z.object({
    event_id: z.uuid({ message: "Invalid Event ID format" }),
    rating,
    comment,
});

const updateReviewValidationSchema = z
    .object({
        rating: rating.optional(),
        comment,
    })
    .refine((data) => data.rating !== undefined || data.comment !== undefined, {
        message: "At least one field must be provided to update",
    });

const updateApprovalValidationSchema = z.object({
    status: z.enum(ReviewStatus),
});

export const ReviewValidation = {
    createReviewValidationSchema,
    updateReviewValidationSchema,
    updateApprovalValidationSchema,
};
