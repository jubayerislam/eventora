/**
 * B5 — demand forecast maths (pure, no database).
 *
 * Weekly booking counts (Asia/Dhaka weeks, Monday first) → deseasonalised 4-week moving average
 * + damped trend → × monthly seasonal index of the target week. The range is an 80 % interval from the
 * one-step-ahead errors of the same method on the history (wider further ahead).
 *
 * Seasonality: learnt from the data (weekly mean per calendar month / overall mean), shrunk towards a
 * Cox's Bazar prior (FEATURE_SPEC B4: November–March peak, June–September monsoon low) when there is
 * little history. With less than a few weeks of data the result is flagged as weak.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const OFFSET_MS = 6 * 60 * 60 * 1000; // Asia/Dhaka, UTC+06:00, no DST

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const WEEKDAY_LABELS_BN = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"] as const;
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export type TSeason = "peak" | "shoulder" | "off";

/** Cox's Bazar tourist seasons: Nov–Mar peak, Jun–Sep monsoon (off), the rest shoulder. Month 0 = January. */
export const seasonOfMonth = (month: number): TSeason => {
    if (month >= 10 || month <= 2) return "peak";
    if (month >= 5 && month <= 8) return "off";
    return "shoulder";
};

export const PRIOR_SEASON_INDEX: Record<TSeason, number> = { peak: 1.25, shoulder: 1, off: 0.75 };

/** Local (Dhaka) calendar month 0-11 of an instant. */
export const dhakaMonth = (instant: Date): number => new Date(instant.getTime() + OFFSET_MS).getUTCMonth();

/** Local (Dhaka) weekday 0 = Sunday … 6 = Saturday. */
export const dhakaDow = (instant: Date): number => new Date(instant.getTime() + OFFSET_MS).getUTCDay();

/** Local (Dhaka) hour 0-23. */
export const dhakaHour = (instant: Date): number => new Date(instant.getTime() + OFFSET_MS).getUTCHours();

/** Monday 00:00 Asia/Dhaka of the week containing `instant`, as a UTC Date. */
export const dhakaWeekStart = (instant: Date): Date => {
    const local = instant.getTime() + OFFSET_MS;
    const localMidnight = Math.floor(local / DAY_MS) * DAY_MS;
    const mondayOffset = (new Date(localMidnight).getUTCDay() + 6) % 7;
    return new Date(localMidnight - mondayOffset * DAY_MS - OFFSET_MS);
};

/** "YYYY-MM-DD" (Dhaka) of a week start. */
export const weekKey = (weekStart: Date): string => new Date(weekStart.getTime() + OFFSET_MS).toISOString().slice(0, 10);

export interface IWeekPoint {
    week_start: string;
    start: Date;
    bookings: number;
    seats: number;
}

/**
 * Zero-filled weekly counts of the `weeks` complete weeks before the current week (oldest first).
 * The current (partial) week is returned separately as `current`.
 */
export const buildWeeklySeries = (rows: Array<{ at: Date; seats: number }>, weeks: number, now: Date = new Date()) => {
    const currentStart = dhakaWeekStart(now);
    const firstStart = new Date(currentStart.getTime() - weeks * WEEK_MS);
    const series: IWeekPoint[] = [];
    for (let i = 0; i < weeks; i++) {
        const start = new Date(firstStart.getTime() + i * WEEK_MS);
        series.push({ week_start: weekKey(start), start, bookings: 0, seats: 0 });
    }
    const current: IWeekPoint = { week_start: weekKey(currentStart), start: currentStart, bookings: 0, seats: 0 };
    for (const row of rows) {
        const t = row.at.getTime();
        if (t < firstStart.getTime() || t > now.getTime()) continue;
        const target = t >= currentStart.getTime() ? current : series[Math.floor((t - firstStart.getTime()) / WEEK_MS)];
        if (!target) continue;
        target.bookings += 1;
        target.seats += row.seats;
    }
    return { series, current };
};

/** Weeks from the first week with any booking to the end (leading empty weeks = no history yet). */
export const trimLeadingEmpty = (series: IWeekPoint[]): IWeekPoint[] => {
    const first = series.findIndex((p) => p.bookings > 0);
    return first === -1 ? [] : series.slice(first);
};

/** Month of the middle (Thursday) of a week. */
const weekMonth = (start: Date) => dhakaMonth(new Date(start.getTime() + 3 * DAY_MS));

/**
 * Monthly seasonal index (12 values, mean ≈ 1): data index shrunk towards the prior by n / (n + 4) per
 * month (n = weeks of that month in the history), and the whole data part weighted by history length / 52.
 */
export const seasonalIndices = (series: IWeekPoint[]): number[] => {
    const prior = Array.from({ length: 12 }, (_, m) => PRIOR_SEASON_INDEX[seasonOfMonth(m)]);
    if (series.length === 0) return prior;
    const overall = series.reduce((s, p) => s + p.bookings, 0) / series.length;
    if (overall <= 0) return prior;
    const sums = new Array<number>(12).fill(0);
    const counts = new Array<number>(12).fill(0);
    for (const p of series) {
        const m = weekMonth(p.start);
        sums[m]! += p.bookings;
        counts[m]! += 1;
    }
    const historyWeight = Math.min(1, series.length / 52);
    return prior.map((pri, m) => {
        const n = counts[m]!;
        if (n === 0) return pri;
        const dataIndex = sums[m]! / n / overall;
        const shrink = (n / (n + 4)) * historyWeight;
        const value = shrink * dataIndex + (1 - shrink) * pri;
        return Math.min(3, Math.max(0.3, Math.round(value * 1000) / 1000));
    });
};

export interface IForecastPoint {
    week_start: string;
    expected: number;
    low: number;
    high: number;
    seasonal_index: number;
    season: TSeason;
}

export type TDataQuality = "insufficient" | "weak" | "fair" | "good";

export interface IForecastResult {
    points: IForecastPoint[];
    /** Deseasonalised weekly level (bookings per week) */
    level: number;
    /** Change of the level per week (damped when projected) */
    trend: number;
    /** RMSE of the one-step-ahead backtest (bookings per week), null when not enough history */
    error_sd: number | null;
    weeks_of_history: number;
    data_quality: TDataQuality;
    seasonal_index: number[];
    method: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

export const dataQualityOf = (weeks: number, totalBookings: number): TDataQuality => {
    if (weeks < 3 || totalBookings < 5) return "insufficient";
    if (weeks < 12 || totalBookings < 30) return "weak";
    if (weeks < 40) return "fair";
    return "good";
};

/** z for a two-sided 80 % interval */
const Z80 = 1.2816;
const DAMPING = 0.5;

/**
 * Forecast of the next `horizon` weeks, the first being the current week (`currentSoFar` bookings already
 * made this week are a floor for it). `history` = complete weeks, oldest first.
 */
export const forecastWeekly = (
    history: IWeekPoint[],
    now: Date = new Date(),
    options: { horizon?: number; window?: number; currentSoFar?: number } = {},
): IForecastResult => {
    const horizon = options.horizon ?? 4;
    const window = options.window ?? 4;
    const series = trimLeadingEmpty(history);
    const seasonal = seasonalIndices(series);
    const total = series.reduce((s, p) => s + p.bookings, 0);
    const quality = dataQualityOf(series.length, total);
    const S = (start: Date) => seasonal[weekMonth(start)]!;

    const deseason = series.map((p) => p.bookings / S(p.start));
    const recent = deseason.slice(-window);
    const level = mean(recent);
    let trend = 0;
    if (deseason.length >= 2 * window) {
        const previous = deseason.slice(-2 * window, -window);
        trend = (mean(recent) - mean(previous)) / window;
    }

    // one-step-ahead backtest of the same moving average
    const errors: number[] = [];
    for (let t = window; t < series.length; t++) {
        const pred = mean(deseason.slice(t - window, t)) * S(series[t]!.start);
        errors.push(series[t]!.bookings - pred);
    }
    const errorSd = errors.length >= 4 ? Math.sqrt(mean(errors.map((e) => e * e))) : null;

    const currentStart = dhakaWeekStart(now);
    const points: IForecastPoint[] = [];
    let dampedSum = 0;
    for (let h = 1; h <= horizon; h++) {
        dampedSum += DAMPING ** h;
        const start = new Date(currentStart.getTime() + (h - 1) * WEEK_MS);
        const index = S(start);
        let expected = Math.max(0, (level + trend * dampedSum) * index);
        // without a usable error estimate: ±50 % (at least ±1 booking)
        const sd = errorSd ?? Math.max(1, expected * 0.5) / Z80;
        const half = Z80 * sd * Math.sqrt(1 + 0.25 * (h - 1));
        let low = Math.max(0, expected - half);
        if (h === 1 && options.currentSoFar !== undefined) {
            expected = Math.max(expected, options.currentSoFar);
            low = Math.max(low, options.currentSoFar);
        }
        points.push({
            week_start: weekKey(start),
            expected: round1(expected),
            low: Math.floor(low),
            high: Math.max(Math.ceil(expected + half), Math.ceil(expected)),
            seasonal_index: index,
            season: seasonOfMonth(weekMonth(start)),
        });
    }

    return {
        points,
        level: round1(level),
        trend: Math.round(trend * 100) / 100,
        error_sd: errorSd === null ? null : round1(errorSd),
        weeks_of_history: series.length,
        data_quality: quality,
        seasonal_index: seasonal,
        method: `${window}-week moving average × monthly seasonality (damped trend), 80% range from backtest errors`,
    };
};

/* ------------------------------ Slot occupancy ------------------------------ */

export interface ISlotStat {
    start_at: Date;
    capacity: number;
    booked: number;
}

export interface IDowStat {
    dow: number;
    label: string;
    slots: number;
    capacity: number;
    booked: number;
    occupancy: number | null;
}

export const occupancyOf = (slots: ISlotStat[]): number | null => {
    const capacity = slots.reduce((s, x) => s + x.capacity, 0);
    if (capacity <= 0) return null;
    return Math.round((slots.reduce((s, x) => s + Math.min(x.booked, x.capacity), 0) / capacity) * 1000) / 1000;
};

/** Occupancy per local weekday, Monday first. */
export const weekdayProfile = (slots: ISlotStat[]): IDowStat[] => {
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order.map((dow) => {
        const mine = slots.filter((s) => dhakaDow(s.start_at) === dow);
        return {
            dow,
            label: WEEKDAY_LABELS[dow]!,
            slots: mine.length,
            capacity: mine.reduce((s, x) => s + x.capacity, 0),
            booked: mine.reduce((s, x) => s + Math.min(x.booked, x.capacity), 0),
            occupancy: occupancyOf(mine),
        };
    });
};

export type TDayPart = "morning" | "afternoon" | "evening";
export const dayPartOf = (instant: Date): TDayPart => {
    const h = dhakaHour(instant);
    return h < 12 ? "morning" : h < 16 ? "afternoon" : "evening";
};
export const DAY_PART_BN: Record<TDayPart, string> = { morning: "সকালের", afternoon: "দুপুরের", evening: "বিকেল/সন্ধ্যার" };

export interface ISlotPattern {
    dow: number;
    day_part: TDayPart;
    slots: number;
    occupancy: number;
}

/** Weekday + part of day with the highest occupancy (at least `minSlots` slots). */
export const busiestPattern = (slots: ISlotStat[], minSlots = 2): ISlotPattern | null => {
    const groups = new Map<string, ISlotStat[]>();
    for (const s of slots) {
        const key = `${dhakaDow(s.start_at)}|${dayPartOf(s.start_at)}`;
        groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    let best: ISlotPattern | null = null;
    for (const [key, list] of groups) {
        if (list.length < minSlots) continue;
        const occupancy = occupancyOf(list);
        if (occupancy === null) continue;
        const [dow, part] = key.split("|") as [string, TDayPart];
        if (!best || occupancy > best.occupancy || (occupancy === best.occupancy && list.length > best.slots)) {
            best = { dow: Number(dow), day_part: part, slots: list.length, occupancy };
        }
    }
    return best;
};

/* ------------------------------- Booking pickup ------------------------------ */

/**
 * Share of a slot's seats that are usually already booked `days` before it starts, learnt from past
 * bookings (seat-weighted lead times). With little history a default curve is used (all bookings within
 * 14 days, more of them close to the date).
 */
export const buildPickupCurve = (rows: Array<{ createdAt: Date; slotStart: Date; seats: number }>, now: Date = new Date()) => {
    const past = rows.filter((r) => r.slotStart.getTime() <= now.getTime());
    const total = past.reduce((s, r) => s + r.seats, 0);
    if (total < 20) {
        return (days: number) => (days <= 0 ? 1 : days >= 14 ? 0.1 : 1 - (days / 14) * 0.9);
    }
    const leads = past.map((r) => ({ lead: (r.slotStart.getTime() - r.createdAt.getTime()) / DAY_MS, seats: r.seats })).sort((a, b) => a.lead - b.lead);
    return (days: number) => {
        if (days <= 0) return 1;
        const ahead = leads.reduce((s, x) => (x.lead >= days ? s + x.seats : s), 0);
        return ahead / total;
    };
};

/** Expected final occupancy of upcoming slots: seats booked so far ÷ share usually booked by now (capped at capacity). */
export const projectedOccupancy = (slots: ISlotStat[], curve: (days: number) => number, now: Date = new Date()): number | null => {
    const capacity = slots.reduce((s, x) => s + x.capacity, 0);
    if (capacity <= 0) return null;
    const expected = slots.reduce((s, x) => {
        const days = (x.start_at.getTime() - now.getTime()) / DAY_MS;
        return s + Math.min(x.capacity, x.booked / Math.max(curve(days), 0.1));
    }, 0);
    return Math.round((expected / capacity) * 1000) / 1000;
};
