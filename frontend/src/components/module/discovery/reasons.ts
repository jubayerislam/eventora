import type { RecommendationReason } from "@/types/discovery.types";

/** Short human label for the strongest recommendation reason. */
export const reasonLabel = (reasons: RecommendationReason[], fallback = "Popular now") => {
  if (reasons.includes("also_booked")) return "Guests also booked";
  if (reasons.includes("similar_to_your_bookings")) return "Like your bookings";
  if (reasons.includes("popular")) return "Popular now";
  return fallback;
};
