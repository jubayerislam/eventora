"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronRight, Keyboard, Loader2, ScanLine, UserCheck, UserX, Undo2, Users, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  ListPageHeader,
  SlotWhen,
  StatusPill,
  TableSkeletonRows,
  headRowClass,
  rowClass,
  thClass,
  thFirstClass,
  thLastClass,
  theadClass,
} from "@/components/DashboardCommonFile/listUI";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import { StatTile } from "@/components/module/payment/paymentUi";
import { ApiRequestError } from "@/lib/api/unwrap";
import { getCheckInSlots, getGuestList, markAttendance, scanTicket } from "@/components/services/ticket.service";
import { cn } from "@/lib/utils";
import type { AttendanceAction, ICheckInResult, ICheckInSlot, IGuestRow } from "@/types/ticket.types";
import { QrScanner } from "./QrScanner";

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const dhakaToday = () => new Date(Date.now() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
const timeOnly = (value: string) => formatDhakaDate(value, { hour: "numeric", minute: "2-digit", hour12: true });

type ScanOutcome =
  | { kind: "success"; result: ICheckInResult }
  | { kind: "duplicate"; message: string }
  | { kind: "error"; message: string };

const PHASE_LABEL: Record<ICheckInSlot["phase"], { status: string; label: string }> = {
  LIVE: { status: "CONFIRMED", label: "Now" },
  UPCOMING: { status: "PENDING", label: "Upcoming" },
  ENDED: { status: "INACTIVE", label: "Ended" },
};

/**
 * Owner / admin: scan QR e-tickets (camera or typed code) and manage today's guest lists (A3).
 * C5 staff: `todayOnly` (no date picker) and `basePath = null` (no links to booking details).
 */
export default function CheckInDashboard({ basePath, todayOnly = false }: { basePath: string | null; todayOnly?: boolean }) {
  const queryClient = useQueryClient();
  const [date, setDate] = React.useState(dhakaToday);
  const [selectedSlot, setSelectedSlot] = React.useState<string | null>(null);
  const [code, setCode] = React.useState("");
  const [outcome, setOutcome] = React.useState<ScanOutcome | null>(null);

  const slotsQuery = useQuery({ queryKey: ["check-in", "slots", date], queryFn: () => getCheckInSlots(date), refetchInterval: 30_000 });
  const day = slotsQuery.data?.data;
  const slots = React.useMemo(() => day?.slots ?? [], [day]);

  // default selection: the live slot, else the next upcoming one, else the first
  const activeSlotId =
    (selectedSlot && slots.some((s) => s.id === selectedSlot) ? selectedSlot : null) ??
    slots.find((s) => s.phase === "LIVE")?.id ??
    slots.find((s) => s.phase === "UPCOMING")?.id ??
    slots[0]?.id ??
    null;

  const guestsQuery = useQuery({
    queryKey: ["check-in", "guests", activeSlotId],
    queryFn: () => getGuestList(activeSlotId!),
    enabled: Boolean(activeSlotId),
    refetchInterval: 30_000,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["check-in"] });

  const scan = useMutation({
    mutationFn: (token: string) => scanTicket(token),
    onSuccess: (res) => {
      setOutcome({ kind: "success", result: res.data });
      setCode("");
      toast.success(res.message);
      refresh();
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Check-in failed";
      const duplicate = error instanceof ApiRequestError && error.statusCode === 409;
      setOutcome(duplicate ? { kind: "duplicate", message } : { kind: "error", message });
      if (duplicate) refresh();
    },
  });

  const attendance = useMutation({
    mutationFn: (args: { id: string; action: AttendanceAction }) => markAttendance(args.id, args.action),
    onSuccess: (res) => {
      toast.success(res.message);
      refresh();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Something went wrong"),
  });

  const submitCode = (value: string) => {
    const token = value.trim();
    if (!token || scan.isPending) return;
    scan.mutate(token);
  };

  const totals = day?.totals;
  const isToday = date === dhakaToday();

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Check-in"
        description="Scan the guest's QR e-ticket or type the code under it. Check-in opens 3 hours before a slot starts."
        action={
          todayOnly ? undefined : (
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="check-in-date" className="text-xs text-slate-500">
                Date
              </Label>
              <Input
                id="check-in-date"
                type="date"
                value={date}
                onChange={(e) => {
                  if (e.target.value) {
                    setDate(e.target.value);
                    setSelectedSlot(null);
                  }
                }}
                className="h-10 w-44 rounded-xl"
              />
            </div>
            {!isToday && (
              <Button
                variant="ghost"
                className="h-10 rounded-xl"
                onClick={() => {
                  setDate(dhakaToday());
                  setSelectedSlot(null);
                }}
              >
                Today
              </Button>
            )}
          </div>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* ---- scanner ---- */}
        <section aria-labelledby="scan-heading" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 id="scan-heading" className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <ScanLine size={18} className="text-primary" aria-hidden="true" /> Scan ticket
          </h2>

          <QrScanner onDetect={submitCode} paused={scan.isPending} />

          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              submitCode(code);
            }}
          >
            <Label htmlFor="ticket-code" className="flex items-center gap-1.5 text-sm text-slate-700">
              <Keyboard size={14} aria-hidden="true" /> Or type the ticket code
            </Label>
            <div className="flex gap-2">
              <Input
                id="ticket-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="CW-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={60}
                className="h-11 flex-1 rounded-xl font-mono uppercase tracking-wide"
              />
              <Button type="submit" className="h-11 rounded-xl px-5" disabled={scan.isPending || !code.trim()}>
                {scan.isPending ? <Loader2 size={16} className="animate-spin" aria-label="Checking" /> : "Check in"}
              </Button>
            </div>
          </form>

          <div aria-live="assertive" aria-atomic="true">
            {outcome && <ScanResult outcome={outcome} onDismiss={() => setOutcome(null)} />}
          </div>
        </section>

        {/* ---- day overview ---- */}
        <div className="space-y-4 lg:col-span-7">
          {totals && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile label="Slots" value={totals.slots} />
              <StatTile label="Guests" value={totals.guests} />
              <StatTile label="Checked in" value={totals.checked_in_guests} tone={totals.checked_in_guests > 0 ? "emerald" : "slate"} />
              <StatTile label="No-shows" value={totals.no_shows} tone={totals.no_shows > 0 ? "amber" : "slate"} />
            </div>
          )}

          <ListCard>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Slots on {formatDhakaDate(`${date}T12:00:00+06:00`, { weekday: "short", day: "numeric", month: "short" })}
              </h2>
            </div>
            <ListBody isLoading={slotsQuery.isLoading} isRefreshing={!slotsQuery.isLoading && slotsQuery.isFetching}>
              {slotsQuery.isError ? (
                <ErrorState message="We couldn't load the slots." onRetry={() => slotsQuery.refetch()} />
              ) : slotsQuery.isLoading ? (
                <ul className="divide-y divide-slate-100">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <li key={i} className="h-16 animate-pulse bg-slate-50/60" />
                  ))}
                </ul>
              ) : slots.length === 0 ? (
                <EmptyState icon={CalendarDays} title="No slots on this day" description="Pick another date to see its guest lists." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {slots.map((slot) => {
                    const selected = slot.id === activeSlotId;
                    const pct = slot.guests > 0 ? Math.round((slot.checked_in_guests / slot.guests) * 100) : 0;
                    return (
                      <li key={slot.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedSlot(slot.id)}
                          aria-pressed={selected}
                          className={cn(
                            "flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                            selected && "bg-primary/5",
                          )}
                        >
                          <SlotWhen start={slot.start_at} end={slot.end_at} className="w-36 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900">{slot.event.title}</p>
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="whitespace-nowrap text-xs tabular-nums text-slate-500">
                                {slot.checked_in_guests}/{slot.guests} in
                                {slot.no_shows > 0 ? ` · ${slot.no_shows} no-show` : ""}
                              </span>
                            </div>
                          </div>
                          {slot.status === "CANCELLED" ? (
                            <StatusPill status="CANCELLED" />
                          ) : (
                            <StatusPill status={PHASE_LABEL[slot.phase].status} label={PHASE_LABEL[slot.phase].label} />
                          )}
                          <ChevronRight size={16} className="shrink-0 text-slate-300" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </ListBody>
          </ListCard>
        </div>
      </div>

      {/* ---- guest list of the selected slot ---- */}
      {activeSlotId && (
        <ListCard>
          <div className="flex flex-col gap-1 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Guest list</h2>
              {guestsQuery.data?.data && (
                <p className="text-sm text-slate-500">
                  {guestsQuery.data.data.slot.event.title} · {timeOnly(guestsQuery.data.data.slot.start_at)} –{" "}
                  {timeOnly(guestsQuery.data.data.slot.end_at)}
                </p>
              )}
            </div>
            {guestsQuery.data?.data && (
              <p className="text-sm tabular-nums text-slate-600">
                <span className="font-semibold text-slate-900">{guestsQuery.data.data.summary.checked_in_guests}</span> of{" "}
                {guestsQuery.data.data.summary.guests} guests checked in
              </p>
            )}
          </div>
          <ListBody isLoading={guestsQuery.isLoading} isRefreshing={!guestsQuery.isLoading && guestsQuery.isFetching}>
            {guestsQuery.isError ? (
              <ErrorState message="We couldn't load the guest list." onRetry={() => guestsQuery.refetch()} />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left">
                    <caption className="sr-only">Guest list</caption>
                    <thead className={theadClass}>
                      <tr className={headRowClass}>
                        <th scope="col" className={thFirstClass}>Guest</th>
                        <th scope="col" className={thClass}>Booking</th>
                        <th scope="col" className={`${thClass} text-right`}>Seats</th>
                        <th scope="col" className={thClass}>Attendance</th>
                        <th scope="col" className={thLastClass}><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {guestsQuery.isLoading && <TableSkeletonRows columns={5} rows={4} />}
                      {guestsQuery.data?.data.bookings.map((row) => (
                        <GuestRow
                          key={row.id}
                          row={row}
                          basePath={basePath}
                          pending={attendance.isPending && attendance.variables?.id === row.id}
                          onAction={(action) => attendance.mutate({ id: row.id, action })}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                {!guestsQuery.isLoading && guestsQuery.data?.data.bookings.length === 0 && (
                  <EmptyState icon={Users} title="No bookings for this slot" />
                )}
              </>
            )}
          </ListBody>
        </ListCard>
      )}
    </div>
  );
}

function ScanResult({ outcome, onDismiss }: { outcome: ScanOutcome; onDismiss: () => void }) {
  if (outcome.kind === "success") {
    const r = outcome.result;
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
        <CheckCircle2 size={28} className="shrink-0 text-emerald-600" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold">
            Checked in: {r.customer_name}, {r.seats} {r.seats === 1 ? "guest" : "guests"}
          </p>
          <p className="truncate text-sm">
            {r.event.title} · {timeOnly(r.slot.start_at)}
          </p>
          {r.reference && <p className="font-mono text-xs text-emerald-800/80">{r.reference}</p>}
        </div>
        <DismissButton onClick={onDismiss} />
      </div>
    );
  }
  const duplicate = outcome.kind === "duplicate";
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4",
        duplicate ? "border-amber-200 bg-amber-50 text-amber-900" : "border-rose-200 bg-rose-50 text-rose-900",
      )}
    >
      {duplicate ? (
        <AlertTriangle size={28} className="shrink-0 text-amber-600" aria-hidden="true" />
      ) : (
        <XCircle size={28} className="shrink-0 text-rose-600" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold">{duplicate ? "Already checked in" : "Not checked in"}</p>
        <p className="text-sm">{outcome.message}</p>
      </div>
      <DismissButton onClick={onDismiss} />
    </div>
  );
}

const DismissButton = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="rounded-lg px-2 py-1 text-xs font-medium opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
  >
    Dismiss
  </button>
);

function GuestRow({
  row,
  basePath,
  pending,
  onAction,
}: {
  row: IGuestRow;
  basePath: string | null;
  pending: boolean;
  onAction: (action: AttendanceAction) => void;
}) {
  return (
    <tr className={rowClass}>
      <td className="py-3.5 pl-6 pr-3">
        <p className="text-sm font-medium text-slate-900">{row.customer.name}</p>
        <p className="text-xs text-slate-500">{row.customer.phone_number ?? row.customer.email}</p>
      </td>
      <td className="px-3 py-3.5">
        {basePath ? (
          <Link
            href={`${basePath}/booking/${row.id}`}
            className="font-mono text-xs text-slate-600 hover:text-primary focus-visible:underline focus-visible:outline-none"
          >
            {row.reference ?? `#${row.id.slice(-8).toUpperCase()}`}
          </Link>
        ) : (
          <span className="font-mono text-xs text-slate-600">{row.reference ?? `#${row.id.slice(-8).toUpperCase()}`}</span>
        )}
        {!row.has_ticket && (
          <div className="mt-1">
            <StatusPill status={row.status} />
          </div>
        )}
      </td>
      <td className="px-3 py-3.5 text-right text-sm font-semibold tabular-nums text-slate-900">{row.seats}</td>
      <td className="px-3 py-3.5">
        {row.checked_in_at ? (
          <div>
            <StatusPill status="CHECKED_IN" label={`In at ${timeOnly(row.checked_in_at)}`} />
            {row.checked_in_by_name && <p className="mt-1 text-xs text-slate-500">by {row.checked_in_by_name}</p>}
          </div>
        ) : row.no_show_at ? (
          <StatusPill status="NO_SHOW" />
        ) : row.has_ticket ? (
          <span className="text-xs text-slate-500">Not arrived</span>
        ) : (
          <span className="text-xs text-slate-500">No ticket (not paid)</span>
        )}
      </td>
      <td className="py-3.5 pl-3 pr-6">
        <div className="flex justify-end gap-2">
          {pending && <Loader2 size={16} className="animate-spin self-center text-slate-400" aria-label="Saving" />}
          {row.can_check_in && (
            <Button size="sm" className="h-8 gap-1.5 rounded-lg" disabled={pending} onClick={() => onAction("CHECK_IN")}>
              <UserCheck size={14} aria-hidden="true" /> Check in
            </Button>
          )}
          {row.can_mark_no_show && (
            <Button size="sm" variant="outline" className="h-8 gap-1.5 rounded-lg" disabled={pending} onClick={() => onAction("NO_SHOW")}>
              <UserX size={14} aria-hidden="true" /> No-show
            </Button>
          )}
          {(row.checked_in_at || row.no_show_at) && (
            <Button size="sm" variant="ghost" className="h-8 gap-1.5 rounded-lg text-slate-600" disabled={pending} onClick={() => onAction("UNDO")}>
              <Undo2 size={14} aria-hidden="true" /> Undo
            </Button>
          )}
          {row.has_ticket && !row.can_check_in && !row.checked_in_at && !row.no_show_at && !row.can_mark_no_show && row.check_in_blocker && (
            <span className="max-w-[220px] text-right text-xs text-slate-500">{row.check_in_blocker}</span>
          )}
        </div>
      </td>
    </tr>
  );
}
