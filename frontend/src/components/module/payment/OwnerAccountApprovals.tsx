"use client";

import * as React from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ShieldCheck, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  EmptyState,
  ErrorState,
  InitialsAvatar,
  ListBody,
  ListCard,
  ListFooter,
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
import { getPaymentAccounts, reviewPaymentAccount } from "@/components/services/payment.service";
import { ACCOUNT_TYPE_LABEL, METHOD_LABEL, type IPaymentAccount } from "@/types/payment.types";
import { MethodBadge, QrImage } from "./paymentUi";

const TABS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "ALL", label: "All" },
] as const;
const LIMIT = 10;
const REJECT_REASONS = ["Holder name does not match the owner", "QR code is unreadable", "QR does not match the number"];

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

/** Admin: approve / reject owners' bKash / Nagad / Rocket accounts before customers see them. */
export default function OwnerAccountApprovals() {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<string>("PENDING");
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState("");
  const [term, setTerm] = React.useState("");
  const [preview, setPreview] = React.useState<IPaymentAccount | null>(null);
  const [rejecting, setRejecting] = React.useState<IPaymentAccount | null>(null);

  const qs = new URLSearchParams({ scope: "owner", page: String(page), limit: String(LIMIT) });
  if (tab !== "ALL") qs.set("status", tab);
  if (term) qs.set("searchTerm", term);
  const queryString = qs.toString();

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["payment-accounts", "review", queryString],
    queryFn: () => getPaymentAccounts(queryString),
    placeholderData: keepPreviousData,
  });
  const rows = data?.data?.data ?? [];
  const total = data?.data?.meta?.total ?? 0;

  const review = useMutation({
    mutationFn: (args: { id: string; status: "APPROVED" | "REJECTED"; reject_reason?: string }) =>
      reviewPaymentAccount(args.id, { status: args.status, reject_reason: args.reject_reason }),
    onSuccess: (res) => {
      toast.success(res.data.status === "APPROVED" ? "Account approved: customers can now pay with it" : "Account rejected");
      setRejecting(null);
      queryClient.invalidateQueries({ queryKey: ["payment-accounts"] });
      queryClient.invalidateQueries({ queryKey: ["payment-settings"] });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <ListCard>
      <StatusTabs
        tabs={TABS}
        value={tab}
        onChange={(v) => {
          setTab(v);
          setPage(1);
        }}
        label="Filter accounts by status"
      />
      <ListToolbar>
        <SearchField
          id="account-search"
          label="Search accounts"
          placeholder="Search by business, owner, holder or number"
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
          <ErrorState message="We couldn't load owner accounts." onRetry={() => refetch()} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left">
                <caption className="sr-only">Owner payment accounts</caption>
                <thead className={theadClass}>
                  <tr className={headRowClass}>
                    <th scope="col" className={thFirstClass}>Owner</th>
                    <th scope="col" className={thClass}>Method</th>
                    <th scope="col" className={thClass}>Account</th>
                    <th scope="col" className={thClass}>QR</th>
                    <th scope="col" className={thClass}>Submitted</th>
                    <th scope="col" className={thClass}>Status</th>
                    <th scope="col" className={thLastClass}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading && <TableSkeletonRows columns={7} rows={3} />}
                  {!isLoading &&
                    rows.map((row) => (
                      <tr key={row.id} className={rowClass}>
                        <td className="py-4 pl-6 pr-3">
                          <div className="flex items-center gap-2.5">
                            <InitialsAvatar name={row.owner?.business_name ?? row.owner?.name} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-slate-900">{row.owner?.business_name ?? row.owner?.name ?? "—"}</p>
                              <p className="truncate text-xs text-slate-500">
                                {row.owner?.name} · {row.owner?.email}
                              </p>
                              {row.owner && !row.owner.isApproved && <p className="text-[11px] font-medium text-amber-700">Owner not approved yet</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-4"><MethodBadge method={row.method} /></td>
                        <td className="px-3 py-4 text-sm">
                          <p className="font-mono font-medium text-slate-900">{row.number}</p>
                          <p className="text-xs text-slate-500">
                            {row.holder_name} · {ACCOUNT_TYPE_LABEL[row.account_type]}
                          </p>
                        </td>
                        <td className="px-3 py-4">
                          <button
                            type="button"
                            onClick={() => setPreview(row)}
                            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label={`View ${METHOD_LABEL[row.method]} QR of ${row.holder_name}`}
                          >
                            <QrImage src={row.qr_image_url} alt="" className="h-12 w-12 border border-slate-200 p-0.5" />
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-xs text-slate-500">
                          {formatDhakaDate(row.updatedAt, { dateStyle: "medium", timeStyle: "short" })}
                        </td>
                        <td className="px-3 py-4">
                          <StatusPill status={row.status} />
                          {row.status === "REJECTED" && row.reject_reason && (
                            <p className="mt-1 max-w-[180px] truncate text-xs text-slate-500" title={row.reject_reason}>{row.reject_reason}</p>
                          )}
                        </td>
                        <td className="py-4 pl-3 pr-6 text-right">
                          <div className="inline-flex gap-2">
                            {row.status !== "APPROVED" && (
                              <Button
                                size="sm"
                                className="h-8 gap-1.5 rounded-lg"
                                disabled={review.isPending}
                                onClick={() => review.mutate({ id: row.id, status: "APPROVED" })}
                              >
                                <Check size={14} aria-hidden="true" /> Approve
                              </Button>
                            )}
                            {row.status !== "REJECTED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1.5 rounded-lg border-rose-200 text-rose-700 hover:bg-rose-50"
                                disabled={review.isPending}
                                onClick={() => setRejecting(row)}
                              >
                                <X size={14} aria-hidden="true" /> Reject
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {!isLoading && rows.length === 0 && (
              <EmptyState
                icon={ShieldCheck}
                title={tab === "PENDING" ? "No accounts waiting for approval" : "No accounts found"}
                description={tab === "PENDING" ? "New or changed owner accounts will appear here." : undefined}
              />
            )}
          </>
        )}
      </ListBody>

      {!isError && (
        <ListFooter page={page} limit={LIMIT} rowCount={rows.length} total={total} noun="accounts" isLoading={isFetching} onPageChange={setPage} />
      )}

      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="rounded-2xl border-slate-200 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{preview ? `${METHOD_LABEL[preview.method]} QR` : "QR"}</DialogTitle>
            <DialogDescription>
              {preview?.holder_name} · <span className="font-mono">{preview?.number}</span>
            </DialogDescription>
          </DialogHeader>
          <QrImage src={preview?.qr_image_url} alt="QR code" className="mx-auto aspect-square w-full max-w-[280px] border border-slate-100 p-2" />
        </DialogContent>
      </Dialog>

      {rejecting && (
        <RejectAccountDialog
          account={rejecting}
          pending={review.isPending}
          onClose={() => setRejecting(null)}
          onReject={(reason) => review.mutate({ id: rejecting.id, status: "REJECTED", reject_reason: reason })}
        />
      )}
    </ListCard>
  );
}

function RejectAccountDialog({
  account,
  pending,
  onClose,
  onReject,
}: {
  account: IPaymentAccount;
  pending: boolean;
  onClose: () => void;
  onReject: (reason: string) => void;
}) {
  const [reason, setReason] = React.useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reject {METHOD_LABEL[account.method]} account</DialogTitle>
          <DialogDescription>The owner sees this reason and can fix the account.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {REJECT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-700 hover:bg-slate-50"
              >
                {r}
              </button>
            ))}
          </div>
          <Label htmlFor="reject-account-reason">Reason</Label>
          <Textarea id="reject-account-reason" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-xl" />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button variant="destructive" disabled={pending || reason.trim().length < 3} onClick={() => onReject(reason.trim())}>
            {pending ? "Rejecting…" : "Reject account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
