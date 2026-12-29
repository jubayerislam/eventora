"use client";

import * as React from "react";
import Link from "next/link";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleDollarSign, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  ListToolbar,
  SearchField,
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
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import { getRefunds, markRefunded } from "@/components/services/payment.service";
import { METHOD_LABEL, type IRefundListItem } from "@/types/payment.types";
import { CopyButton, MethodBadge, StatTile } from "./paymentUi";

const TABS = [
  { value: "PENDING", label: "Refund due" },
  { value: "REFUNDED", label: "Refunded" },
  { value: "ALL", label: "All" },
] as const;
const LIMIT = 10;

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");
const CANCELLED_BY: Record<string, string> = { CUSTOMER: "Customer", OWNER: "Owner", ADMIN: "Admin" };

/** Owner / admin: refunds due after cancellations (A6). QR refunds are sent from the app and marked here. */
export default function RefundsList({ basePath }: { basePath: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<string>("PENDING");
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState("");
  const [term, setTerm] = React.useState("");
  const [marking, setMarking] = React.useState<IRefundListItem | null>(null);

  const qs = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (tab !== "ALL") qs.set("refund_status", tab);
  if (term) qs.set("searchTerm", term);
  const queryString = qs.toString();

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["refunds", queryString],
    queryFn: () => getRefunds(queryString),
    placeholderData: keepPreviousData,
  });
  const list = data?.data;
  const rows = list?.data ?? [];
  const total = list?.meta?.total ?? 0;

  const mark = useMutation({
    mutationFn: (args: { id: string; refund_trx_id: string; refund_note?: string }) =>
      markRefunded(args.id, { refund_trx_id: args.refund_trx_id, refund_note: args.refund_note }),
    onSuccess: () => {
      toast.success("Refund marked as sent");
      setMarking(null);
      queryClient.invalidateQueries({ queryKey: ["refunds"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Refunds"
        description="Refunds are calculated from the event's cancellation policy. Send QR refunds from your app to the customer's number, then record the refund TrxID."
      />

      {!isLoading && !isError && list && (
        <div className="grid grid-cols-2 gap-3 md:max-w-md">
          <StatTile label="Refunds due" value={list.summary.pending_count} tone={list.summary.pending_count > 0 ? "amber" : "slate"} />
          <StatTile label="Amount due" value={`${list.summary.pending_amount.toLocaleString("en-US")} BDT`} />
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
          label="Filter refunds"
        />
        <ListToolbar>
          <SearchField
            id="refund-search"
            label="Search refunds"
            placeholder="Search by reference, refund TrxID, customer or event"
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
            <ErrorState message="We couldn't load refunds." onRetry={() => refetch()} />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1000px] text-left">
                  <caption className="sr-only">Refunds</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Booking</th>
                      <th scope="col" className={thClass}>Customer</th>
                      <th scope="col" className={thClass}>Cancelled</th>
                      <th scope="col" className={thClass}>Paid with</th>
                      <th scope="col" className={`${thClass} text-right`}>Refund</th>
                      <th scope="col" className={thClass}>Send to</th>
                      <th scope="col" className={thClass}>Status</th>
                      <th scope="col" className={thLastClass}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && <TableSkeletonRows columns={8} rows={4} />}
                    {!isLoading &&
                      rows.map((row) => (
                        <tr key={row.id} className={rowClass}>
                          <td className="py-4 pl-6 pr-3">
                            <Link
                              href={`${basePath}/booking/${row.id}`}
                              className="line-clamp-1 font-medium text-slate-900 hover:text-primary focus-visible:underline focus-visible:outline-none"
                            >
                              {row.event.title}
                            </Link>
                            <p className="font-mono text-xs text-slate-500">{row.payment_reference ?? `#${row.id.slice(-8).toUpperCase()}`}</p>
                          </td>
                          <td className="px-3 py-4">
                            <p className="text-sm font-medium text-slate-900">{row.customer.name}</p>
                            <p className="text-xs text-slate-500">{row.customer.email}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-xs text-slate-600">
                            {formatDhakaDate(row.cancelled_at, { dateStyle: "medium", timeStyle: "short" })}
                            <p className="text-slate-500">by {row.cancelled_by_role ? CANCELLED_BY[row.cancelled_by_role] : "System"}</p>
                          </td>
                          <td className="px-3 py-4">
                            <MethodBadge method={row.payment?.method} />
                            {row.payment_submissions[0] && (
                              <p className="mt-1 font-mono text-xs text-slate-500">{row.payment_submissions[0].trx_id}</p>
                            )}
                          </td>
                          <td className="px-3 py-4 text-right text-sm">
                            <Amount value={row.refund_amount} />
                            <p className="text-xs text-slate-500">
                              {row.refund_percent ?? 0}% of {row.total_amount.toLocaleString("en-US")}
                            </p>
                          </td>
                          <td className="px-3 py-4">
                            {row.refund_to_number ? (
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-sm text-slate-900">{row.refund_to_number}</span>
                                {row.refund_status === "PENDING" && <CopyButton value={row.refund_to_number} label="Number" />}
                              </div>
                            ) : row.payment?.method === "STRIPE" ? (
                              <span className="text-xs text-slate-500">Original card</span>
                            ) : (
                              <span className="text-xs text-slate-400">Ask the customer</span>
                            )}
                          </td>
                          <td className="px-3 py-4">
                            <StatusPill
                              status={row.refund_status === "PENDING" ? "REFUND_PENDING" : "REFUNDED"}
                              label={row.refund_status === "PENDING" ? "Refund due" : "Refunded"}
                            />
                            {row.refund_trx_id && <p className="mt-1 font-mono text-xs text-slate-500">{row.refund_trx_id}</p>}
                            {row.refund_note && (
                              <p className="mt-1 max-w-[200px] truncate text-xs text-slate-500" title={row.refund_note}>{row.refund_note}</p>
                            )}
                          </td>
                          <td className="py-4 pl-3 pr-6 text-right">
                            {row.refund_status === "PENDING" &&
                              (row.can_mark_refunded ? (
                                <Button size="sm" className="h-8 gap-1.5 rounded-lg" onClick={() => setMarking(row)}>
                                  <Send size={14} aria-hidden="true" /> Mark refunded
                                </Button>
                              ) : (
                                <span className="text-xs text-slate-500">Refunded by admin</span>
                              ))}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {!isLoading && rows.length === 0 && (
                <EmptyState
                  icon={CircleDollarSign}
                  title={tab === "PENDING" ? "No refunds due" : "No refunds yet"}
                  description={tab === "PENDING" ? "Cancelled paid bookings with a refund appear here." : undefined}
                />
              )}
            </>
          )}
        </ListBody>
        {!isError && (
          <ListFooter page={page} limit={LIMIT} rowCount={rows.length} total={total} noun="refunds" isLoading={isFetching} onPageChange={setPage} />
        )}
      </ListCard>

      {marking && (
        <MarkRefundedDialog
          row={marking}
          pending={mark.isPending}
          onClose={() => setMarking(null)}
          onSubmit={(trx, note) => mark.mutate({ id: marking.id, refund_trx_id: trx, refund_note: note || undefined })}
        />
      )}
    </div>
  );
}

function MarkRefundedDialog({
  row,
  pending,
  onClose,
  onSubmit,
}: {
  row: IRefundListItem;
  pending: boolean;
  onClose: () => void;
  onSubmit: (trx: string, note: string) => void;
}) {
  const [trx, setTrx] = React.useState("");
  const [note, setNote] = React.useState("");
  const method = row.payment?.method;
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark refund as sent</DialogTitle>
          <DialogDescription>
            Send <strong>{(row.refund_amount ?? 0).toLocaleString("en-US")} BDT</strong>
            {method && method !== "STRIPE" ? ` with ${METHOD_LABEL[method]}` : ""}
            {row.refund_to_number ? (
              <>
                {" "}to <span className="font-mono">{row.refund_to_number}</span>
              </>
            ) : null}
            , then enter the TrxID of the refund.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (trx.trim().length >= 4) onSubmit(trx.trim(), note.trim());
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="refund-trx">Refund TrxID</Label>
            <Input id="refund-trx" value={trx} onChange={(e) => setTrx(e.target.value)} className="h-10 rounded-xl font-mono uppercase" autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="refund-note">Note (optional)</Label>
            <Textarea id="refund-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className="rounded-xl" />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>Cancel</Button>
            <Button type="submit" disabled={pending || trx.trim().length < 4} className="rounded-xl">
              {pending ? "Saving…" : "Mark refunded"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
