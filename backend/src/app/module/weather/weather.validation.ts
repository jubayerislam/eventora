import { z } from "zod";
import { SAFETY_LEVELS } from "./weatherRules.js";

const num = (min: number, max: number, label: string) =>
    z.number({ message: `${label} must be a number` }).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);
const int = (min: number, max: number, label: string) => num(min, max, label).int(`${label} must be a whole number`);

export const updateWeatherSettingsSchema = z
    .object({
        enabled: z.boolean(),
        interval_minutes: int(15, 24 * 60, "Interval"),
        horizon_hours: int(6, 168, "Horizon"),
        stale_after_minutes: int(15, 7 * 24 * 60, "Stale after"),
        wave_caution_m: num(0.1, 10, "Wave caution"),
        wave_unsafe_m: num(0.1, 15, "Wave unsafe"),
        wind_caution_kmh: num(1, 200, "Wind caution"),
        wind_unsafe_kmh: num(1, 250, "Wind unsafe"),
        gust_caution_kmh: num(1, 300, "Gust caution"),
        rain_prob_caution: int(0, 100, "Rain probability"),
        rain_mm_caution: num(0.1, 200, "Heavy rain"),
        signal_unsafe_level: int(1, 10, "Unsafe signal level"),
        latitude: num(-90, 90, "Latitude"),
        longitude: num(-180, 180, "Longitude"),
        water_keywords: z
            .array(z.string().trim().toLowerCase().min(2, "Keywords need at least 2 letters").max(40))
            .max(50, "At most 50 keywords"),
        assess_all_events: z.boolean(),
    })
    .partial()
    .strict();

export const setSignalSchema = z
    .object({
        level: int(0, 10, "Signal level"),
        note: z.string().trim().max(300, "Note is too long").optional(),
    })
    .strict();

export const decisionSchema = z.object({ note: z.string().trim().max(300, "Note is too long").optional() }).strict();

const page = z.coerce.number().int().min(1).optional();
const limit = z.coerce.number().int().min(1).max(100).optional();

export const listAlertsQuerySchema = z.object({
    level: z.enum(SAFETY_LEVELS).optional(),
    status: z.enum(["OPEN", "CANCELLED", "IGNORED"]).optional(),
    /** true: SAFE slots too (default: only CAUTION / UNSAFE) */
    include_safe: z
        .enum(["true", "false"])
        .optional()
        .transform((v) => v === "true"),
    event_id: z.string().trim().min(1).max(64).optional(),
    page,
    limit,
});

export const listLogsQuerySchema = z.object({
    action: z.string().trim().max(40).optional(),
    success: z.enum(["true", "false"]).optional(),
    page,
    limit,
});

export type TUpdateWeatherSettings = z.infer<typeof updateWeatherSettingsSchema>;
export type TSetSignal = z.infer<typeof setSignalSchema>;
export type TListAlertsQuery = z.infer<typeof listAlertsQuerySchema>;
export type TListLogsQuery = z.infer<typeof listLogsQuerySchema>;
