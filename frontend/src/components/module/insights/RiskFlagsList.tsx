"use client";

import * as React from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, CheckCircle2, Loader2, RotateCcw, ScanSearch, ShieldAlert, ShieldCheck, TriangleAlert, XCircle, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, ListBody, ListCard, ListFooter, ListPageHeader, MobileSkeletonItems, StatusTabs } from "@/components/DashboardCommonFile/listUI";
import { StatTile } from "@/components/module/payment/paymentUi";
import { getRiskFlags, reviewRiskFlag, runRiskScan } from "@/components/services/insights.service";
import type { IRiskFlag, RiskRule, RiskSeverity } from "@/types/insights.types";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const TABS = [
  { value: "OPEN", label: "Open" },
  { value: "REVIEWED", label: "Reviewed" },
  { value: "DISMISSED", label: "Dismissed" },
  { value: "ALL", label: "All" },
] as const;
const LIMIT = 10;
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

export const RULE_LABEL: Record<RiskRule, string> = {
  DUPLICATE_TRX: "Duplicate TrxID",
  REPEATED_REJECTIONS: "Repeated rejections",
  BOOKING_SPAM: "Booking spam",
  MANY_CANCELLATIONS: "Many cancellations",
  SHARED_SENDER_NUMBER: "Shared sender number",
  SHARED_IP: "Shared IP address",
};

const SEVERITY_STYLE: Record<RiskSeverity, { label: string; cls: string; icon: LucideIcon }> = {
  HIGH: { label: "High", cls: "bg-rose-50 text-rose-800 ring-rose-600/20", icon: ShieldAlert },
  MEDIUM: { label: "Medium", cls: "bg-amber-50 text-amber-800 ring-amber-600/20", icon: TriangleAlert },
  LOW: { label: "Low", cls: "bg-slate-50 text-slate-700 ring-slate-500/20", icon: ShieldCheck },
};

const detailEntries = (details: Record<string, unknown> | null) =>
  Object.entries(details ?? {}).filter(([k, v]) => k !== "accounts" && v !== null && v !== undefined && typeof v !== "object");

const accountsOf = (details: Record<string, unknown> | null) =>
  Array.isArray(details?.accounts) ? (details.accounts as { customer_id: string; name?: string; email?: string }[]) : [];

/**
 * Admin → Risk flags (B7). Rule-based signals only; the system blocks just duplicate TrxIDs, repeated
 * rejections (QR paused 24 h) and booking spam. Everything else is the admin's decision.
 */
export default function RiskFlagsList() {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<string>("OPEN");
  const [rule, setRule] = React.useState<string>("");
  const [page, setPage] = React.useState(1);
  const [reviewing, setReviewing] = React.useState<{ flag: IRiskFlag; action: "REVIEWED" | "DISMISSED" | "REOPEN" } | null>(null);

  const qs = new URLSearchParams({ page: String(page), limit: String(LIMIT), status: tab });
  if (rule) qs.set("rule", rule);
  const queryString = qs.toString();

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["risk-flags", queryString],
    queryFn: () => getRiskFlags(queryString),
    placeholderData: keepPreviousData,
  });
  const list = data?.data;
  const rows = list?.data ?? [];
  const summary = list?.summary;

  const scan = useMutation({
    mutationFn: () => runRiskScan(),
    onSuccess: (res) => {
      toast.success(res.message);
      void queryClient.invalidateQueries({ queryKey: ["risk-flags"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const review = useMutation({
    mutationFn: (args: { id: string; action: "REVIEWED" | "DISMISSED" | "REOPEN"; note?: string }) => reviewRiskFlag(args.id, args.action, args.note),
    onSuccess: (res) => {
      toast.success(res.message);
      setReviewing(null);
      void queryClient.invalidateQueries({ queryKey: ["risk-flags"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Risk flags"
        description="Possible fraud or abuse found by simple rules. Nothing is decided automatically beyond the built-in blocks — review each flag and take action yourself."
        action={
          <Button variant="outline" size="sm" className="h-9 gap-1.5 rounded-xl" onClick={() => scan.mutate()} disabled={scan.isPending}>
            {scan.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <ScanSearch size={15} aria-hidden="true" />} Run checks now
          </Button>
        }
      />

      {summary && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Open flags" value={summary.open} tone={summary.open > 0 ? "amber" : "slate"} />
          <StatTile label="High severity" value={summary.open_high} tone={summary.open_high > 0 ? "rose" : "slate"} />
          <StatTile label="Payment related" value={(summary.by_rule.DUPLICATE_TRX ?? 0) + (summary.by_rule.REPEATED_REJECTIONS ?? 0) + (summary.by_rule.SHARED_SENDER_NUMBER ?? 0)} />
          <StatTile label="Booking behaviour" value={(summary.by_rule.BOOKING_SPAM ?? 0) + (summary.by_rule.MANY_CANCELLATIONS ?? 0)} />
        </div>
      )}

      <ListCard>
        <StatusTabs
          tabs={TABS}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setPage(1);
          }}
          label="Filter flags"
        />
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3 md:px-6">
          <Label htmlFor="risk-rule" className="text-sm text-slate-500">
            Rule
          </Label>
          <select
            id="risk-rule"
            value={rule}
            onChange={(e) => {
              setRule(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All rules</option>
            {(Object.keys(RULE_LABEL) as RiskRule[]).map((r) => (
              <option key={r} value={r}>
                {RULE_LABEL[r]}
                {summary?.by_rule[r] ? ` (${summary.by_rule[r]} open)` : ""}
              </option>
            ))}
          </select>
        </div>
        <ListBody isLoading={isLoading} isRefreshing={!isLoading && isFetching}>
          {isError ? (
            <ErrorState message="We couldn't load the risk flags." onRetry={() => refetch()} />
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {isLoading && <MobileSkeletonItems rows={3} />}
                {!isLoading &&
                  rows.map((flag) => <FlagItem key={flag.id} flag={flag} busy={review.isPending} onAction={(action) => setReviewing({ flag, action })} />)}
              </ul>
              {!isLoading && rows.length === 0 && (
                <EmptyState icon={ShieldCheck} title={tab === "OPEN" ? "No open risk flags" : "Nothing here"} description={tab === "OPEN" ? "Checks run every hour. Use “Run checks now” to scan immediately." : undefined} />
              )}
            </>
          )}
        </ListBody>
        {!isError && <ListFooter page={page} limit={LIMIT} rowCount={rows.length} total={list?.meta.total ?? 0} noun="flags" isLoading={isFetching} onPageChange={setPage} />}
      </ListCard>

      {reviewing && (
        <ReviewDialog
          flag={reviewing.flag}
          action={reviewing.action}
          pending={review.isPending}
          onClose={() => setReviewing(null)}
          onConfirm={(note) => review.mutate({ id: reviewing.flag.id, action: reviewing.action, note: note || undefined })}
        />
      )}
    </div>
  );
}

function FlagItem({ flag, busy, onAction }: { flag: IRiskFlag; busy: boolean; onAction: (action: "REVIEWED" | "DISMISSED" | "REOPEN") => void }) {
  const sev = SEVERITY_STYLE[flag.severity];
  const accounts = accountsOf(flag.details);
  return (
    <li className="px-4 py-4 md:px-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset", sev.cls)}>
              <sev.icon size={12} aria-hidden="true" /> {sev.label}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{RULE_LABEL[flag.rule]}</span>
            {flag.status !== "OPEN" && <span className="text-xs font-medium text-slate-500">{flag.status === "REVIEWED" ? "Reviewed" : "Dismissed"}</span>}
            {flag.occurrences > 1 && <span className="text-xs text-slate-500">×{flag.occurrences}</span>}
          </div>
          <p className="font-medium text-slate-900">{flag.title}</p>
          {flag.subject_label && <p className="text-sm text-slate-600">{flag.subject_label}</p>}
          {flag.auto_action && (
            <p className="inline-flex items-center gap-1.5 text-sm text-rose-700">
              <Ban size={14} aria-hidden="true" /> Automatic: {flag.auto_action}
            </p>
          )}
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            {detailEntries(flag.details).map(([k, v]) => (
              <div key={k} className="flex gap-1">
                <dt>{k.replace(/_/g, " ")}:</dt>
                <dd className="font-medium text-slate-700">{String(v)}</dd>
              </div>
            ))}
          </dl>
          {accounts.length > 1 && (
            <p className="text-xs text-slate-500">
              Accounts: {accounts.map((a) => (a.name ? `${a.name} <${a.email}>` : a.customer_id)).join(", ")}
            </p>
          )}
          <p className="text-xs text-slate-400">
            First seen {formatDateTime(flag.first_seen_at)} · last {formatDateTime(flag.last_seen_at)}
            {flag.reviewed_at ? ` · decided ${formatDateTime(flag.reviewed_at)}` : ""}
          </p>
          {flag.review_note && <p className="text-sm italic text-slate-600">“{flag.review_note}”</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          {flag.status === "OPEN" ? (
            <>
              <Button size="sm" className="gap-1.5 rounded-xl" disabled={busy} onClick={() => onAction("REVIEWED")}>
                <CheckCircle2 size={14} aria-hidden="true" /> Reviewed
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5 rounded-xl" disabled={busy} onClick={() => onAction("DISMISSED")}>
                <XCircle size={14} aria-hidden="true" /> Dismiss
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" className="gap-1.5 rounded-xl" disabled={busy} onClick={() => onAction("REOPEN")}>
              <RotateCcw size={14} aria-hidden="true" /> Re-open
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

function ReviewDialog({
  flag,
  action,
  pending,
  onClose,
  onConfirm,
}: {
  flag: IRiskFlag;
  action: "REVIEWED" | "DISMISSED" | "REOPEN";
  pending: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = React.useState("");
  const title = action === "REVIEWED" ? "Mark as reviewed" : action === "DISMISSED" ? "Dismiss as false alarm" : "Re-open flag";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{flag.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="risk-note">Note (optional)</Label>
          <Textarea
            id="risk-note"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder={action === "REVIEWED" ? "What did you do? e.g. called the customer, blocked the account" : "Why is this not a problem?"}
          />
          {action === "REVIEWED" && <p className="text-xs text-slate-500">To block an account, use the user management pages — this flag only records your decision.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(note.trim())} disabled={pending}>
            {pending && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden="true" />}
            {title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
