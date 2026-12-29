"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { getEventSlots } from "@/components/services/slot.service";
import { LEVEL_STYLE, SafetyBadge, useEventSafety } from "@/components/module/weather/weatherUi";
import type { IEventSlot } from "@/types/slot.types";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";
import {
  addMonths,
  dhakaDateKey,
  formatDuration,
  formatMonthKey,
  formatSlotDateLong,
  formatSlotTime,
  monthGrid,
  todayDhakaKey,
  WEEKDAYS,
} from "@/lib/slotTime";

interface SlotPickerProps {
  eventId: string;
  selectedSlotId: string | null;
  onSelect: (slot: IEventSlot | null) => void;
}

/**
 * Public date & time picker: a month calendar (dates with open slots are highlighted),
 * then the times of the chosen day with live seat counts. Times are Cox's Bazar time.
 */
export default function SlotPicker({ eventId, selectedSlotId, onSelect }: SlotPickerProps) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["event-slots", eventId, "public"],
    queryFn: () => getEventSlots(eventId),
    staleTime: 30_000,
  });

  const slots = React.useMemo(() => data?.data ?? [], [data]);
  // B2: sea-safety badges (hidden when unavailable)
  const { bySlot: safetyBySlot } = useEventSafety(eventId);
  const selectedSafety = selectedSlotId ? safetyBySlot.get(selectedSlotId) : undefined;

  const byDate = React.useMemo(() => {
    const map = new Map<string, IEventSlot[]>();
    for (const slot of slots) {
      const key = dhakaDateKey(slot.start_at);
      const list = map.get(key) ?? [];
      list.push(slot);
      map.set(key, list);
    }
    return map;
  }, [slots]);

  const firstAvailable = React.useMemo(
    () => slots.find((s) => s.remaining_seats > 0) ?? null,
    [slots],
  );

  const t = useT();
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);
  const [month, setMonth] = React.useState<string | null>(null);

  // Default to the first date that still has seats
  const activeDate = selectedDate ?? (firstAvailable ? dhakaDateKey(firstAvailable.start_at) : null);
  const activeMonth = month ?? (activeDate ?? todayDhakaKey()).slice(0, 7);

  const today = todayDhakaKey();
  const firstMonth = today.slice(0, 7);
  const lastMonth = slots.length ? dhakaDateKey(slots[slots.length - 1].start_at).slice(0, 7) : firstMonth;

  const daySlots = activeDate ? byDate.get(activeDate) ?? [] : [];

  const chooseDate = (key: string) => {
    setSelectedDate(key);
    const list = byDate.get(key) ?? [];
    const firstOpen = list.find((s) => s.remaining_seats > 0);
    onSelect(list.length === 1 && firstOpen ? firstOpen : null);
  };

  if (isLoading) {
    return (
      <div className="space-y-3" role="status" aria-label={t("slot.loading")}>
        <div className="h-6 w-40 animate-pulse rounded bg-slate-100" />
        <div className="h-56 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
        {t("slot.loadFailed")}{" "}
        <button type="button" onClick={() => refetch()} className="font-semibold underline underline-offset-2">
          {t("common.tryAgain")}
        </button>
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
        <CalendarDays className="mx-auto mb-2 text-slate-400" size={22} aria-hidden="true" />
        <p className="text-sm font-bold text-slate-700">{t("slot.none")}</p>
        <p className="mt-1 text-xs text-slate-500">{t("slot.noneText")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Calendar */}
      <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonth(addMonths(activeMonth, -1))}
            disabled={activeMonth <= firstMonth}
            aria-label={t("slot.prevMonth")}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <p className="text-sm font-black text-slate-900" aria-live="polite">
            {formatMonthKey(activeMonth)}
          </p>
          <button
            type="button"
            onClick={() => setMonth(addMonths(activeMonth, 1))}
            disabled={activeMonth >= lastMonth}
            aria-label={t("slot.nextMonth")}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center" role="grid" aria-label={`Dates in ${formatMonthKey(activeMonth)}`}>
          {WEEKDAYS.map((d) => (
            <span key={d.value} className="pb-1 text-[11px] font-bold uppercase text-slate-400" aria-hidden="true">
              {d.short.slice(0, 2)}
            </span>
          ))}
          {monthGrid(activeMonth).map((key, i) => {
            if (!key) return <span key={`pad-${i}`} aria-hidden="true" />;
            const list = byDate.get(key);
            const hasSeats = Boolean(list?.some((s) => s.remaining_seats > 0));
            const full = Boolean(list && !hasSeats);
            const selected = key === activeDate;
            const day = Number(key.slice(8));
            return (
              <button
                key={key}
                type="button"
                disabled={!hasSeats}
                onClick={() => chooseDate(key)}
                aria-pressed={selected}
                aria-label={`${formatSlotDateLong(`${key}T06:00:00Z`)}${hasSeats ? `, ${list!.length} time(s) available` : full ? ", sold out" : ", no dates"}`}
                className={cn(
                  "relative flex aspect-square items-center justify-center rounded-xl text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  selected && "bg-primary text-white shadow-md shadow-primary/30",
                  !selected && hasSeats && "bg-white text-slate-900 ring-1 ring-primary/30 hover:bg-primary/10",
                  !selected && full && "text-slate-400 line-through",
                  !selected && !list && "text-slate-300",
                  key === today && !selected && "underline decoration-2 underline-offset-4",
                )}
              >
                {day}
                {hasSeats && !selected && (
                  <span className="absolute bottom-1 h-1 w-1 rounded-full bg-primary" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" /> {t("slot.available")}
          </span>
          <span className="inline-flex items-center gap-1 line-through">{t("ev.soldOut")}</span>
          <span>{t("slot.tz")}</span>
        </p>
      </div>

      {/* Times of the chosen day */}
      {activeDate && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-900">
            {formatSlotDateLong(`${activeDate}T06:00:00Z`)}
          </legend>
          {daySlots.length === 0 && <p className="text-sm text-slate-500">{t("slot.noTimes")}</p>}
          <div className="grid grid-cols-1 gap-2">
            {daySlots.map((slot) => {
              const soldOut = slot.remaining_seats <= 0;
              const selected = slot.id === selectedSlotId;
              const few = !soldOut && slot.remaining_seats <= Math.max(2, Math.ceil(slot.capacity * 0.2));
              return (
                <button
                  key={slot.id}
                  type="button"
                  disabled={soldOut}
                  onClick={() => onSelect(selected ? null : slot)}
                  aria-pressed={selected}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-4 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    selected
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : soldOut
                        ? "cursor-not-allowed border-slate-100 bg-slate-50 opacity-60"
                        : "border-slate-200 bg-white hover:border-primary/50",
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Clock size={16} className={selected ? "text-primary" : "text-slate-400"} aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-black text-slate-900">{formatSlotTime(slot.start_at)}</span>
                      <span className="block text-xs text-slate-500">{formatDuration(slot.start_at, slot.end_at)}</span>
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    {(() => {
                      const safety = safetyBySlot.get(slot.id);
                      return safety && safety.level !== "SAFE" ? <SafetyBadge level={safety.level} stale={safety.stale} /> : null;
                    })()}
                    <span
                      className={cn(
                        "rounded-lg px-2 py-1 text-xs font-bold",
                        soldOut ? "bg-rose-50 text-rose-700" : few ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700",
                      )}
                    >
                      {soldOut ? t("ev.soldOut") : slot.remaining_seats === 1 ? t("slot.seatLeft") : t("slot.seatsLeft", { n: slot.remaining_seats })}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {selectedSafety && selectedSafety.level !== "SAFE" && (
            <div
              role="status"
              className={cn("mt-2 rounded-xl border p-3 text-xs leading-relaxed", LEVEL_STYLE[selectedSafety.level].card, LEVEL_STYLE[selectedSafety.level].text)}
            >
              <p className="font-bold">{selectedSafety.notice.en}</p>
              <p className="mt-0.5" lang="bn">{selectedSafety.notice.bn}</p>
              {selectedSafety.reasons[0] && <p className="mt-1 opacity-80">{selectedSafety.reasons[0]}</p>}
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
}
