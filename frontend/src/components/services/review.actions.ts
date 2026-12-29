"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { ICreateReview, IReview, IReviewAnalysis, IReviewListData, ReviewStatus } from "@/types/review.types";

export async function getReviewsAction(queryString?: string): Promise<ApiResult<IReviewListData>> {
  return safeRequest(
    () => httpClient.get<IReviewListData>(queryString ? `/review?${queryString}` : "/review"),
    "Failed to load reviews",
  );
}

export async function updateReviewStatusAction(
  id: string,
  status: ReviewStatus,
): Promise<ApiResult<IReview>> {
  return safeRequest(
    () => httpClient.patch<IReview>(`/review/${encodeURIComponent(id)}/status`, { status }),
    "Failed to update review status",
  );
}

/** B3 (admin): re-run the moderation agent on one review */
export async function analyzeReviewAction(id: string): Promise<ApiResult<IReviewAnalysis>> {
  if (!id) return { success: false, message: "Review id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.post<IReviewAnalysis>(`/review/${encodeURIComponent(id)}/analyze`, {}),
    "Failed to analyse the review",
  );
}

export async function createReviewAction(payload: ICreateReview): Promise<ApiResult<IReview>> {
  const rating = Number(payload.rating);
  const comment = String(payload.comment ?? "").trim();
  if (!payload.event_id) return { success: false, message: "Event information is missing." };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { success: false, message: "Rating must be between 1 and 5." };
  }
  if (comment.length < 10 || comment.length > 1000) {
    return { success: false, message: "Comment must be 10–1000 characters long." };
  }
  return safeRequest(
    () => httpClient.post<IReview>("/review", { event_id: payload.event_id, rating, comment }),
    "Failed to create review. Please try again.",
  );
}
