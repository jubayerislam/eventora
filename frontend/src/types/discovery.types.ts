/** A4 categories, B1 recommendations, C10 map — shapes returned by the API. */
import type { IEvent } from "./event.types";

/** Category as embedded in an event */
export interface IEventCategory {
  id: string;
  name: string;
  name_bn?: string | null;
  slug: string;
  icon?: string | null;
}

/** Public category list item */
export interface ICategory extends IEventCategory {
  description?: string | null;
  event_count: number;
}

/** Admin category list item */
export interface IAdminCategory extends ICategory {
  sort_order: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IPopularTag {
  tag: string;
  count: number;
}

export interface IEventMapPin {
  id: string;
  title: string;
  location: string | null;
  latitude: number;
  longitude: number;
  per_person_price: number;
  average_rating: number;
  total_reviews: number;
  image: string | null;
  category: IEventCategory | null;
}

export type RecommendationReason = "also_booked" | "similar_to_your_bookings" | "popular" | string;

export interface IRecommendedEvent extends IEvent {
  recommendation: {
    score: number;
    reasons: RecommendationReason[];
    safety_level: "SAFE" | "CAUTION" | "UNSAFE" | null;
  };
}

export interface IForYouData {
  strategy: "personal" | "popular";
  data: IRecommendedEvent[];
}

export interface IRecommendationStatus {
  counts: Record<"USER" | "SIMILAR" | "POPULAR", number>;
  computed_at: string | null;
}

export interface IRecommendationEvaluation {
  k: number;
  train_bookings: number;
  test_bookings: number;
  users_evaluated: number;
  precision_at_k: number;
  recall_at_k: number;
  baseline_precision_at_k: number;
  baseline_recall_at_k: number;
}

export interface IRecomputeResult {
  events: number;
  customers: number;
  bookings: number;
  rows: number;
  computed_at: string;
  duration_ms: number;
}

export interface ICategoryInput {
  name?: string;
  name_bn?: string | null;
  slug?: string;
  description?: string | null;
  icon?: string | null;
  sort_order?: number;
  isActive?: boolean;
}
