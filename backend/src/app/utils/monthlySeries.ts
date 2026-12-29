export interface IMonthlyPoint {
    /** Sortable bucket key, e.g. "2026-07" (UTC) */
    month: string;
    /** Display label, e.g. "Jul 2026" */
    label: string;
    revenue: number;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const keyOf = (date: Date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

/** First instant (UTC) of the month `monthsBack` months before `now`'s month. */
export const startOfMonthsAgo = (now: Date, monthsBack: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, 1));

/**
 * Buckets amounts by calendar year-month (so Jan 2025 and Jan 2026 never merge), returns exactly
 * `months` consecutive points ending with the current month, oldest first, zero-filled.
 */
export const buildMonthlySeries = (
    rows: Array<{ createdAt: Date; amount: number }>,
    months: number,
    now: Date = new Date(),
): IMonthlyPoint[] => {
    const totals = new Map<string, number>();
    for (const row of rows) {
        const key = keyOf(row.createdAt);
        totals.set(key, (totals.get(key) ?? 0) + row.amount);
    }

    const series: IMonthlyPoint[] = [];
    for (let i = months - 1; i >= 0; i--) {
        const start = startOfMonthsAgo(now, i);
        const key = keyOf(start);
        series.push({
            month: key,
            label: `${MONTH_NAMES[start.getUTCMonth()]} ${start.getUTCFullYear()}`,
            revenue: Math.round((totals.get(key) ?? 0) * 100) / 100,
        });
    }
    return series;
};
