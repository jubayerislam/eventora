/**
 * B4 — dynamic pricing suggestion rules (pure, no database).
 *
 * Inputs (FEATURE_SPEC B4): season (Nov–Mar peak), weekday demand, how full the upcoming slots are, days
 * until the next slot and the booking pace compared with the previous period. Each rule adds or removes a
 * few percent; the total is clamped to the owner's limits (base price ± max_change_percent) and rounded to
 * a "nice" price. Changes under 3 % are reported as "keep the price".
 *
 * Revenue estimate: a simple price-elasticity model on the projected occupancy (full slots react less to
 * a higher price), capped at 100 % occupancy. It is an estimate, shown as such.
 */
import { TSeason } from "./forecastMath.js";

export interface IPricingInput {
    current_price: number;
    /** Reference price for the owner's limits (defaults to the current price) */
    base_price?: number | null;
    /** Owner limit, percent (e.g. 20 → ±20 % of the base price) */
    max_change_percent: number;
    /** Expected final occupancy (0-1) of the upcoming slots in the look-ahead window; null = no upcoming slots */
    upcoming_occupancy: number | null;
    /** Seats booked so far ÷ capacity of the same slots (for the explanation) */
    upcoming_booked_share?: number | null | undefined;
    upcoming_slots: number;
    days_to_next_slot: number | null;
    /** Season of the upcoming slots */
    season: TSeason;
    /** Final occupancy (0-1) of past slots in the same season; null = no history */
    historical_occupancy: number | null;
    /** Bookings in the last 14 days ÷ the 14 days before (null when the previous period had none) */
    pace_ratio: number | null;
    /** Weekday whose past slots fill best (for the explanation), if clearly above average */
    strong_day?: { name: string; name_bn: string; occupancy: number } | null;
    /** Bookings in the history (confidence) */
    history_bookings: number;
}

export type TPriceAction = "RAISE" | "LOWER" | "HOLD";

export interface IPriceAdjustment {
    factor: string;
    percent: number;
    reason: string;
    reason_bn: string;
}

export interface IPriceSuggestionResult {
    action: TPriceAction;
    current_price: number;
    suggested_price: number;
    change_percent: number;
    band_low: number;
    band_high: number;
    min_allowed: number;
    max_allowed: number;
    expected_revenue_change_percent: number;
    confidence: "low" | "medium" | "high";
    adjustments: IPriceAdjustment[];
    reasons: string[];
    reasons_bn: string[];
}

export const HOLD_THRESHOLD_PERCENT = 3;
const BAND_PERCENT = 4;

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];
export const bn = (value: number | string): string => String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]!);
export const pct = (fraction: number) => Math.round(fraction * 100);
export const taka = (amount: number) => `৳${Math.round(amount).toLocaleString("en-US")}`;
export const takaBn = (amount: number) => `৳${bn(Math.round(amount).toLocaleString("en-US"))}`;

/** Rounds to a price people expect: 50 for ≥ ৳1,000, 10 for ≥ ৳100, else whole taka. */
export const nicePrice = (value: number): number => {
    const step = value >= 1000 ? 50 : value >= 100 ? 10 : 1;
    return Math.max(step === 1 ? 0 : step, Math.round(value / step) * step);
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export const confidenceOf = (historyBookings: number, upcomingSlots: number): IPriceSuggestionResult["confidence"] => {
    if (historyBookings >= 60 && upcomingSlots >= 3) return "high";
    if (historyBookings >= 15 && upcomingSlots >= 1) return "medium";
    return "low";
};

/** Rule-based adjustments, in percent. Exported for tests. */
export const priceAdjustments = (input: IPricingInput): IPriceAdjustment[] => {
    const out: IPriceAdjustment[] = [];
    const occ = input.upcoming_occupancy;
    if (occ !== null && input.upcoming_slots > 0) {
        const sofar = input.upcoming_booked_share;
        const sofarEn = sofar === null || sofar === undefined ? "" : ` (${pct(sofar)}% booked so far)`;
        const sofarBn = sofar === null || sofar === undefined ? "" : ` (এখন পর্যন্ত ${bn(pct(sofar))}% বুক)`;
        const days = input.days_to_next_slot === null ? null : Math.max(0, Math.round(input.days_to_next_slot));
        if (occ >= 0.9) {
            out.push({ factor: "occupancy", percent: 12, reason: `Upcoming slots are on track to be ${pct(occ)}% full${sofarEn}.`, reason_bn: `আগামী স্লটগুলো প্রায় ${bn(pct(occ))}% ভরে যাওয়ার পথে${sofarBn}।` });
        } else if (occ >= 0.75) {
            out.push({ factor: "occupancy", percent: 8, reason: `Upcoming slots are on track to be ${pct(occ)}% full${sofarEn} — demand is high.`, reason_bn: `আগামী স্লটগুলো প্রায় ${bn(pct(occ))}% ভরবে${sofarBn} — চাহিদা বেশি।` });
        } else if (occ <= 0.25 && days !== null && days <= 7) {
            out.push({
                factor: "occupancy",
                percent: -10,
                reason: `Upcoming slots are on track to be only ${pct(occ)}% full${sofarEn}; the next one is in ${days} day(s).`,
                reason_bn: `আগামী স্লটগুলো মাত্র ${bn(pct(occ))}% ভরার পথে${sofarBn}; পরের স্লট ${bn(days)} দিন পরে।`,
            });
        } else if (occ <= 0.4) {
            out.push({ factor: "occupancy", percent: -5, reason: `Upcoming slots are on track to be only ${pct(occ)}% full${sofarEn}.`, reason_bn: `আগামী স্লটগুলো মাত্র ${bn(pct(occ))}% ভরার পথে${sofarBn}।` });
        }
    }

    const hist = input.historical_occupancy;
    if (input.season === "peak" && (hist === null || hist >= 0.7)) {
        out.push({
            factor: "season",
            percent: 5,
            reason: hist === null ? "Peak season (November–March)." : `Peak season: slots filled ${pct(hist)}% in the same season before.`,
            reason_bn: hist === null ? "পিক মৌসুম (নভেম্বর–মার্চ)।" : `পিক মৌসুম: আগে একই মৌসুমে স্লটের ${bn(pct(hist))}% ভরেছিল।`,
        });
    } else if (input.season === "off" && (hist === null || hist < 0.4)) {
        out.push({
            factor: "season",
            percent: -5,
            reason: hist === null ? "Monsoon off-season (June–September)." : `Off-season: slots filled only ${pct(hist)}% in the same season before.`,
            reason_bn: hist === null ? "বর্ষার অফ-সিজন (জুন–সেপ্টেম্বর)।" : `অফ-সিজন: আগে একই মৌসুমে স্লটের মাত্র ${bn(pct(hist))}% ভরেছিল।`,
        });
    }

    const pace = input.pace_ratio;
    if (pace !== null) {
        if (pace >= 1.25) {
            out.push({ factor: "pace", percent: 4, reason: `Bookings in the last 14 days are up ${pct(pace - 1)}% on the 14 days before.`, reason_bn: `গত ১৪ দিনে বুকিং আগের ১৪ দিনের চেয়ে ${bn(pct(pace - 1))}% বেশি।` });
        } else if (pace <= 0.75) {
            out.push({ factor: "pace", percent: -4, reason: `Bookings in the last 14 days are down ${pct(1 - pace)}% on the 14 days before.`, reason_bn: `গত ১৪ দিনে বুকিং আগের ১৪ দিনের চেয়ে ${bn(pct(1 - pace))}% কম।` });
        }
    }

    if (input.strong_day && input.strong_day.occupancy >= 0.85) {
        out.push({
            factor: "weekday",
            percent: 2,
            reason: `${input.strong_day.name} slots fill ${pct(input.strong_day.occupancy)}% on average.`,
            reason_bn: `${input.strong_day.name_bn}ের স্লট গড়ে ${bn(pct(input.strong_day.occupancy))}% ভরে যায়।`,
        });
    }
    return out;
};

/** Revenue change for the upcoming slots when the price moves by `changeFraction` (estimate). */
export const estimateRevenueChange = (changeFraction: number, projectedOccupancy: number): number => {
    const occ = projectedOccupancy > 0 ? Math.min(1, projectedOccupancy) : 0.3;
    const elasticity = occ >= 0.85 ? 0.5 : occ <= 0.4 ? 1.3 : 0.9;
    const newOcc = Math.min(1, Math.max(0, occ * (1 - elasticity * changeFraction)));
    return round1(((1 + changeFraction) * newOcc) / occ * 100 - 100);
};

export const suggestPrice = (input: IPricingInput): IPriceSuggestionResult => {
    const current = input.current_price;
    const base = input.base_price && input.base_price > 0 ? input.base_price : current;
    const maxPct = Math.min(50, Math.max(1, input.max_change_percent));
    const minAllowed = nicePrice(base * (1 - maxPct / 100));
    const maxAllowed = nicePrice(base * (1 + maxPct / 100));
    const adjustments = priceAdjustments(input);
    const total = adjustments.reduce((s, a) => s + a.percent, 0);

    let target = current * (1 + total / 100);
    target = Math.min(maxAllowed, Math.max(minAllowed, target));
    let suggested = nicePrice(target);
    suggested = Math.min(maxAllowed, Math.max(minAllowed, suggested));

    let change = current > 0 ? ((suggested - current) / current) * 100 : 0;
    let action: TPriceAction = change > 0 ? "RAISE" : "LOWER";
    if (Math.abs(change) < HOLD_THRESHOLD_PERCENT || current <= 0) {
        suggested = current;
        change = 0;
        action = "HOLD";
    }

    const bandLow = Math.max(minAllowed, nicePrice(suggested * (1 - BAND_PERCENT / 100)));
    const bandHigh = Math.min(maxAllowed, nicePrice(suggested * (1 + BAND_PERCENT / 100)));
    const projected = input.upcoming_occupancy ?? input.historical_occupancy ?? 0;
    let revenue = action === "HOLD" ? 0 : estimateRevenueChange(change / 100, projected);
    // never suggest a change the model expects to lose money on
    let noGain = false;
    if (action !== "HOLD" && revenue < 0) {
        noGain = true;
        suggested = current;
        change = 0;
        action = "HOLD";
        revenue = 0;
    }

    const reasons = adjustments.map((a) => a.reason);
    const reasonsBn = adjustments.map((a) => a.reason_bn);
    if (noGain) {
        reasons.push("A price change would not increase the expected revenue — keep the current price.");
        reasonsBn.push("দাম বদলালে আনুমানিক আয় বাড়বে না — বর্তমান দাম রাখুন।");
    } else if (action === "HOLD") {
        reasons.push(adjustments.length ? "The signals balance out — keep the current price." : "Demand looks normal — keep the current price.");
        reasonsBn.push(adjustments.length ? "সংকেতগুলো একে অপরকে কাটাকাটি করছে — বর্তমান দাম রাখুন।" : "চাহিদা স্বাভাবিক — বর্তমান দাম রাখুন।");
    } else {
        const clamped = Math.abs(total) > Math.abs(change) + 0.5;
        reasons.push(
            `${action === "RAISE" ? "Raise" : "Lower"} ${taka(current)} → ${taka(suggested)} (${change > 0 ? "+" : ""}${round1(change)}%): estimated revenue ${revenue >= 0 ? "+" : ""}${revenue}% on the upcoming slots${clamped ? ` (limited by your ±${maxPct}% range)` : ""}.`,
        );
        reasonsBn.push(
            `${takaBn(current)} → ${takaBn(suggested)} করলে আগামী স্লটে আনুমানিক আয় ${revenue >= 0 ? "+" : "−"}${bn(Math.abs(revenue))}%${clamped ? ` (আপনার ±${bn(maxPct)}% সীমার মধ্যে)` : ""}।`,
        );
    }

    return {
        action,
        current_price: current,
        suggested_price: suggested,
        change_percent: round1(change),
        band_low: Math.min(bandLow, suggested),
        band_high: Math.max(bandHigh, suggested),
        min_allowed: minAllowed,
        max_allowed: maxAllowed,
        expected_revenue_change_percent: revenue,
        confidence: confidenceOf(input.history_bookings, input.upcoming_slots),
        adjustments,
        reasons,
        reasons_bn: reasonsBn,
    };
};
