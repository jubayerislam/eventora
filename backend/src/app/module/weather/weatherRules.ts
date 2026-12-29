/**
 * B2 — sea-safety rules. Pure functions only (no database, no network), unit-tested in
 * __tests__/weatherRules.test.ts.
 *
 * Default thresholds (FEATURE_SPEC B2, editable by admins in WeatherSettings):
 *
 * | Level   | Rule                                                                              |
 * |---------|-----------------------------------------------------------------------------------|
 * | UNSAFE  | wave > 2.5 m  OR wind > 45 km/h  OR manual port signal >= 3                         |
 * | CAUTION | wave >= 1.5 m OR wind >= 30 km/h OR gust >= 50 km/h OR thunderstorm forecast        |
 * |         | OR rain probability > 60 % OR rain >= 7.5 mm/h                                     |
 * | SAFE    | everything else                                                                   |
 *
 * The manual port signal (set by an admin, the Bangladesh Meteorological Department has no public API)
 * overrides the forecast: it applies even when the forecast is missing or stale.
 */

export const SAFETY_LEVELS = ["SAFE", "CAUTION", "UNSAFE"] as const;
export type TSafetyLevel = (typeof SAFETY_LEVELS)[number];

const SEVERITY: Record<TSafetyLevel, number> = { SAFE: 0, CAUTION: 1, UNSAFE: 2 };
export const severityOf = (level: TSafetyLevel) => SEVERITY[level];
export const worstLevel = (levels: TSafetyLevel[]): TSafetyLevel =>
    levels.reduce<TSafetyLevel>((worst, l) => (SEVERITY[l] > SEVERITY[worst] ? l : worst), "SAFE");

/** One forecast hour (epoch ms). Missing values are null. */
export interface IHourPoint {
    t: number;
    wave_m: number | null;
    wind_kmh: number | null;
    gust_kmh: number | null;
    rain_prob: number | null;
    rain_mm: number | null;
    /** WMO weather code (95, 96, 99 = thunderstorm) */
    code: number | null;
}

/** Worst values over the hours of a slot. null fields = not available in the forecast. */
export interface IWindowMetrics {
    wave_m: number | null;
    wind_kmh: number | null;
    gust_kmh: number | null;
    rain_prob: number | null;
    rain_mm: number | null;
    thunder: boolean;
    /** Forecast hours inside the window */
    hours: number;
}

export interface IThresholds {
    wave_caution_m: number;
    wave_unsafe_m: number;
    wind_caution_kmh: number;
    wind_unsafe_kmh: number;
    gust_caution_kmh: number;
    rain_prob_caution: number;
    rain_mm_caution: number;
    signal_unsafe_level: number;
}

export const DEFAULT_THRESHOLDS: IThresholds = {
    wave_caution_m: 1.5,
    wave_unsafe_m: 2.5,
    wind_caution_kmh: 30,
    wind_unsafe_kmh: 45,
    gust_caution_kmh: 50,
    rain_prob_caution: 60,
    rain_mm_caution: 7.5,
    signal_unsafe_level: 3,
};

export const THUNDER_CODES = new Set([95, 96, 99]);
const HOUR_MS = 60 * 60 * 1000;
/** Conditions an hour before the start matter too (getting the boats out, briefing). */
export const WINDOW_LEAD_MS = HOUR_MS;

const maxOf = (values: (number | null)[]) => {
    const present = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    return present.length ? Math.max(...present) : null;
};

/**
 * Worst conditions in [start − 1 h, end]. Hourly values describe the hour starting at `t`, so the hour
 * containing the end is included. Returns null when the forecast does not cover the slot.
 */
export const summarizeWindow = (points: IHourPoint[], startAt: Date, endAt: Date): IWindowMetrics | null => {
    const from = startAt.getTime() - WINDOW_LEAD_MS;
    const to = endAt.getTime();
    const hours = points.filter((p) => p.t + HOUR_MS > from && p.t <= to);
    if (hours.length === 0) return null;
    return {
        wave_m: maxOf(hours.map((h) => h.wave_m)),
        wind_kmh: maxOf(hours.map((h) => h.wind_kmh)),
        gust_kmh: maxOf(hours.map((h) => h.gust_kmh)),
        rain_prob: maxOf(hours.map((h) => h.rain_prob)),
        rain_mm: maxOf(hours.map((h) => h.rain_mm)),
        thunder: hours.some((h) => h.code !== null && THUNDER_CODES.has(h.code)),
        hours: hours.length,
    };
};

export interface IReason {
    level: TSafetyLevel;
    en: string;
    bn: string;
}

export interface IAssessment {
    level: TSafetyLevel;
    /** Most severe first */
    reasons: IReason[];
    /** true when the manual port signal decided the level */
    signal_override: boolean;
}

const fmt = (n: number, digits = 1) => (Math.round(n * 10 ** digits) / 10 ** digits).toString();
const bnDigits = (s: string) => s.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]!);

/**
 * Risk level + human-readable reasons. `metrics = null` means no forecast is available for the slot:
 * only the port signal can then raise the level.
 */
export const assessRisk = (metrics: IWindowMetrics | null, signalLevel: number, t: IThresholds = DEFAULT_THRESHOLDS): IAssessment => {
    const reasons: IReason[] = [];
    const add = (level: TSafetyLevel, en: string, bn: string) => reasons.push({ level, en, bn: bnDigits(bn) });

    const signalOverride = signalLevel >= t.signal_unsafe_level;
    if (signalOverride) {
        add(
            "UNSAFE",
            `Port signal ${signalLevel} is in force (unsafe from signal ${t.signal_unsafe_level})`,
            `${signalLevel} নম্বর বন্দর সংকেত চলছে (${t.signal_unsafe_level} বা তার বেশি হলে বিপজ্জনক)`,
        );
    }

    if (metrics) {
        const { wave_m, wind_kmh, gust_kmh, rain_prob, rain_mm } = metrics;
        if (wave_m !== null) {
            if (wave_m > t.wave_unsafe_m) add("UNSAFE", `Waves up to ${fmt(wave_m)} m (unsafe above ${t.wave_unsafe_m} m)`, `ঢেউ ${fmt(wave_m)} মি পর্যন্ত (${t.wave_unsafe_m} মি-এর বেশি বিপজ্জনক)`);
            else if (wave_m >= t.wave_caution_m) add("CAUTION", `Waves up to ${fmt(wave_m)} m (caution from ${t.wave_caution_m} m)`, `ঢেউ ${fmt(wave_m)} মি পর্যন্ত (${t.wave_caution_m} মি থেকে সতর্কতা)`);
        }
        if (wind_kmh !== null) {
            if (wind_kmh > t.wind_unsafe_kmh) add("UNSAFE", `Wind up to ${fmt(wind_kmh, 0)} km/h (unsafe above ${t.wind_unsafe_kmh} km/h)`, `বাতাস ঘণ্টায় ${fmt(wind_kmh, 0)} কিমি পর্যন্ত (${t.wind_unsafe_kmh} কিমির বেশি বিপজ্জনক)`);
            else if (wind_kmh >= t.wind_caution_kmh) add("CAUTION", `Wind up to ${fmt(wind_kmh, 0)} km/h (caution from ${t.wind_caution_kmh} km/h)`, `বাতাস ঘণ্টায় ${fmt(wind_kmh, 0)} কিমি পর্যন্ত (${t.wind_caution_kmh} কিমি থেকে সতর্কতা)`);
        }
        if (gust_kmh !== null && gust_kmh >= t.gust_caution_kmh) {
            add("CAUTION", `Gusts up to ${fmt(gust_kmh, 0)} km/h`, `দমকা হাওয়া ঘণ্টায় ${fmt(gust_kmh, 0)} কিমি পর্যন্ত`);
        }
        if (metrics.thunder) add("CAUTION", "Thunderstorm in the forecast", "বজ্রঝড়ের পূর্বাভাস আছে");
        if (rain_prob !== null && rain_prob > t.rain_prob_caution) {
            add("CAUTION", `${fmt(rain_prob, 0)}% chance of rain (caution above ${t.rain_prob_caution}%)`, `বৃষ্টির সম্ভাবনা ${fmt(rain_prob, 0)}% (${t.rain_prob_caution}%-এর বেশি হলে সতর্কতা)`);
        }
        if (rain_mm !== null && rain_mm >= t.rain_mm_caution) {
            add("CAUTION", `Heavy rain up to ${fmt(rain_mm)} mm/h`, `ভারী বৃষ্টি, ঘণ্টায় ${fmt(rain_mm)} মিমি পর্যন্ত`);
        }
    }

    const level = worstLevel(reasons.map((r) => r.level));

    if (!metrics) {
        add("SAFE", "No forecast is available for this time yet", "এই সময়ের পূর্বাভাস এখনো পাওয়া যায়নি");
    } else {
        if (metrics.wave_m === null) add("SAFE", "No wave forecast for this location", "এই জায়গার ঢেউয়ের পূর্বাভাস নেই");
        if (level === "SAFE") {
            const parts: string[] = [];
            const partsBn: string[] = [];
            if (metrics.wave_m !== null) {
                parts.push(`waves ${fmt(metrics.wave_m)} m`);
                partsBn.push(`ঢেউ ${fmt(metrics.wave_m)} মি`);
            }
            if (metrics.wind_kmh !== null) {
                parts.push(`wind ${fmt(metrics.wind_kmh, 0)} km/h`);
                partsBn.push(`বাতাস ঘণ্টায় ${fmt(metrics.wind_kmh, 0)} কিমি`);
            }
            add(
                "SAFE",
                parts.length ? `Within safe limits: ${parts.join(", ")}` : "Within safe limits",
                partsBn.length ? `নিরাপদ সীমার মধ্যে: ${partsBn.join(", ")}` : "নিরাপদ সীমার মধ্যে",
            );
        }
    }

    reasons.sort((a, b) => SEVERITY[b.level] - SEVERITY[a.level]);
    return { level, reasons, signal_override: signalOverride };
};

/** An IGNORED alert re-opens when the risk becomes worse than when the owner chose to continue. */
export const nextAlertStatus = (
    current: { status: "OPEN" | "CANCELLED" | "IGNORED"; decided_level: TSafetyLevel | null } | null,
    newLevel: TSafetyLevel,
): "OPEN" | "CANCELLED" | "IGNORED" => {
    if (!current) return "OPEN";
    if (current.status === "IGNORED" && severityOf(newLevel) > severityOf(current.decided_level ?? "SAFE")) return "OPEN";
    return current.status;
};
