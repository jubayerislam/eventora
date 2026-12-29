"use client";

import * as React from "react";
import Link from "next/link";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Anchor, CloudOff, CloudRain, Languages, MapPin, ShieldCheck, Users, Waves, Wind, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Amount,
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  ListFooter,
  ListPageHeader,
  MobileSkeletonItems,
  SlotWhen,
  StatusPill,
  StatusTabs,
} from "@/components/DashboardCommonFile/listUI";
import { StatTile } from "@/components/module/payment/paymentUi";
import { cancelSlotFromAlert, getSafetyAlerts, ignoreAlert } from "@/components/services/weather.service";
import type { ISafetyAlert } from "@/types/weather.types";
import { cn } from "@/lib/utils";
import { LEVEL_STYLE, relativeTime, SafetyBadge } from "./weatherUi";

const TABS = [
  { value: "OPEN", label: "Needs a decision" },
  { value: "IGNORED", label: "Continuing" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "SAFE", label: "Safe slots" },
] as const;
const LIMIT = 10;
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

const fmt = (n: number | null | undefined, digits = 1) => (n === null || n === undefined ? "—" : String(Math.round(n * 10 ** digits) / 10 ** digits));

/**
 * Owner (own events) / admin (all): B2 sea-safety warnings for upcoming slots. The agent only suggests;
 * the owner decides — cancel the slot (every booking gets a full refund) or continue as planned.
 */
export default function SafetyAlertsList({ basePath, isAdmin = false }: { basePath: string; isAdmin?: boolean }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<string>("OPEN");
  const [page, setPage] = React.useState(1);
  const [cancelling, setCancelling] = React.useState<ISafetyAlert | null>(null);
  const [showBangla, setShowBangla] = React.useState(false);

  const qs = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (tab === "SAFE") qs.set("level", "SAFE");
  else qs.set("status", tab);
  const queryString = qs.toString();

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["safety-alerts", queryString],
    queryFn: () => getSafetyAlerts(queryString),
    placeholderData: keepPreviousData,
    refetchInterval: 5 * 60_000,
  });
  const list = data?.data;
  const rows = list?.data ?? [];
  const total = list?.meta?.total ?? 0;
  const summary = list?.summary;

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["safety-alerts"] }),
      queryClient.invalidateQueries({ queryKey: ["refunds"] }),
      queryClient.invalidateQueries({ queryKey: ["bookings"] }),
      queryClient.invalidateQueries({ queryKey: ["event-slots"] }),
    ]);

  const cancel = useMutation({
    mutationFn: (args: { id: string; note?: string }) => cancelSlotFromAlert(args.id, args.note),
    onSuccess: (res) => {
      const r = res.data;
      toast.success(res.message, {
        description:
          r.refunds.bookings > 0
            ? `${r.refunds.refund_total.toLocaleString("en-US")} BDT refunded in full${r.refunds.manual_refunds_due ? ` · ${r.refunds.manual_refunds_due} QR refund(s) to send from the Refunds page` : ""}`
            : undefined,
      });
      setCancelling(null);
      void invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const keep = useMutation({
    mutationFn: (id: string) => ignoreAlert(id),
    onSuccess: () => {
      toast.success("Continuing as planned. We'll warn you again if conditions get worse.");
      void invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const signalInForce = summary ? summary.signal_level >= summary.signal_unsafe_level : false;

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Sea safety"
        description="Forecast-based warnings for your upcoming water activities. The system only suggests; you decide whether to cancel."
        action={
          <Button variant="outline" size="sm" className="h-9 gap-1.5 rounded-xl" onClick={() => setShowBangla((v) => !v)} aria-pressed={showBangla}>
            <Languages size={15} aria-hidden="true" /> {showBangla ? "English" : "বাংলা"}
          </Button>
        }
      />

      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Unsafe slots" value={summary.open_unsafe} tone={summary.open_unsafe > 0 ? "rose" : "slate"} />
          <StatTile label="Caution slots" value={summary.open_caution} tone={summary.open_caution > 0 ? "amber" : "slate"} />
          <StatTile label="Port signal" value={summary.signal_level > 0 ? `No. ${summary.signal_level}` : "None"} tone={signalInForce ? "rose" : "slate"} />
          <StatTile
            label="Last checked"
            value={<span className="text-base">{summary.last_run_at ? relativeTime(summary.last_run_at) : "Not yet"}</span>}
            tone={summary.last_run_ok === false ? "amber" : "slate"}
          />
        </div>
      )}

      {signalInForce && summary && (
        <div role="alert" className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <Anchor size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            <strong>Port signal {summary.signal_level} is in force.</strong> Every water activity is marked unsafe until the admin lowers it.
            {summary.signal_note ? ` ${summary.signal_note}` : ""}
          </p>
        </div>
      )}
      {summary?.last_run_ok === false && (
        <p className="flex items-center gap-2 text-sm text-amber-800">
          <CloudOff size={16} aria-hidden="true" /> The latest forecast could not be downloaded. Warnings show the last known conditions.
        </p>
      )}

      <ListCard>
        <StatusTabs
          tabs={TABS}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          label="Filter warnings"
        />
        <ListBody isLoading={isLoading} isRefreshing={!isLoading && isFetching}>
          {isError ? (
            <ErrorState message="We couldn't load the sea-safety warnings." onRetry={() => refetch()} />
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {isLoading && <MobileSkeletonItems rows={3} />}
                {!isLoading &&
                  rows.map((alert) => (
                    <AlertItem
                      key={alert.id}
                      alert={alert}
                      basePath={basePath}
                      isAdmin={isAdmin}
                      bangla={showBangla}
                      busy={keep.isPending || cancel.isPending}
                      onCancel={() => setCancelling(alert)}
                      onKeep={() => keep.mutate(alert.id)}
                    />
                  ))}
              </ul>
              {!isLoading && rows.length === 0 && (
                <EmptyState
                  icon={ShieldCheck}
                  title={tab === "OPEN" ? "No warnings right now" : "Nothing here"}
                  description={tab === "OPEN" ? "Your upcoming water activities look safe. Forecasts are checked automatically." : undefined}
                />
              )}
            </>
          )}
        </ListBody>
        {!isError && (
          <ListFooter page={page} limit={LIMIT} rowCount={rows.length} total={total} noun="slots" isLoading={isFetching} onPageChange={setPage} />
        )}
      </ListCard>

      {cancelling && (
        <CancelDialog
          alert={cancelling}
          pending={cancel.isPending}
          onClose={() => setCancelling(null)}
          onConfirm={(note) => cancel.mutate({ id: cancelling.id, note: note || undefined })}
        />
      )}
    </div>
  );
}

function AlertItem({
  alert,
  basePath,
  isAdmin,
  bangla,
  busy,
  onCancel,
  onKeep,
}: {
  alert: ISafetyAlert;
  basePath: string;
  isAdmin: boolean;
  bangla: boolean;
  busy: boolean;
  onCancel: () => void;
  onKeep: () => void;
}) {
  const style = LEVEL_STYLE[alert.level];
  const m = alert.metrics;
  const reasons = bangla ? alert.reasons_bn : alert.reasons;
  const decided = alert.status !== "OPEN";
  return (
    <li className="flex flex-col gap-4 p-4 md:flex-row md:items-start md:justify-between md:px-6">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <SafetyBadge level={alert.level} stale={alert.stale} compact />
          {alert.status === "IGNORED" && <StatusPill status="ACTIVE" label="Continuing" />}
          {alert.status === "CANCELLED" && <StatusPill status="CANCELLED" label="Cancelled" />}
          {alert.needs_admin_attention && <StatusPill status="FAILED" label="Starts within 6 h, no decision" />}
          {alert.signal_level > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
              <Anchor size={12} aria-hidden="true" /> Signal {alert.signal_level}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <Link
            href={`${basePath}/event/${alert.event.id}`}
            className="text-base font-semibold text-slate-900 hover:text-primary focus-visible:underline focus-visible:outline-none"
          >
            {alert.event.title}
          </Link>
          <SlotWhen start={alert.slot.start_at} end={alert.slot.end_at} className="inline-block" />
        </div>
        <p className="flex items-center gap-1 text-xs text-slate-500">
          <MapPin size={12} aria-hidden="true" /> {alert.location_name}
          {isAdmin && <span> · {alert.event.owner.business_name ?? alert.event.owner.name}</span>}
        </p>

        <div className={cn("rounded-xl border p-3 text-sm", style.card, style.text)}>
          <p className="font-medium">{bangla ? alert.message_bn : alert.message_en}</p>
          {reasons.length > 1 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">
              {reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>

        {m && (
          <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
            <div className="flex items-center gap-1">
              <Waves size={13} className="text-slate-400" aria-hidden="true" />
              <dt className="sr-only">Wave height</dt>
              <dd>{fmt(m.wave_m)} m</dd>
            </div>
            <div className="flex items-center gap-1">
              <Wind size={13} className="text-slate-400" aria-hidden="true" />
              <dt className="sr-only">Wind</dt>
              <dd>
                {fmt(m.wind_kmh, 0)} km/h{m.gust_kmh !== null ? ` (gusts ${fmt(m.gust_kmh, 0)})` : ""}
              </dd>
            </div>
            <div className="flex items-center gap-1">
              <CloudRain size={13} className="text-slate-400" aria-hidden="true" />
              <dt className="sr-only">Rain</dt>
              <dd>
                {fmt(m.rain_prob, 0)}%{m.thunder ? " · thunderstorm" : ""}
              </dd>
            </div>
          </dl>
        )}
        <p className="text-xs text-slate-400">
          Checked {relativeTime(alert.assessed_at)}
          {alert.stale && alert.stale_reason ? ` · ${alert.stale_reason}` : ""}
          {decided && alert.decided_at ? ` · decided ${relativeTime(alert.decided_at)}` : ""}
          {alert.decision_note ? ` · “${alert.decision_note}”` : ""}
        </p>
      </div>

      <div className="flex shrink-0 flex-col gap-2 md:w-56 md:items-end">
        <p className="flex items-center gap-1.5 text-sm text-slate-600">
          <Users size={14} className="text-slate-400" aria-hidden="true" />
          {alert.active_bookings} booking{alert.active_bookings === 1 ? "" : "s"} · {alert.seats} seat{alert.seats === 1 ? "" : "s"}
        </p>
        {alert.refund_total > 0 && (
          <p className="text-xs text-slate-500">
            Full refund if cancelled: <Amount value={alert.refund_total} />
          </p>
        )}
        {alert.can_decide && alert.level !== "SAFE" && (
          <div className="flex gap-2">
            {alert.status === "OPEN" && (
              <Button variant="outline" size="sm" className="h-9 rounded-xl" disabled={busy} onClick={onKeep}>
                Continue
              </Button>
            )}
            <Button
              size="sm"
              variant={alert.level === "UNSAFE" ? "destructive" : "outline"}
              className="h-9 gap-1.5 rounded-xl"
              disabled={busy}
              onClick={onCancel}
            >
              <XCircle size={14} aria-hidden="true" /> Cancel &amp; refund
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

function CancelDialog({
  alert,
  pending,
  onClose,
  onConfirm,
}: {
  alert: ISafetyAlert;
  pending: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = React.useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel this slot for safety?</DialogTitle>
          <DialogDescription>
            <strong>{alert.event.title}</strong> — the slot is cancelled and{" "}
            {alert.active_bookings > 0 ? (
              <>
                all <strong>{alert.active_bookings} booking{alert.active_bookings === 1 ? "" : "s"}</strong> get a{" "}
                <strong>100% refund ({alert.refund_total.toLocaleString("en-US")} BDT)</strong>. Card payments are refunded automatically;
                bKash / Nagad / Rocket refunds appear on your Refunds page to send.
              </>
            ) : (
              <>no customer is affected (no bookings yet).</>
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(note.trim());
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="cancel-note">Note (optional)</Label>
            <Textarea
              id="cancel-note"
              rows={2}
              maxLength={300}
              placeholder="e.g. Rough sea, coast guard advice"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="rounded-xl"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
              Keep the slot
            </Button>
            <Button type="submit" variant="destructive" disabled={pending} className="rounded-xl">
              {pending ? "Cancelling…" : "Cancel & refund everyone"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
