/** B4 price suggestions · B5 demand forecast · B8 owner insights · B7 risk flags */

export type DataQuality = "insufficient" | "weak" | "fair" | "good";
export type Season = "peak" | "shoulder" | "off";
export type DayPart = "morning" | "afternoon" | "evening";

export interface IForecastPoint {
  week_start: string;
  expected: number;
  low: number;
  high: number;
  seasonal_index: number;
  season: Season;
}

export interface IWeekdayStat {
  dow: number;
  label: string;
  slots: number;
  capacity: number;
  booked: number;
  occupancy: number | null;
}

export interface ISlotPattern {
  dow: number;
  day_part: DayPart;
  slots: number;
  occupancy: number;
}

export interface IForecast {
  history: { week_start: string; bookings: number; seats: number }[];
  current_week: { week_start: string; bookings_so_far: number; seats_so_far: number };
  forecast: IForecastPoint[];
  totals: { expected: number; low: number; high: number };
  model: { method: string; level: number; trend: number; error_sd: number | null; weeks_of_history: number; data_quality: DataQuality };
  seasonality: { month: string; index: number }[];
  weekdays: IWeekdayStat[];
  busiest: ISlotPattern | null;
  upcoming: { slots: number; occupancy: number | null; days: number };
  note: string;
}

export interface IInsightsSummary {
  scope: { owner_id: string | null; name: string | null };
  period: { days: number; from: string; to: string };
  kpis: {
    bookings: number;
    bookings_change_percent: number | null;
    seats: number;
    revenue: number;
    revenue_change_percent: number | null;
    cancellations: number;
    cancellation_rate: number | null;
    avg_rating: number | null;
    reviews: number;
    upcoming_occupancy: number | null;
    upcoming_slots: number;
  };
  top_events: { event_id: string; title: string; bookings: number; revenue: number }[];
  busiest: ISlotPattern | null;
  forecast: { totals: { expected: number; low: number; high: number }; weeks: IForecastPoint[]; data_quality: DataQuality };
  pricing: { open: number; top: { title: string; current: number; suggested: number; revenue_change: number } | null };
  lines_en: string[];
  lines_bn: string[];
  suggestions: { en: string; bn: string }[];
  generated_by: string;
  generated_at: string;
}

export interface IInsightsAnswer {
  question: string;
  intent: string;
  period: { key: string; label: string; from: string; to: string };
  answer_en: string;
  answer_bn: string;
  data: unknown;
  suggested_questions: string[];
}

export type PriceAction = "RAISE" | "LOWER" | "HOLD";
export type PriceSuggestionStatus = "OPEN" | "ACCEPTED" | "IGNORED" | "EXPIRED";

export interface IPriceSuggestion {
  id: string;
  event_id: string;
  status: PriceSuggestionStatus;
  action: PriceAction;
  current_price: number;
  suggested_price: number;
  band_low: number;
  band_high: number;
  min_allowed: number;
  max_allowed: number;
  change_percent: number;
  expected_revenue_change_percent: number;
  confidence: "low" | "medium" | "high";
  reasons: string[];
  reasons_bn: string[];
  generated_at: string;
  decided_at: string | null;
  decision_note: string | null;
  applied_price: number | null;
  event?: { title: string };
}

export interface IPricingOverview {
  events: {
    event: { id: string; title: string; per_person_price: number };
    settings: { max_change_percent: number; base_price: number | null };
    suggestion: IPriceSuggestion | null;
  }[];
  summary: { events: number; open: number; raise: number; lower: number };
  recent_decisions: IPriceSuggestion[];
  note: string;
  created?: number;
}

export interface IPriceDecisionResult {
  id: string;
  status: PriceSuggestionStatus;
  event_id: string;
  event_title?: string;
  old_price?: number;
  new_price?: number;
}

export type RiskRule = "DUPLICATE_TRX" | "REPEATED_REJECTIONS" | "BOOKING_SPAM" | "MANY_CANCELLATIONS" | "SHARED_SENDER_NUMBER" | "SHARED_IP";
export type RiskSeverity = "LOW" | "MEDIUM" | "HIGH";
export type RiskFlagStatus = "OPEN" | "REVIEWED" | "DISMISSED";

export interface IRiskFlag {
  id: string;
  rule: RiskRule;
  severity: RiskSeverity;
  status: RiskFlagStatus;
  subject_type: string;
  subject_id: string | null;
  subject_label: string | null;
  user_id: string | null;
  title: string;
  details: Record<string, unknown> | null;
  auto_action: string | null;
  occurrences: number;
  first_seen_at: string;
  last_seen_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
}

export interface IRiskFlagList {
  meta: { page: number; limit: number; total: number };
  data: IRiskFlag[];
  summary: { open: number; open_high: number; by_rule: Partial<Record<RiskRule, number>> };
}

export interface IRiskScanResult {
  signals: number;
  created: number;
  updated: number;
  skipped: number;
  by_rule: Record<string, number>;
}
