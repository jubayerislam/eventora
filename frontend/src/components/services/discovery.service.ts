/**
 * Discovery API for React Query (throws client-side with the backend message).
 * Raw, non-throwing versions live in "./discovery.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import type { ICategoryInput } from "@/types/discovery.types";
import {
  createCategoryAction,
  deleteCategoryAction,
  evaluateRecommendationsAction,
  getAdminCategoriesAction,
  getCategoriesAction,
  getEventMapPinsAction,
  getForYouAction,
  getPopularTagsAction,
  getRecommendationStatusAction,
  getSimilarEventsAction,
  recomputeRecommendationsAction,
  updateCategoryAction,
} from "./discovery.actions";

export const getCategories = () => unwrap(getCategoriesAction());
export const getPopularTags = () => unwrap(getPopularTagsAction());
export const getEventMapPins = (queryString?: string) => unwrap(getEventMapPinsAction(queryString));
export const getForYou = (limit?: number) => unwrap(getForYouAction(limit));
export const getSimilarEvents = (eventId: string, limit?: number) => unwrap(getSimilarEventsAction(eventId, limit));

export const getAdminCategories = () => unwrap(getAdminCategoriesAction());
export const createCategory = (payload: ICategoryInput) => unwrap(createCategoryAction(payload));
export const updateCategory = (id: string, payload: ICategoryInput) => unwrap(updateCategoryAction(id, payload));
export const deleteCategory = (id: string) => unwrap(deleteCategoryAction(id));
export const getRecommendationStatus = () => unwrap(getRecommendationStatusAction());
export const evaluateRecommendations = (k?: number) => unwrap(evaluateRecommendationsAction(k));
export const recomputeRecommendations = () => unwrap(recomputeRecommendationsAction());
