"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import type { IRevenuePoint } from "@/types/dashboard.types";

export const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const compactTaka = (n: number) => `৳${new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;

/** Money per month: one series; hover or focus a column for the exact amount. */
export function RevenueColumns({ data, label }: { data: IRevenuePoint[]; label: string }) {
  const t = useT();
  const [active, setActive] = React.useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.revenue));
  const last = data.length - 1;
  const shown = data[active ?? last];

  return (
    <div>
      {shown && (
        <p className="mb-3 text-sm text-slate-600">
          {shown.label}: <strong className="tabular-nums text-slate-900">{taka(shown.revenue)}</strong>
          {(active ?? last) === last && <span className="text-slate-500"> · {t("adash.soFar")}</span>}
        </p>
      )}
      <ul className="flex h-56 items-stretch border-b border-slate-200" aria-label={label}>
        {data.map((d, i) => (
          <li
            key={d.month}
            tabIndex={0}
            aria-label={`${d.label}: ${taka(d.revenue)}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="flex min-w-0 flex-1 flex-col items-center justify-end rounded-t outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {(d.revenue === max || i === last || i === active) && (
              <span className="mb-1 text-xs tabular-nums text-slate-600">{compactTaka(d.revenue)}</span>
            )}
            <span
              className={cn("w-3/5 max-w-10 rounded-t transition-colors", active === i ? "bg-cyan-800" : "bg-cyan-600")}
              style={{ height: `${(d.revenue / max) * 85}%`, minHeight: d.revenue > 0 ? 2 : 0 }}
            />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex" aria-hidden="true">
        {data.map((d) => (
          <span key={d.month} className="min-w-0 flex-1 text-center text-xs text-slate-500">
            {d.label.split(" ")[0]}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Labelled horizontal bars, one series; the value is always printed. */
export function CountBars({ rows }: { rows: { key: string; label: React.ReactNode; value: number; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-slate-700">{r.label}</span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">
              {r.value.toLocaleString("en-US")}
              {r.note && <span className="ml-1.5 text-xs font-normal text-slate-500">{r.note}</span>}
            </span>
          </div>
          <div className="h-2 rounded-r bg-slate-100" aria-hidden="true">
            <div className="h-full rounded-r bg-cyan-600" style={{ width: `${(r.value / max) * 100}%`, minWidth: r.value > 0 ? 3 : 0 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
