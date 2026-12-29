/** B2 — weather / sea-safety agent */
export type SafetyLevel = "SAFE" | "CAUTION" | "UNSAFE";
export type SafetyAlertStatus = "OPEN" | "CANCELLED" | "IGNORED";

export interface IWindowMetrics {
  wave_m: number | null;
  wind_kmh: number | null;
  gust_kmh: number | null;
  rain_prob: number | null;
  rain_mm: number | null;
  thunder: boolean;
  hours: number;
}

export interface IWeatherSettings {
  id: string;
  enabled: boolean;
  interval_minutes: number;
  horizon_hours: number;
  stale_after_minutes: number;
  wave_caution_m: number;
  wave_unsafe_m: number;
  wind_caution_kmh: number;
  wind_unsafe_kmh: number;
  gust_caution_kmh: number;
  rain_prob_caution: number;
  rain_mm_caution: number;
  signal_unsafe_level: number;
  signal_level: number;
  signal_note: string | null;
  signal_updated_at: string | null;
  latitude: number;
  longitude: number;
  water_keywords: string[];
  assess_all_events: boolean;
  last_run_at: string | null;
  last_run_ok: boolean | null;
  last_run_error: string | null;
  updatedAt: string;
  stats: { open_unsafe: number; open_caution: number; tracked_slots: number };
}

export type IUpdateWeatherSettings = Partial<
  Pick<
    IWeatherSettings,
    | "enabled"
    | "interval_minutes"
    | "horizon_hours"
    | "stale_after_minutes"
    | "wave_caution_m"
    | "wave_unsafe_m"
    | "wind_caution_kmh"
    | "wind_unsafe_kmh"
    | "gust_caution_kmh"
    | "rain_prob_caution"
    | "rain_mm_caution"
    | "signal_unsafe_level"
    | "latitude"
    | "longitude"
    | "water_keywords"
    | "assess_all_events"
  >
>;

export interface IRunResult {
  trigger: "schedule" | "manual" | "signal";
  ran_at: string;
  assessed: number;
  levels: Record<SafetyLevel, number>;
  stale: number;
  signal_level: number;
  locations: { key: string; name: string; ok: boolean; error: string | null; used_fallback: boolean }[];
}

export interface ISetSignalResult {
  signal_level: number;
  signal_note: string | null;
  signal_updated_at: string | null;
  run: IRunResult;
}

export interface ISafetyAlert {
  id: string;
  slot_id: string;
  event_id: string;
  level: SafetyLevel;
  reasons: string[];
  reasons_bn: string[];
  message_en: string;
  message_bn: string;
  metrics: IWindowMetrics | null;
  signal_level: number;
  location_name: string;
  forecast_at: string | null;
  assessed_at: string;
  stale: boolean;
  stale_reason: string | null;
  status: SafetyAlertStatus;
  decided_at: string | null;
  decided_level: SafetyLevel | null;
  decision_note: string | null;
  slot: { id: string; start_at: string; end_at: string; status: "OPEN" | "CANCELLED"; capacity: number; remaining_seats: number };
  event: { id: string; title: string; location: string | null; owner: { name: string; business_name: string | null } };
  active_bookings: number;
  seats: number;
  refund_total: number;
  can_decide: boolean;
  needs_admin_attention: boolean;
}

export interface ISafetyAlertList {
  meta: { page: number; limit: number; total: number };
  data: ISafetyAlert[];
  summary: {
    open_unsafe: number;
    open_caution: number;
    signal_level: number;
    signal_unsafe_level: number;
    signal_note: string | null;
    last_run_at: string | null;
    last_run_ok: boolean | null;
  };
}

export interface ICancelFromAlertResult {
  alert_id: string;
  event_title: string;
  slot_id: string;
  deleted: boolean;
  cancelled: boolean;
  cancelled_bookings: number;
  refund_failed: number;
  refunds: { bookings: number; refund_total: number; all_full_refund: boolean; manual_refunds_due: number };
}

export interface ISlotSafety {
  slot_id: string;
  start_at: string;
  end_at: string;
  level: SafetyLevel;
  reasons: string[];
  reasons_bn: string[];
  stale: boolean;
  assessed_at: string;
  notice: { en: string; bn: string };
}

export interface IEventSafety {
  event_id: string;
  signal_level: number;
  signal_in_force: boolean;
  worst_level: SafetyLevel | null;
  risky_slots: number;
  slots: ISlotSafety[];
}

/** GET /weather/today: public sea conditions of a known place */
export interface ISeaToday {
  place: { key: string; name: string };
  temp_c: number | null;
  weather_code: number | null;
  sunrise: string | null;
  sunset: string | null;
  wave_m: number | null;
  wind_kmh: number | null;
  rain_prob: number | null;
  /** null = not enough data for a verdict */
  level: SafetyLevel | null;
  reasons: string[];
  reasons_bn: string[];
  signal_level: number;
  updated_at: string;
}

export interface IAiLog {
  id: string;
  agent: string;
  action: string;
  provider: string;
  model: string | null;
  ref_type: string | null;
  ref_id: string | null;
  input: unknown;
  output: unknown;
  success: boolean;
  error: string | null;
  tokens_in: number | null;
  tokens_out: number | null;
  duration_ms: number | null;
  createdAt: string;
  actor: { id: string; name: string; role: string } | null;
}

export interface IAiLogList {
  meta: { page: number; limit: number; total: number };
  data: IAiLog[];
}
