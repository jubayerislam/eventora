/**
 * Review API for React Query (throws client-side with the backend message).
 * Raw, non-throwing versions live in "./review.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import type { ICreateReview, ReviewStatus } from "@/types/review.types";
import { createReviewAction, getReviewsAction, updateReviewStatusAction } from "./review.actions";

export const getReviews = (queryString?: string) => unwrap(getReviewsAction(queryString));

export const updateReviewStatus = (id: string, status: ReviewStatus) =>
  unwrap(updateReviewStatusAction(id, status));

export const createReview = (payload: ICreateReview) => unwrap(createReviewAction(payload));
