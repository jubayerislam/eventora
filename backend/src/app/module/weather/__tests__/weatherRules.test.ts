import { describe, expect, it } from "vitest";
import { assessRisk, DEFAULT_THRESHOLDS, IHourPoint, IWindowMetrics, nextAlertStatus, summarizeWindow, worstLevel } from "../weatherRules.js";

const calm: IWindowMetrics = { wave_m: 0.8, wind_kmh: 12, gust_kmh: 20, rain_prob: 10, rain_mm: 0, thunder: false, hours: 3 };
const m = (over: Partial<IWindowMetrics>): IWindowMetrics => ({ ...calm, ...over });
const HOUR = 60 * 60 * 1000;

describe("assessRisk — thresholds (FEATURE_SPEC B2 defaults)", () => {
    it("calm sea is SAFE with a readable reason", () => {
        const r = assessRisk(calm, 0);
        expect(r.level).toBe("SAFE");
        expect(r.reasons[0]!.en).toBe("Within safe limits: waves 0.8 m, wind 12 km/h");
        expect(r.reasons[0]!.bn).toContain("নিরাপদ");
    });

    it.each([
        [1.49, "SAFE"],
        [1.5, "CAUTION"],
        [2.5, "CAUTION"],
        [2.51, "UNSAFE"],
    ] as const)("wave %s m → %s", (wave, level) => {
        expect(assessRisk(m({ wave_m: wave }), 0).level).toBe(level);
    });

    it.each([
        [29, "SAFE"],
        [30, "CAUTION"],
        [45, "CAUTION"],
        [46, "UNSAFE"],
    ] as const)("wind %s km/h → %s", (wind, level) => {
        expect(assessRisk(m({ wind_kmh: wind }), 0).level).toBe(level);
    });

    it("thunderstorm, rain probability > 60 %, heavy rain and gusts are CAUTION", () => {
        expect(assessRisk(m({ thunder: true }), 0)).toMatchObject({ level: "CAUTION", reasons: [{ en: "Thunderstorm in the forecast" }] });
        expect(assessRisk(m({ rain_prob: 60 }), 0).level).toBe("SAFE");
        expect(assessRisk(m({ rain_prob: 61 }), 0).reasons[0]!.en).toBe("61% chance of rain (caution above 60%)");
        expect(assessRisk(m({ rain_mm: 8 }), 0).level).toBe("CAUTION");
        expect(assessRisk(m({ gust_kmh: 55 }), 0).level).toBe("CAUTION");
    });

    it("lists every reason, most severe first, with Bangla digits", () => {
        const r = assessRisk(m({ wave_m: 2.8, wind_kmh: 35, thunder: true }), 0);
        expect(r.level).toBe("UNSAFE");
        expect(r.reasons.map((x) => x.level)).toEqual(["UNSAFE", "CAUTION", "CAUTION"]);
        expect(r.reasons[0]!.en).toBe("Waves up to 2.8 m (unsafe above 2.5 m)");
        expect(r.reasons[0]!.bn).toContain("২.৮");
    });

    it("uses the admin's thresholds", () => {
        const strict = { ...DEFAULT_THRESHOLDS, wave_caution_m: 0.5, wave_unsafe_m: 0.7 };
        expect(assessRisk(calm, 0, strict).level).toBe("UNSAFE");
    });

    it("missing wave data is mentioned but does not raise the level", () => {
        const r = assessRisk(m({ wave_m: null }), 0);
        expect(r.level).toBe("SAFE");
        expect(r.reasons.map((x) => x.en)).toContain("No wave forecast for this location");
    });
});

describe("assessRisk — manual port signal overrides the rules", () => {
    it("signal >= 3 makes a calm forecast UNSAFE", () => {
        const r = assessRisk(calm, 3);
        expect(r).toMatchObject({ level: "UNSAFE", signal_override: true });
        expect(r.reasons[0]!.en).toBe("Port signal 3 is in force (unsafe from signal 3)");
    });

    it("signal 1–2 does not change the level", () => {
        expect(assessRisk(calm, 2)).toMatchObject({ level: "SAFE", signal_override: false });
    });

    it("applies without any forecast (network down)", () => {
        expect(assessRisk(null, 5).level).toBe("UNSAFE");
        const none = assessRisk(null, 0);
        expect(none.level).toBe("SAFE");
        expect(none.reasons[0]!.en).toBe("No forecast is available for this time yet");
    });

    it("respects an admin-changed signal threshold", () => {
        expect(assessRisk(calm, 3, { ...DEFAULT_THRESHOLDS, signal_unsafe_level: 4 }).level).toBe("SAFE");
    });
});

describe("summarizeWindow", () => {
    const t0 = Date.UTC(2026, 11, 25, 0);
    const pt = (h: number, over: Partial<IHourPoint> = {}): IHourPoint => ({
        t: t0 + h * HOUR,
        wave_m: 0.5,
        wind_kmh: 10,
        gust_kmh: 15,
        rain_prob: 5,
        rain_mm: 0,
        code: 1,
        ...over,
    });
    const points = [pt(0, { wave_m: 3 }), pt(1), pt(2, { wind_kmh: 33 }), pt(3, { code: 95 }), pt(4, { wave_m: null }), pt(5, { wave_m: 2.9 })];

    it("takes the worst values from 1 h before the start until the end", () => {
        const w = summarizeWindow(points, new Date(t0 + 2 * HOUR), new Date(t0 + 4 * HOUR + 30 * 60 * 1000))!;
        expect(w).toEqual({ wave_m: 0.5, wind_kmh: 33, gust_kmh: 15, rain_prob: 5, rain_mm: 0, thunder: true, hours: 4 });
    });

    it("returns null when the slot is outside the forecast", () => {
        expect(summarizeWindow(points, new Date(t0 + 30 * HOUR), new Date(t0 + 32 * HOUR))).toBeNull();
    });
});

describe("alert status after a re-assessment", () => {
    it("re-opens an ignored alert only when the risk gets worse", () => {
        expect(nextAlertStatus(null, "CAUTION")).toBe("OPEN");
        expect(nextAlertStatus({ status: "IGNORED", decided_level: "CAUTION" }, "CAUTION")).toBe("IGNORED");
        expect(nextAlertStatus({ status: "IGNORED", decided_level: "CAUTION" }, "UNSAFE")).toBe("OPEN");
        expect(nextAlertStatus({ status: "CANCELLED", decided_level: "UNSAFE" }, "SAFE")).toBe("CANCELLED");
        expect(worstLevel(["SAFE", "UNSAFE", "CAUTION"])).toBe("UNSAFE");
    });
});
