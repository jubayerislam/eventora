"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { IForecast, IWeekdayStat } from "@/types/insights.types";

/* -------------------------------------------------------------------------- */
/*  Plain SVG / CSS charts (no chart library in the project)                    */
/* -------------------------------------------------------------------------- */

const shortDate = (key: string) => {
  const d = new Date(`${key}T00:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

interface IBar {
  key: string;
  label: string;
  kind: "actual" | "current" | "forecast";
  value: number;
  low?: number;
  high?: number;
}

/**
 * B5: weekly bookings — the last weeks as solid bars, the next 4 weeks as light bars with an 80 % range
 * whisker. One series, one axis; hover (or focus) a bar for the exact numbers.
 */
export function ForecastChart({ data, historyWeeks = 12 }: { data: IForecast; historyWeeks?: number }) {
  const [active, setActive] = React.useState<number | null>(null);
  const bars: IBar[] = [
    ...data.history.slice(-historyWeeks).map((h) => ({ key: h.week_start, label: shortDate(h.week_start), kind: "actual" as const, value: h.bookings })),
    ...data.forecast.map((f, i) => ({
      key: f.week_start,
      label: shortDate(f.week_start),
      kind: i === 0 ? ("current" as const) : ("forecast" as const),
      value: f.expected,
      low: f.low,
      high: f.high,
    })),
  ];
  const max = Math.max(1, ...bars.map((b) => b.high ?? b.value));
  const W = 640;
  const H = 220;
  const pad = { l: 32, r: 8, t: 12, b: 28 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const step = plotW / bars.length;
  const barW = Math.max(6, Math.min(28, step - 6));
  const y = (v: number) => pad.t + plotH - (v / max) * plotH;
  const ticks = [0, Math.round(max / 2), Math.round(max)];
  const shown = active !== null ? bars[active] : null;
  const current = data.current_week.bookings_so_far;

  return (
    <div>
      <p className="mb-2 min-h-5 text-sm text-slate-600" aria-live="polite">
        {shown ? (
          shown.kind === "actual" ? (
            <>
              Week of <strong>{shown.label}</strong>: {shown.value} booking{shown.value === 1 ? "" : "s"}
            </>
          ) : (
            <>
              Week of <strong>{shown.label}</strong>: about <strong>{Math.round(shown.value)}</strong> expected (range {shown.low}–{shown.high})
              {shown.kind === "current" ? ` · ${current} booked so far` : ""}
            </>
          )
        ) : (
          <span className="text-slate-400">Hover a bar for details</span>
        )}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Weekly bookings: recent weeks and the forecast for the next 4 weeks">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="stroke-slate-200" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
              {t}
            </text>
          </g>
        ))}
        {/* divider between history and forecast */}
        <line
          x1={pad.l + step * (bars.length - data.forecast.length)}
          x2={pad.l + step * (bars.length - data.forecast.length)}
          y1={pad.t}
          y2={pad.t + plotH}
          className="stroke-slate-300"
          strokeDasharray="3 3"
        />
        <text x={pad.l + step * (bars.length - data.forecast.length) + 4} y={pad.t + 10} className="fill-slate-500 text-[10px]">
          Forecast
        </text>
        {bars.map((b, i) => {
          const cx = pad.l + step * i + step / 2;
          const top = y(b.value);
          const h = Math.max(b.value > 0 ? 2 : 0, pad.t + plotH - top);
          const isActive = active === i;
          return (
            <g
              key={b.key}
              tabIndex={0}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="outline-none"
            >
              {/* generous hit target */}
              <rect x={pad.l + step * i} y={pad.t} width={step} height={plotH} fill="transparent" />
              <rect
                x={cx - barW / 2}
                y={top}
                width={barW}
                height={h}
                rx={4}
                className={cn(
                  b.kind === "actual" ? "fill-cyan-600" : "fill-cyan-200 stroke-cyan-600",
                  isActive && (b.kind === "actual" ? "fill-cyan-700" : "fill-cyan-300"),
                )}
                strokeWidth={b.kind === "actual" ? 0 : 1}
                strokeDasharray={b.kind === "actual" ? undefined : "3 2"}
              />
              {b.kind === "current" && current > 0 && (
                <rect x={cx - barW / 2} y={y(current)} width={barW} height={pad.t + plotH - y(current)} rx={4} className="fill-cyan-600" />
              )}
              {b.low !== undefined && b.high !== undefined && (
                <g className="stroke-slate-500" strokeWidth={1.5}>
                  <line x1={cx} x2={cx} y1={y(b.high)} y2={y(b.low)} />
                  <line x1={cx - 5} x2={cx + 5} y1={y(b.high)} y2={y(b.high)} />
                  <line x1={cx - 5} x2={cx + 5} y1={y(b.low)} y2={y(b.low)} />
                </g>
              )}
              {(i % 2 === 0 || b.kind !== "actual") && (
                <text x={cx} y={H - 10} textAnchor="middle" className="fill-slate-400 text-[10px]">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-cyan-600" aria-hidden="true" /> Bookings
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-cyan-600 bg-cyan-200" aria-hidden="true" /> Expected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-px bg-slate-500" aria-hidden="true" /> 80% range
        </span>
      </div>
      <table className="sr-only">
        <caption>Weekly bookings and forecast</caption>
        <thead>
          <tr>
            <th>Week</th>
            <th>Bookings / expected</th>
            <th>Range</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((b) => (
            <tr key={b.key}>
              <td>{b.label}</td>
              <td>{b.kind === "actual" ? b.value : `about ${Math.round(b.value)}`}</td>
              <td>{b.low !== undefined ? `${b.low}–${b.high}` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Slot occupancy per weekday (horizontal CSS bars, one series). */
export function WeekdayBars({ data }: { data: IWeekdayStat[] }) {
  const withSlots = data.filter((d) => d.slots > 0);
  if (withSlots.length === 0) return <p className="text-sm text-slate-500">No past slots in the last 12 weeks.</p>;
  const best = Math.max(...withSlots.map((d) => d.occupancy ?? 0));
  return (
    <ul className="space-y-2">
      {data.map((d) => {
        const pct = d.occupancy === null ? null : Math.round(d.occupancy * 100);
        return (
          <li key={d.dow} className="grid grid-cols-[2.5rem_1fr_3rem] items-center gap-3 text-sm" title={`${d.label}: ${d.slots} slot(s), ${d.booked}/${d.capacity} seats`}>
            <span className="text-slate-500">{d.label}</span>
            <span className="h-3 overflow-hidden rounded-full bg-slate-100">
              {pct !== null && (
                <span
                  className={cn("block h-full rounded-full", (d.occupancy ?? 0) === best ? "bg-cyan-700" : "bg-cyan-500")}
                  style={{ width: `${Math.max(2, pct)}%` }}
                />
              )}
            </span>
            <span className="text-right tabular-nums text-slate-700">{pct === null ? "—" : `${pct}%`}</span>
          </li>
        );
      })}
    </ul>
  );
}
