import { ModerationSuggestion, ReviewStatus } from "../../../generated/prisma/enums.js";

export interface ICreateReview {
    event_id: string;
    rating: number;
    comment?: string | undefined;
}

export interface IUpdateReview {
    rating?: number | undefined;
    comment?: string | undefined;
}

export interface IReviewFilters {
    searchTerm?: string | undefined;
    status?: ReviewStatus | undefined;
    event_id?: string | undefined;
    /** B3 (admin only): filter by the moderation suggestion */
    suggestion?: ModerationSuggestion | undefined;
}
