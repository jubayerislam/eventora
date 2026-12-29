export type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface IReview {
  id: string;
  event_id: string;
  customer_id: string;

  rating: number;
  comment: string;

  status: ReviewStatus;

  createdAt: Date;
  updatedAt: Date;

  customer: IReviewCustomer;
  event: IReviewEvent;
  /** B3: moderation agent suggestion (admin list only) */
  analysis?: IReviewAnalysis | null;
}

export type ModerationSuggestion = "APPROVE" | "REVIEW" | "REJECT";

export interface IReviewAnalysis {
  id: string;
  review_id: string;
  suggestion: ModerationSuggestion;
  reasons: string[];
  reasons_bn: string[];
  flags: string[];
  sentiment: "positive" | "neutral" | "negative";
  toxicity: number;
  spam: boolean;
  language: "bn" | "en" | "mixed";
  topics: string[];
  summary: string;
  provider: string;
  decision: ReviewStatus | null;
  decided_by: string | null;
  decided_at: string | null;
}

export interface IReviewCustomer {
  id: string;
  name: string;
  email: string;
  profile_picture?: string | null;
}

export interface IReviewEvent {
  id: string;
  title: string;
  location: string;
}

export interface ICreateReview {
  event_id: string;
  rating: number;
  comment: string;
}

export interface IUpdateReview {
  rating?: number;
  comment?: string;
  status?: ReviewStatus; // admin use
}

export interface IReviewListData {
  meta?: {
    page: number;
    limit: number;
    total: number;
  };
  data: IReview[];
}

