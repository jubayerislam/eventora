"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { getSafetyAlerts } from "@/components/services/weather.service";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import { cn } from "@/lib/utils";
import { LEVEL_STYLE, SafetyBadge } from "./weatherUi";

/**
 * Owner dashboard card: open sea-safety warnings (B2), worst first. Renders nothing when all is calm
 * or when the warnings cannot be loaded.
 */
export default function OwnerSafetyBanner({ href = "/owner-dashboard/safety", className }: { href?: string; className?: string }) {
  const { data } = useQuery({
    queryKey: ["safety-alerts", "banner"],
    queryFn: () => getSafetyAlerts("status=OPEN&limit=3"),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    retry: false,
  });
  const list = data?.data;
  if (!list || list.data.length === 0) return null;
  const worst = list.summary.open_unsafe > 0 ? "UNSAFE" : "CAUTION";
  const style = LEVEL_STYLE[worst];
  const Icon = style.icon;
  const count = list.summary.open_unsafe + list.summary.open_caution;

  return (
    <section role="alert" aria-label="Sea-safety warnings" className={cn("rounded-2xl border p-4 shadow-sm md:p-5", style.card, className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <Icon size={22} className={cn("mt-0.5 shrink-0", style.text)} aria-hidden="true" />
          <div>
            <h2 className={cn("text-base font-semibold", style.text)}>
              {count} upcoming slot{count === 1 ? "" : "s"} with a sea-safety warning
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">Review the forecast and decide: cancel with a full refund, or continue.</p>
          </div>
        </div>
        <Link
          href={href}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-medium text-slate-800 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Review <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <ul className="mt-3 space-y-2">
        {list.data.map((alert) => (
          <li key={alert.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white/80 px-3 py-2 text-sm">
            <SafetyBadge level={alert.level} stale={alert.stale} compact />
            <span className="font-medium text-slate-900">{alert.event.title}</span>
            <span className="text-slate-500">{formatDhakaDate(alert.slot.start_at, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
            <span className="text-slate-600">{alert.reasons[0]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
