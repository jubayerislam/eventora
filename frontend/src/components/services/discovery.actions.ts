"use server";

/** A4 categories & tags, B1 recommendations, C10 map pins (server actions, never throw). */
import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type {
  IAdminCategory,
  ICategory,
  ICategoryInput,
  IEventMapPin,
  IForYouData,
  IPopularTag,
  IRecommendationEvaluation,
  IRecommendationStatus,
  IRecommendedEvent,
  IRecomputeResult,
} from "@/types/discovery.types";

export async function getCategoriesAction(): Promise<ApiResult<ICategory[]>> {
  return safeRequest(() => httpClient.get<ICategory[]>("/categories"), "Failed to load categories");
}

export async function getPopularTagsAction(): Promise<ApiResult<IPopularTag[]>> {
  return safeRequest(() => httpClient.get<IPopularTag[]>("/categories/tags"), "Failed to load tags");
}

/** Same query string as the listing (filters are applied to the pins too). */
export async function getEventMapPinsAction(queryString?: string): Promise<ApiResult<IEventMapPin[]>> {
  return safeRequest(
    () => httpClient.get<IEventMapPin[]>(queryString ? `/event/map?${queryString}` : "/event/map"),
    "Failed to load the map",
  );
}

/** Personal for a logged-in customer (cookies are forwarded), popular otherwise. */
export async function getForYouAction(limit = 8): Promise<ApiResult<IForYouData>> {
  return safeRequest(
    () => httpClient.get<IForYouData>(`/recommendations/for-you?limit=${encodeURIComponent(String(limit))}`),
    "Failed to load recommendations",
  );
}

export async function getSimilarEventsAction(eventId: string, limit = 6): Promise<ApiResult<IRecommendedEvent[]>> {
  if (!eventId) return { success: false, message: "Event id is required", statusCode: 404 };
  return safeRequest(
    () =>
      httpClient.get<IRecommendedEvent[]>(
        `/recommendations/similar/${encodeURIComponent(eventId)}?limit=${encodeURIComponent(String(limit))}`,
      ),
    "Failed to load similar events",
  );
}

// ---------- admin ----------
export async function getAdminCategoriesAction(): Promise<ApiResult<IAdminCategory[]>> {
  return safeRequest(() => httpClient.get<IAdminCategory[]>("/categories/admin"), "Failed to load categories");
}

export async function createCategoryAction(payload: ICategoryInput): Promise<ApiResult<IAdminCategory>> {
  return safeRequest(() => httpClient.post<IAdminCategory>("/categories", payload), "Failed to create the category");
}

export async function updateCategoryAction(id: string, payload: ICategoryInput): Promise<ApiResult<IAdminCategory>> {
  return safeRequest(
    () => httpClient.patch<IAdminCategory>(`/categories/${encodeURIComponent(id)}`, payload),
    "Failed to update the category",
  );
}

export async function deleteCategoryAction(id: string): Promise<ApiResult<null>> {
  return safeRequest(
    () => httpClient.delete<null>(`/categories/${encodeURIComponent(id)}`),
    "Failed to delete the category",
  );
}

export async function getRecommendationStatusAction(): Promise<ApiResult<IRecommendationStatus>> {
  return safeRequest(
    () => httpClient.get<IRecommendationStatus>("/recommendations/status"),
    "Failed to load recommendation status",
  );
}

export async function evaluateRecommendationsAction(k = 5): Promise<ApiResult<IRecommendationEvaluation>> {
  return safeRequest(
    () => httpClient.get<IRecommendationEvaluation>(`/recommendations/evaluate?k=${encodeURIComponent(String(k))}`),
    "Failed to evaluate recommendations",
  );
}

export async function recomputeRecommendationsAction(): Promise<ApiResult<IRecomputeResult>> {
  return safeRequest(
    () => httpClient.post<IRecomputeResult>("/recommendations/recompute", {}),
    "Failed to recompute recommendations",
  );
}
