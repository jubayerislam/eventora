"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafetyBadge, useManagedSlotSafety } from "@/components/module/weather/weatherUi";
import { toast } from "sonner";
import { CalendarClock, CalendarPlus, Pencil, Plus, Repeat, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  SlotWhen,
  StatusPill,
  StatusTabs,
  TableSkeletonRows,
  headRowClass,
  rowClass,
  thClass,
  thFirstClass,
  thLastClass,
  theadClass,
} from "@/components/DashboardCommonFile/listUI";
import {
  cancelSlot,
  createRecurringSlots,
  createSlots,
  getEventSlots,
  updateSlot,
} from "@/components/services/slot.service";
import type { IEventSlot } from "@/types/slot.types";
import { cn } from "@/lib/utils";
import {
  addDaysToKey,
  dhakaDateKey,
  dhakaTimeKey,
  formatDuration,
  formatSlotDate,
  formatSlotTime,
  todayDhakaKey,
  weekdayOfKey,
  WEEKDAYS,
} from "@/lib/slotTime";

const MAX_PER_REQUEST = 200;
const PAGE_SIZE = 20;

type Filter = "UPCOMING" | "PAST" | "CANCELLED" | "ALL";
const FILTER_TABS = [
  { value: "UPCOMING", label: "Upcoming" },
  { value: "PAST", label: "Past" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "ALL", label: "All" },
] as const;

const DURATION_PRESETS = [30, 60, 90, 120, 180, 240, 480];

const inputClass = "h-10 rounded-xl border-slate-200";
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

const slotState = (slot: IEventSlot, now: number) => {
  if (slot.status === "CANCELLED") return { status: "CANCELLED", label: "Cancelled" };
  if (new Date(slot.end_at).getTime() <= now) return { status: "INACTIVE", label: "Ended" };
  if (new Date(slot.start_at).getTime() <= now) return { status: "ACTIVE", label: "In progress" };
  if (slot.remaining_seats <= 0) return { status: "PENDING", label: "Full" };
  return { status: "APPROVED", label: "Open" };
};

/** How many slots a recurring schedule produces (same rules as the server, without duplicate checks). */
const countRecurring = (start: string, end: string, days: number[], times: string[]) => {
  if (!start || !end || end < start || days.length === 0 || times.length === 0) return 0;
  const uniqueTimes = new Set(times.filter(Boolean)).size;
  let count = 0;
  for (let key = start, guard = 0; key <= end && guard < 800; key = addDaysToKey(key, 1), guard++) {
    if (days.includes(weekdayOfKey(key))) count += uniqueTimes;
  }
  return count;
};

/* -------------------------------------------------------------------------- */

export default function SlotManager({
  eventId,
  defaultCapacity,
  canManage = true,
  autoOpenRecurring = false,
}: {
  eventId: string;
  defaultCapacity: number;
  canManage?: boolean;
  autoOpenRecurring?: boolean;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = React.useState<Filter>("UPCOMING");
  const [visible, setVisible] = React.useState(PAGE_SIZE);
  const [addOpen, setAddOpen] = React.useState(false);
  const [recurringOpen, setRecurringOpen] = React.useState(autoOpenRecurring);
  const [editing, setEditing] = React.useState<IEventSlot | null>(null);
  const [now] = React.useState(() => Date.now());

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["event-slots", eventId, "manage"],
    queryFn: () => getEventSlots(eventId),
  });

  const slots = React.useMemo(() => data?.data ?? [], [data]);
  // B2: sea-safety assessment per upcoming slot (owner / admin view)
  const safetyBySlot = useManagedSlotSafety(eventId);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["event-slots", eventId] }),
      queryClient.invalidateQueries({ queryKey: ["owner-event", eventId] }),
      queryClient.invalidateQueries({ queryKey: ["event", eventId] }),
      queryClient.invalidateQueries({ queryKey: ["bookings"] }),
    ]);

  const filtered = React.useMemo(() => {
    const list = slots.filter((slot) => {
      const ended = new Date(slot.end_at).getTime() <= now;
      if (filter === "UPCOMING") return slot.status === "OPEN" && !ended;
      if (filter === "PAST") return slot.status === "OPEN" && ended;
      if (filter === "CANCELLED") return slot.status === "CANCELLED";
      return true;
    });
    // upcoming: soonest first; others: latest first
    return filter === "UPCOMING" ? list : [...list].reverse();
  }, [slots, filter, now]);

  const upcoming = slots.filter((s) => s.status === "OPEN" && new Date(s.start_at).getTime() > now);
  const stats = {
    upcoming: upcoming.length,
    seatsLeft: upcoming.reduce((sum, s) => sum + s.remaining_seats, 0),
    booked: upcoming.reduce((sum, s) => sum + s.booked_seats, 0),
    next: upcoming[0],
  };

  const cancelMutation = useMutation({ mutationFn: (slotId: string) => cancelSlot(slotId) });

  const handleCancel = async (slot: IEventSlot) => {
    try {
      const res = await cancelMutation.mutateAsync(slot.id);
      toast.success(res.message);
      if (res.data.refund_failed > 0) {
        toast.warning(`${res.data.refund_failed} refund(s) failed and need manual action.`);
      }
      await refresh();
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    }
  };

  return (
    <section aria-labelledby="slot-manager-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="slot-manager-heading" className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <CalendarClock size={20} className="text-primary" aria-hidden="true" /> Dates &amp; time slots
          </h2>
          <p className="text-sm text-slate-500">
            Customers book a specific date and time. Each slot has its own seats. Times are Cox&apos;s Bazar time (GMT+6).
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-10 gap-2 rounded-xl" onClick={() => setAddOpen(true)}>
              <Plus size={16} aria-hidden="true" /> Add slot
            </Button>
            <Button className="h-10 gap-2 rounded-xl" onClick={() => setRecurringOpen(true)}>
              <Repeat size={16} aria-hidden="true" /> Add recurring slots
            </Button>
          </div>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Upcoming slots", value: stats.upcoming.toLocaleString("en-US") },
          { label: "Seats left", value: stats.seatsLeft.toLocaleString("en-US") },
          { label: "Seats booked", value: stats.booked.toLocaleString("en-US") },
          {
            label: "Next slot",
            value: stats.next ? `${formatSlotDate(stats.next.start_at)}, ${formatSlotTime(stats.next.start_at)}` : "—",
          },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{item.label}</dt>
            <dd className="mt-1 truncate text-base font-semibold tabular-nums text-slate-900">{item.value}</dd>
          </div>
        ))}
      </dl>

      <ListCard>
        <StatusTabs
          tabs={FILTER_TABS}
          value={filter}
          onChange={(value) => {
            setFilter(value as Filter);
            setVisible(PAGE_SIZE);
          }}
          label="Filter slots"
        />
        <ListBody isLoading={isLoading} isRefreshing={!isLoading && isFetching}>
          {isError ? (
            <ErrorState message="We couldn't load the slots." onRetry={() => refetch()} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left">
                  <caption className="sr-only">Time slots</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Date &amp; time</th>
                      <th scope="col" className={thClass}>Duration</th>
                      <th scope="col" className={thClass}>Booked / capacity</th>
                      <th scope="col" className={thClass}>Status</th>
                      <th scope="col" className={thLastClass}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && <TableSkeletonRows columns={5} />}
                    {!isLoading &&
                      filtered.slice(0, visible).map((slot) => {
                        const state = slotState(slot, now);
                        const pct = slot.capacity ? Math.round((slot.booked_seats / slot.capacity) * 100) : 0;
                        const editable = canManage && slot.status === "OPEN" && new Date(slot.start_at).getTime() > now;
                        const active = slot.active_bookings ?? 0;
                        return (
                          <tr key={slot.id} className={rowClass}>
                            <td className="py-3.5 pl-6 pr-3">
                              <SlotWhen start={slot.start_at} end={slot.end_at} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-3.5 text-sm text-slate-600">
                              {formatDuration(slot.start_at, slot.end_at)}
                            </td>
                            <td className="px-3 py-3.5">
                              <div className="w-40 space-y-1.5">
                                <p className="text-sm tabular-nums text-slate-700">
                                  <span className="font-semibold text-slate-900">{slot.booked_seats}</span> / {slot.capacity}
                                  {active > 0 && (
                                    <span className="ml-1.5 text-xs text-slate-500">
                                      · {active} booking{active === 1 ? "" : "s"}
                                    </span>
                                  )}
                                </p>
                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                                  <div
                                    className={cn("h-full rounded-full", pct >= 100 ? "bg-amber-500" : "bg-primary")}
                                    style={{ width: `${Math.min(100, pct)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3.5">
                              <div className="flex flex-col items-start gap-1">
                                <StatusPill status={state.status} label={state.label} />
                                {(() => {
                                  const safety = safetyBySlot.get(slot.id);
                                  if (!safety || slot.status !== "OPEN" || new Date(slot.start_at).getTime() <= now) return null;
                                  return (
                                    <span title={safety.reasons.join(" · ")}>
                                      <SafetyBadge level={safety.level} stale={safety.stale} />
                                    </span>
                                  );
                                })()}
                              </div>
                            </td>
                            <td className="py-3.5 pl-3 pr-6 text-right">
                              {editable && (
                                <div className="flex justify-end gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 gap-1 rounded-lg text-slate-600"
                                    onClick={() => setEditing(slot)}
                                    aria-label={`Edit slot ${formatSlotDate(slot.start_at)} ${formatSlotTime(slot.start_at)}`}
                                  >
                                    <Pencil size={14} aria-hidden="true" /> Edit
                                  </Button>
                                  <ConfirmDialog
                                    title={active > 0 ? "Cancel this slot and its bookings?" : "Delete this slot?"}
                                    description={
                                      active > 0 ? (
                                        <>
                                          {formatSlotDate(slot.start_at)} at {formatSlotTime(slot.start_at)} has{" "}
                                          <strong>
                                            {active} active booking{active === 1 ? "" : "s"} ({slot.booked_seats} seats)
                                          </strong>
                                          . They will be cancelled, their seats released and paid bookings refunded automatically.
                                        </>
                                      ) : (
                                        <>
                                          {formatSlotDate(slot.start_at)} at {formatSlotTime(slot.start_at)} has no bookings and
                                          will be removed.
                                        </>
                                      )
                                    }
                                    confirmLabel={active > 0 ? "Cancel slot & bookings" : "Delete slot"}
                                    cancelLabel="Keep slot"
                                    destructive
                                    pending={cancelMutation.isPending}
                                    onConfirm={() => handleCancel(slot)}
                                    trigger={
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-8 gap-1 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                      >
                                        <Trash2 size={14} aria-hidden="true" /> {active > 0 ? "Cancel" : "Delete"}
                                      </Button>
                                    }
                                  />
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {!isLoading && filtered.length === 0 && (
                <EmptyState
                  icon={CalendarPlus}
                  title={filter === "UPCOMING" ? "No upcoming slots" : "Nothing here"}
                  description={
                    filter === "UPCOMING"
                      ? "Add dates so customers can book this event. Use recurring slots for daily or weekly tours."
                      : undefined
                  }
                  action={
                    canManage &&
                    filter === "UPCOMING" && (
                      <Button size="sm" className="gap-2 rounded-xl" onClick={() => setRecurringOpen(true)}>
                        <Repeat size={14} aria-hidden="true" /> Add recurring slots
                      </Button>
                    )
                  }
                />
              )}

              {filtered.length > visible && (
                <div className="border-t border-slate-100 p-3 text-center">
                  <Button variant="ghost" size="sm" className="rounded-xl" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                    Show more ({filtered.length - visible} more)
                  </Button>
                </div>
              )}
            </>
          )}
        </ListBody>
      </ListCard>

      {canManage && (
        <>
          <AddSlotDialog
            open={addOpen}
            onOpenChange={setAddOpen}
            eventId={eventId}
            defaultCapacity={defaultCapacity}
            onDone={refresh}
          />
          <RecurringSlotsDialog
            open={recurringOpen}
            onOpenChange={setRecurringOpen}
            eventId={eventId}
            defaultCapacity={defaultCapacity}
            onDone={refresh}
          />
          {editing && (
            <EditSlotDialog slot={editing} onClose={() => setEditing(null)} onDone={refresh} />
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------- Add one slot ------------------------------ */

function AddSlotDialog({
  open,
  onOpenChange,
  eventId,
  defaultCapacity,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  defaultCapacity: number;
  onDone: () => Promise<unknown>;
}) {
  const [date, setDate] = React.useState(() => addDaysToKey(todayDhakaKey(), 1));
  const [start, setStart] = React.useState("06:00");
  const [end, setEnd] = React.useState("08:00");
  const [capacity, setCapacity] = React.useState(String(defaultCapacity || 10));
  const [error, setError] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createSlots(eventId, { date, start_time: start, end_time: end, capacity: Number(capacity) }),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!date || !start || !end) return setError("Date, start and end time are required.");
    if (!Number.isInteger(Number(capacity)) || Number(capacity) < 1) return setError("Capacity must be at least 1.");
    try {
      const res = await mutation.mutateAsync();
      toast.success(res.data.created ? "Slot added" : "A slot already exists at that time");
      await onDone();
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>Add a slot</DialogTitle>
            <DialogDescription>One date and time. Times are Cox&apos;s Bazar time (GMT+6).</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="slot-date">Date</Label>
              <Input id="slot-date" type="date" min={todayDhakaKey()} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="slot-start">Starts</Label>
                <Input id="slot-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} className={inputClass} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="slot-end">Ends</Label>
                <Input id="slot-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} required />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="slot-capacity">Seats</Label>
              <Input id="slot-capacity" type="number" min={1} inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} className={inputClass} />
            </div>
            {error && (
              <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Adding…" : "Add slot"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ----------------------------- Recurring slots ----------------------------- */

function RecurringSlotsDialog({
  open,
  onOpenChange,
  eventId,
  defaultCapacity,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  defaultCapacity: number;
  onDone: () => Promise<unknown>;
}) {
  const today = todayDhakaKey();
  const [startDate, setStartDate] = React.useState(() => addDaysToKey(today, 1));
  const [endDate, setEndDate] = React.useState(() => addDaysToKey(today, 30));
  const [days, setDays] = React.useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [times, setTimes] = React.useState<string[]>(["06:00"]);
  const [newTime, setNewTime] = React.useState("16:30");
  const [duration, setDuration] = React.useState("120");
  const [capacity, setCapacity] = React.useState(String(defaultCapacity || 10));
  const [error, setError] = React.useState<string | null>(null);

  const total = countRecurring(startDate, endDate, days, times);

  const mutation = useMutation({
    mutationFn: () =>
      createRecurringSlots(eventId, {
        start_date: startDate,
        end_date: endDate,
        days_of_week: days,
        times,
        duration_minutes: Number(duration),
        capacity: Number(capacity),
      }),
  });

  const toggleDay = (value: number) =>
    setDays((current) => (current.includes(value) ? current.filter((d) => d !== value) : [...current, value].sort()));

  const addTime = () => {
    if (!newTime || times.includes(newTime)) return;
    setTimes((current) => [...current, newTime].sort());
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (endDate < startDate) return setError("End date must be on or after the start date.");
    if (days.length === 0) return setError("Choose at least one weekday.");
    if (times.length === 0) return setError("Add at least one start time.");
    if (!Number.isInteger(Number(duration)) || Number(duration) < 5) return setError("Duration must be at least 5 minutes.");
    if (!Number.isInteger(Number(capacity)) || Number(capacity) < 1) return setError("Capacity must be at least 1.");
    if (total > MAX_PER_REQUEST) return setError(`That is ${total} slots — the limit is ${MAX_PER_REQUEST} per request.`);
    try {
      const res = await mutation.mutateAsync();
      const { created, skipped_duplicates: dup = 0, skipped_past: past = 0 } = res.data;
      toast.success(
        `${created} slot${created === 1 ? "" : "s"} created` +
          (dup ? ` · ${dup} already existed` : "") +
          (past ? ` · ${past} in the past skipped` : ""),
      );
      await onDone();
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl border-slate-200 sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>Add recurring slots</DialogTitle>
            <DialogDescription>
              E.g. every day at 6:00 AM for a month. Existing slots at the same time are skipped. Cox&apos;s Bazar time (GMT+6).
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rec-start">From</Label>
              <Input id="rec-start" type="date" min={today} value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-end">To</Label>
              <Input id="rec-end" type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-900">Weekdays</legend>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const checked = days.includes(day.value);
                return (
                  <label
                    key={day.value}
                    className={cn(
                      "cursor-pointer select-none rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-primary",
                      checked ? "border-primary bg-primary text-white" : "border-slate-200 bg-white text-slate-700 hover:border-primary/50",
                    )}
                  >
                    <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggleDay(day.value)} aria-label={day.label} />
                    {day.short}
                  </label>
                );
              })}
            </div>
            <div className="flex gap-3 text-xs">
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>
                Every day
              </button>
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setDays([5, 6])}>
                Weekend (Fri–Sat)
              </button>
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setDays([0, 1, 2, 3, 4])}>
                Sun–Thu
              </button>
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-900">Start times</legend>
            <div className="flex flex-wrap gap-2">
              {times.map((time) => (
                <span key={time} className="inline-flex items-center gap-1 rounded-xl bg-slate-100 py-1 pl-3 pr-1 text-sm font-medium text-slate-800">
                  {formatSlotTime(`2000-01-01T${time}:00+06:00`)}
                  <button
                    type="button"
                    onClick={() => setTimes((current) => current.filter((t) => t !== time))}
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-rose-600"
                    aria-label={`Remove ${time}`}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
              {times.length === 0 && <span className="text-sm text-slate-500">No times yet</span>}
            </div>
            <div className="flex gap-2">
              <Input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className={cn(inputClass, "w-36")} aria-label="Time to add" />
              <Button type="button" variant="outline" className="h-10 gap-1 rounded-xl" onClick={addTime}>
                <Plus size={14} aria-hidden="true" /> Add time
              </Button>
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rec-duration">Duration</Label>
              <select
                id="rec-duration"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {DURATION_PRESETS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {formatDuration(0, minutes * 60000)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-capacity">Seats per slot</Label>
              <Input id="rec-capacity" type="number" min={1} inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} className={inputClass} />
            </div>
          </div>

          <p
            className={cn(
              "rounded-xl px-3 py-2 text-sm",
              total > MAX_PER_REQUEST ? "bg-rose-50 text-rose-700" : "bg-slate-50 text-slate-600",
            )}
            aria-live="polite"
          >
            This creates up to <strong className="tabular-nums">{total}</strong> slot{total === 1 ? "" : "s"}
            {total > MAX_PER_REQUEST ? ` (limit ${MAX_PER_REQUEST} per request — shorten the date range)` : ""}.
          </p>

          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending || total === 0 || total > MAX_PER_REQUEST}>
              {mutation.isPending ? "Creating…" : `Create ${total} slot${total === 1 ? "" : "s"}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------- Edit slot -------------------------------- */

function EditSlotDialog({
  slot,
  onClose,
  onDone,
}: {
  slot: IEventSlot;
  onClose: () => void;
  onDone: () => Promise<unknown>;
}) {
  const hasBookings = (slot.active_bookings ?? 0) > 0;
  const [date, setDate] = React.useState(() => dhakaDateKey(slot.start_at));
  const [start, setStart] = React.useState(() => dhakaTimeKey(slot.start_at));
  const [end, setEnd] = React.useState(() => dhakaTimeKey(slot.end_at));
  const [capacity, setCapacity] = React.useState(String(slot.capacity));
  const [error, setError] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: Parameters<typeof updateSlot>[1]) => updateSlot(slot.id, input),
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cap = Number(capacity);
    if (!Number.isInteger(cap) || cap < 1) return setError("Capacity must be at least 1.");
    if (cap < slot.booked_seats) return setError(`Capacity can't be lower than the ${slot.booked_seats} seats already booked.`);

    const input: Parameters<typeof updateSlot>[1] = {};
    if (cap !== slot.capacity) input.capacity = cap;
    const startChanged = date !== dhakaDateKey(slot.start_at) || start !== dhakaTimeKey(slot.start_at);
    const endChanged = end !== dhakaTimeKey(slot.end_at);
    if (startChanged) Object.assign(input, { date, start_time: start, end_time: end });
    else if (endChanged) input.end_time = end;
    if (Object.keys(input).length === 0) return onClose();

    try {
      await mutation.mutateAsync(input);
      toast.success("Slot updated");
      await onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !mutation.isPending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>Edit slot</DialogTitle>
            <DialogDescription>
              {slot.booked_seats} of {slot.capacity} seats booked.
              {hasBookings ? " The start time can't move while customers are booked — cancel and re-create instead." : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-date">Date</Label>
              <Input id="edit-date" type="date" min={todayDhakaKey()} value={date} onChange={(e) => setDate(e.target.value)} disabled={hasBookings} className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-start">Starts</Label>
                <Input id="edit-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} disabled={hasBookings} className={inputClass} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-end">Ends</Label>
                <Input id="edit-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-capacity">Seats</Label>
              <Input id="edit-capacity" type="number" min={Math.max(1, slot.booked_seats)} inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} className={inputClass} />
              <p className="text-xs text-slate-500">Minimum {Math.max(1, slot.booked_seats)} (already booked).</p>
            </div>
            {error && (
              <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
