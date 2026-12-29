"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CloudOff, ShieldAlert, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { getEventSafety, getSafetyAlerts } from "@/components/services/weather.service";
import type { SafetyLevel } from "@/types/weather.types";

/* -------------------------------------------------------------------------- */
/*  Shared bits for the B2 sea-safety screens                                  */
/* -------------------------------------------------------------------------- */

export const LEVEL_STYLE: Record<SafetyLevel, { label: string; pill: string; dot: string; card: string; text: string; icon: LucideIcon }> = {
  SAFE: {
    label: "Safe",
    pill: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
    dot: "bg-emerald-500",
    card: "border-emerald-200 bg-emerald-50/60",
    text: "text-emerald-800",
    icon: ShieldCheck,
  },
  CAUTION: {
    label: "Caution",
    pill: "bg-amber-50 text-amber-800 ring-amber-600/20",
    dot: "bg-amber-500",
    card: "border-amber-200 bg-amber-50/70",
    text: "text-amber-900",
    icon: TriangleAlert,
  },
  UNSAFE: {
    label: "Unsafe",
    pill: "bg-rose-50 text-rose-800 ring-rose-600/20",
    dot: "bg-rose-500",
    card: "border-rose-200 bg-rose-50/70",
    text: "text-rose-900",
    icon: ShieldAlert,
  },
};

/** Risk pill: icon + word, readable without colour. `stale` adds a "last known" marker. */
export const SafetyBadge = ({
  level,
  stale,
  className,
  compact,
}: {
  level: SafetyLevel;
  stale?: boolean;
  className?: string;
  compact?: boolean;
}) => {
  const style = LEVEL_STYLE[level];
  const Icon = style.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset",
        style.pill,
        className,
      )}
      title={stale ? "The forecast could not be refreshed; showing the last known conditions" : undefined}
    >
      <Icon size={12} aria-hidden="true" />
      {compact ? style.label : `Sea: ${style.label.toLowerCase()}`}
      {stale && (
        <>
          <CloudOff size={11} className="opacity-70" aria-hidden="true" />
          <span className="sr-only">(last known forecast)</span>
        </>
      )}
    </span>
  );
};

/** Public: sea-safety per slot of an event (event page, slot picker). Hidden on errors. */
export const useEventSafety = (eventId: string | undefined) => {
  const { data } = useQuery({
    queryKey: ["event-safety", eventId],
    queryFn: () => getEventSafety(eventId as string),
    enabled: Boolean(eventId),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const safety = data?.data;
  const bySlot = React.useMemo(() => new Map((safety?.slots ?? []).map((s) => [s.slot_id, s])), [safety]);
  return { safety, bySlot };
};

/** Owner / admin: assessments of one event's slots (slot manager). */
export const useManagedSlotSafety = (eventId: string, enabled = true) => {
  const { data } = useQuery({
    queryKey: ["safety-alerts", "event", eventId],
    queryFn: () => getSafetyAlerts(new URLSearchParams({ event_id: eventId, include_safe: "true", limit: "100" }).toString()),
    enabled: Boolean(eventId) && enabled,
    staleTime: 60_000,
    retry: false,
  });
  return React.useMemo(() => new Map((data?.data?.data ?? []).map((a) => [a.slot_id, a])), [data]);
};

const relFmt = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
/** "5 minutes ago" / "in 3 hours" */
export const relativeTime = (value: string | Date, now = Date.now()) => {
  const diffMin = Math.round((new Date(value).getTime() - now) / 60000);
  if (Math.abs(diffMin) < 60) return relFmt.format(diffMin, "minute");
  const diffH = Math.round(diffMin / 60);
  if (Math.abs(diffH) < 48) return relFmt.format(diffH, "hour");
  return relFmt.format(Math.round(diffH / 24), "day");
};
