"use client";

import * as React from "react";
import Link from "next/link";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarDays, Check, Clock, ImageIcon, Receipt, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Amount,
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  ListFooter,
  ListPageHeader,
  ListToolbar,
  SearchField,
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
import { getPaymentSubmissions, verifyPaymentSubmission } from "@/components/services/payment.service";
import { ACCOUNT_TYPE_LABEL, METHOD_LABEL, type ISubmissionListItem } from "@/types/payment.types";
import { cn } from "@/lib/utils";
import { CopyButton, MethodBadge, QrImage, StatTile, timeAgo } from "./paymentUi";

const TABS = [
  { value: "SUBMITTED", label: "Waiting" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "REJECTED", label: "Rejected" },
] as const;
const LIMIT = 10;
const REJECT_REASONS = ["TrxID not found", "Amount is less than the total", "Paid to a different number", "Reference missing or wrong"];

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

/** Owner / admin: "Payments to verify" (A2). Match TrxID + amount in the app or SMS, then confirm or reject. */
export default function PaymentsToVerify({ basePath }: { basePath: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<string>("SUBMITTED");
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState("");
  const [term, setTerm] = React.useState("");
  const [rejecting, setRejecting] = React.useState<ISubmissionListItem | null>(null);
  const [screenshot, setScreenshot] = React.useState<ISubmissionListItem | null>(null);
  const [now] = React.useState(() => Date.now());

  const qs = new URLSearchParams({ status: tab, page: String(page), limit: String(LIMIT) });
  if (term) qs.set("searchTerm", term);
  const queryString = qs.toString();

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["payment-submissions", queryString],
    queryFn: () => getPaymentSubmissions(queryString),
    placeholderData: keepPreviousData,
    refetchInterval: tab === "SUBMITTED" ? 30_000 : false,
  });
  const list = data?.data;
  const rows = list?.data ?? [];
  const total = list?.meta?.total ?? 0;
  const overdue = rows.filter((r) => r.overdue).length;

  const verify = useMutation({
    mutationFn: (args: { id: string; action: "CONFIRM" | "REJECT"; reason?: string; cancel_booking?: boolean }) =>
      verifyPaymentSubmission(args.id, { action: args.action, reason: args.reason, cancel_booking: args.cancel_booking }),
    onSuccess: (res, args) => {
      toast.success(
        args.action === "CONFIRM"
          ? "Payment confirmed. The booking is confirmed."
          : res.data.booking.status === "CANCELLED"
            ? "Payment rejected and booking cancelled (seats released)."
            : "Payment rejected. The customer can submit the correct TrxID.",
      );
      setRejecting(null);
      queryClient.invalidateQueries({ queryKey: ["payment-submissions"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Payments to verify"
        total={tab === "SUBMITTED" ? total : undefined}
        description="Check each TrxID and amount in your bKash / Nagad / Rocket app or SMS before confirming. Only confirmed payments get a ticket."
      />

      {tab === "SUBMITTED" && !isLoading && !isError && (
        <div className="grid grid-cols-2 gap-3 md:max-w-md">
          <StatTile label="Waiting" value={total} tone={total > 0 ? "amber" : "slate"} />
          <StatTile label={`Over ${list?.verify_hours ?? 2} h old`} value={overdue} tone={overdue > 0 ? "rose" : "slate"} />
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
          label="Filter payments"
        />
        <ListToolbar>
          <SearchField
            id="submission-search"
            label="Search payments"
            placeholder="Search by TrxID, sender, reference, customer or event"
            value={search}
            onChange={setSearch}
            onSubmit={() => {
              setTerm(search.trim());
              setPage(1);
            }}
          />
        </ListToolbar>

        <ListBody isLoading={isLoading} isRefreshing={!isLoading && isFetching}>
          {isError ? (
            <ErrorState message="We couldn't load payments." onRetry={() => refetch()} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-left">
                  <caption className="sr-only">Payments to verify</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Booking</th>
                      <th scope="col" className={thClass}>Customer</th>
                      <th scope="col" className={thClass}>Paid to</th>
                      <th scope="col" className={`${thClass} text-right`}>Amount</th>
                      <th scope="col" className={thClass}>TrxID · sender</th>
                      <th scope="col" className={thClass}>Proof</th>
                      <th scope="col" className={thClass}>{tab === "SUBMITTED" ? "Waiting" : "Status"}</th>
                      <th scope="col" className={thLastClass}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && <TableSkeletonRows columns={8} rows={4} />}
                    {!isLoading &&
                      rows.map((row) => (
                        <tr key={row.id} className={cn(rowClass, row.overdue && "bg-rose-50/40")}>
                          <td className="py-4 pl-6 pr-3 align-top">
                            <Link
                              href={`${basePath}/booking/${row.booking.id}`}
                              className="line-clamp-1 font-medium text-slate-900 hover:text-primary focus-visible:underline focus-visible:outline-none"
                            >
                              {row.booking.event.title}
                            </Link>
                            <p className="font-mono text-xs font-semibold text-slate-600">{row.booking.payment_reference ?? "—"}</p>
                            <span className="mt-1 flex items-start gap-1.5 text-slate-500">
                              <CalendarDays size={13} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                              <SlotWhen start={row.booking.slot.start_at} className="[&>span:first-child]:text-xs" />
                            </span>
                          </td>
                          <td className="px-3 py-4 align-top">
                            <p className="text-sm font-medium text-slate-900">{row.booking.customer.name}</p>
                            <p className="text-xs text-slate-500">{row.booking.customer.phone_number ?? row.booking.customer.email}</p>
                            <p className="text-xs text-slate-500">
                              {row.booking.seats} {row.booking.seats === 1 ? "guest" : "guests"}
                            </p>
                          </td>
                          <td className="px-3 py-4 align-top">
                            <MethodBadge method={row.method} />
                            {row.account && (
                              <p className="mt-1 text-xs text-slate-500">
                                <span className="font-mono">{row.account.number}</span> · {ACCOUNT_TYPE_LABEL[row.account.account_type]}
                              </p>
                            )}
                            {row.booking.payment?.receiver === "PLATFORM" && (
                              <p className="text-[11px] font-medium text-indigo-700">Platform account</p>
                            )}
                          </td>
                          <td className="px-3 py-4 text-right align-top text-sm">
                            <Amount value={row.amount_claimed} />
                          </td>
                          <td className="px-3 py-4 align-top">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-semibold tracking-wide text-slate-900">{row.trx_id}</span>
                              <CopyButton value={row.trx_id} label="TrxID" />
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                              from <span className="font-mono">{row.sender_number}</span>
                            </p>
                          </td>
                          <td className="px-3 py-4 align-top">
                            {row.screenshot_url ? (
                              <button
                                type="button"
                                onClick={() => setScreenshot(row)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <ImageIcon size={14} aria-hidden="true" /> Screenshot
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">None</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 align-top text-xs">
                            {row.status === "SUBMITTED" ? (
                              <span className={cn("inline-flex items-center gap-1.5", row.overdue ? "font-semibold text-rose-700" : "text-slate-600")}>
                                {row.overdue ? <AlertTriangle size={13} aria-hidden="true" /> : <Clock size={13} aria-hidden="true" />}
                                {timeAgo(row.createdAt, now)}
                              </span>
                            ) : (
                              <div className="space-y-1">
                                <StatusPill status={row.status} />
                                {row.reject_reason && <p className="max-w-[160px] truncate text-slate-500" title={row.reject_reason}>{row.reject_reason}</p>}
                              </div>
                            )}
                          </td>
                          <td className="py-4 pl-3 pr-6 text-right align-top">
                            {row.status === "SUBMITTED" &&
                              (row.can_verify ? (
                                <div className="inline-flex gap-2">
                                  <ConfirmDialog
                                    title="Confirm this payment?"
                                    description={
                                      <>
                                        Only confirm if you received <strong>{row.amount_claimed.toLocaleString("en-US")} BDT</strong> with TrxID{" "}
                                        <strong className="font-mono">{row.trx_id}</strong> on your {METHOD_LABEL[row.method]} account. The booking
                                        will be confirmed and the customer notified.
                                      </>
                                    }
                                    confirmLabel="Yes, payment received"
                                    cancelLabel="Not yet"
                                    pending={verify.isPending}
                                    onConfirm={async () => {
                                      try {
                                        await verify.mutateAsync({ id: row.id, action: "CONFIRM" });
                                        return true;
                                      } catch {
                                        return false;
                                      }
                                    }}
                                    trigger={
                                      <Button size="sm" className="h-8 gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700" disabled={verify.isPending}>
                                        <Check size={14} aria-hidden="true" /> Confirm
                                      </Button>
                                    }
                                  />
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 gap-1.5 rounded-lg border-rose-200 text-rose-700 hover:bg-rose-50"
                                    disabled={verify.isPending}
                                    onClick={() => setRejecting(row)}
                                  >
                                    <X size={14} aria-hidden="true" /> Reject
                                  </Button>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-500">Verified by admin</span>
                              ))}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {!isLoading && rows.length === 0 && (
                <EmptyState
                  icon={Receipt}
                  title={tab === "SUBMITTED" ? "All caught up" : "Nothing here yet"}
                  description={tab === "SUBMITTED" ? "New TrxID submissions from customers appear here." : undefined}
                />
              )}
            </>
          )}
        </ListBody>

        {!isError && (
          <ListFooter page={page} limit={LIMIT} rowCount={rows.length} total={total} noun="payments" isLoading={isFetching} onPageChange={setPage} />
        )}
      </ListCard>

      <Dialog open={Boolean(screenshot)} onOpenChange={(open) => !open && setScreenshot(null)}>
        <DialogContent className="rounded-2xl border-slate-200 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Payment screenshot</DialogTitle>
            <DialogDescription>
              TrxID <span className="font-mono">{screenshot?.trx_id}</span> · {screenshot?.amount_claimed.toLocaleString("en-US")} BDT
            </DialogDescription>
          </DialogHeader>
          <QrImage src={screenshot?.screenshot_url} alt="Payment screenshot" className="max-h-[70vh] w-full border border-slate-100" />
        </DialogContent>
      </Dialog>

      {rejecting && (
        <RejectPaymentDialog
          row={rejecting}
          pending={verify.isPending}
          onClose={() => setRejecting(null)}
          onReject={(reason, cancel) => verify.mutate({ id: rejecting.id, action: "REJECT", reason, cancel_booking: cancel })}
        />
      )}
    </div>
  );
}

function RejectPaymentDialog({
  row,
  pending,
  onClose,
  onReject,
}: {
  row: ISubmissionListItem;
  pending: boolean;
  onClose: () => void;
  onReject: (reason: string, cancelBooking: boolean) => void;
}) {
  const [reason, setReason] = React.useState("");
  const [cancelBooking, setCancelBooking] = React.useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reject payment</DialogTitle>
          <DialogDescription>
            TrxID <span className="font-mono">{row.trx_id}</span> from {row.booking.customer.name}. The customer sees the reason.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {REJECT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs transition-colors",
                  reason === r ? "border-primary bg-primary/5 text-primary" : "border-slate-200 text-slate-700 hover:bg-slate-50",
                )}
              >
                {r}
              </button>
            ))}
          </div>
          <Label htmlFor="reject-payment-reason">Reason</Label>
          <Textarea id="reject-payment-reason" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-xl" />
          <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3">
            <legend className="px-1 text-xs font-medium text-slate-600">What happens next</legend>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="radio" name="reject-mode" checked={!cancelBooking} onChange={() => setCancelBooking(false)} className="mt-1" />
              <span>
                <span className="font-medium text-slate-900">Let the customer try again</span>
                <span className="block text-xs text-slate-500">Seats stay held for a new payment window.</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="radio" name="reject-mode" checked={cancelBooking} onChange={() => setCancelBooking(true)} className="mt-1" />
              <span>
                <span className="font-medium text-slate-900">Cancel the booking</span>
                <span className="block text-xs text-slate-500">Seats are released for other customers.</span>
              </span>
            </label>
          </fieldset>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button variant="destructive" disabled={pending || reason.trim().length < 3} onClick={() => onReject(reason.trim(), cancelBooking)}>
            {pending ? "Rejecting…" : cancelBooking ? "Reject and cancel" : "Reject payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
