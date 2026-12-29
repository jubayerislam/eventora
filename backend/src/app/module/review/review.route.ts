import { Router } from "express";
import { reviewController } from "./review.controller.js";
import { checkAuth, optionalAuth } from "../../middleware/checkAuth.js";
import { Role } from "../../../generated/prisma/enums.js";
import { validateRequest } from "../../middleware/validateRequest.js";
import { ReviewValidation } from "./review.validation.js";

const router: Router = Router();

// Create new review (Customer Only)
router.post(
    '/',
    checkAuth(Role.CUSTOMER),
    validateRequest(ReviewValidation.createReviewValidationSchema),
    reviewController.createReview
);

// Get all reviews — public (APPROVED only, safe fields) or authenticated (role-scoped)
router.get(
    '/',
    optionalAuth,
    reviewController.getAllReviews
);

// B3 moderation agent (Admin only): analyse all PENDING reviews without a suggestion / re-analyse one
router.post(
    '/moderation/analyze-pending',
    checkAuth(Role.ADMIN),
    reviewController.analyzePendingReviews
);

router.post(
    '/:id/analyze',
    checkAuth(Role.ADMIN),
    reviewController.analyzeReview
);

// Get a single review by ID
router.get(
    '/:id',
    reviewController.getReviewById
);

// Update a review (Customer Only)
router.patch(
    '/:id',
    checkAuth(Role.CUSTOMER),
    validateRequest(ReviewValidation.updateReviewValidationSchema),
    reviewController.updateReview
);

// Update review approval status (Admin Only)
router.patch(
    '/:id/status',
    checkAuth(Role.ADMIN),
    validateRequest(ReviewValidation.updateApprovalValidationSchema),
    reviewController.updateApprovalStatus
);

// Delete a review (Customer & Admin)
router.delete(
    '/:id',
    checkAuth(Role.CUSTOMER, Role.ADMIN),
    reviewController.deleteReview
);

export const reviewRoutes: Router = router;
