"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, HandCoins, RefreshCw, Scale, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Amount,
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  ListFooter,
  ListPageHeader,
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
  createPaidPayout,
  getOwnerBalances,
  getPayouts,
  markPayoutPaid,
  rejectPayout,
  syncLedger,
} from "@/components/services/ledger.service";
import { PAYOUT_METHODS, PAYOUT_METHOD_LABEL, type IOwnerBalance, type IPayout, type PayoutMethod, type PayoutStatus } from "@/types/ledger.types";
import { SignedAmount, StatementButton, When, errorMessage, selectClass } from "./earningsUi";

const TABS = [
  { value: "REQUESTED", label: "Waiting" },
  { value: "PAID", label: "Paid" },
  { value: "REJECTED", label: "Rejected" },
  { value: "", label: "All" },
] as const;
const PAGE_SIZE = 10;

type Dialogs =
  | { kind: "paid"; payout: IPayout }
  | { kind: "reject"; payout: IPayout }
  | { kind: "record"; balance: IOwnerBalance }
  | null;

/** Admin: /admin-dashboard/payouts — owner balances, payout requests, commission payments (C4). */
export default function AdminPayouts() {
  const queryClient = useQueryClient();
  const [status, setStatus] = React.useState<string>("REQUESTED");
  const [page, setPage] = React.useState(1);
  const [dialog, setDialog] = React.useState<Dialogs>(null);

  const balancesQuery = useQuery({ queryKey: ["earnings", "owners"], queryFn: getOwnerBalances });
  const payoutsQuery = useQuery({
    queryKey: ["payouts", "admin", status, page],
    queryFn: () => getPayouts({ status: (status || undefined) as PayoutStatus | undefined, page, limit: PAGE_SIZE }),
    placeholderData: (prev) => prev,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["earnings"] });
    queryClient.invalidateQueries({ queryKey: ["payouts"] });
  };

  const sync = useMutation({
    mutationFn: syncLedger,
    onSuccess: (res) => {
      toast.success(`Ledger synchronised: ${res.data.entries_created} new entries`);
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const balances = balancesQuery.data?.data ?? [];
  const payouts = payoutsQuery.data?.data;
  const totalOwed = balances.reduce((sum, b) => sum + Math.max(b.balance, 0), 0);
  const totalDue = balances.reduce((sum, b) => sum + Math.max(-b.balance, 0), 0);

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Payouts"
        description="Pay owners what the platform holds for them, and confirm commission owners paid to you."
        action={
          <Button variant="outline" onClick={() => sync.mutate()} disabled={sync.isPending} className="h-10 gap-2 rounded-xl">
            <RefreshCw size={16} className={sync.isPending ? "animate-spin" : undefined} aria-hidden="true" /> Sync ledger
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Owed to owners</p>
          <p className="mt-0.5 text-xl font-semibold"><Amount value={Math.round(totalOwed * 100) / 100} /></p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Commission owners owe</p>
          <p className="mt-0.5 text-xl font-semibold"><Amount value={Math.round(totalDue * 100) / 100} /></p>
        </div>
      </div>

      <ListCard>
        <header className="flex items-center gap-2 border-b border-slate-100 px-5 py-4 md:px-6">
          <Scale size={18} className="text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Owner balances</h2>
        </header>
        {balancesQuery.isError ? (
          <ErrorState message={errorMessage(balancesQuery.error)} onRetry={() => balancesQuery.refetch()} />
        ) : balances.length === 0 && !balancesQuery.isLoading ? (
          <EmptyState icon={Scale} title="No ledger entries yet" description="Balances appear once payments are confirmed." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <caption className="sr-only">Owner balances</caption>
              <thead className={theadClass}>
                <tr className={headRowClass}>
                  <th scope="col" className={thFirstClass}>Owner</th>
                  <th scope="col" className={`${thClass} text-right`}>Balance</th>
                  <th scope="col" className={`${thClass} text-right`}>Waiting</th>
                  <th scope="col" className={thClass}>Next step</th>
                  <th scope="col" className={thLastClass}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {balancesQuery.isLoading && <TableSkeletonRows columns={5} rows={4} />}
                {balances.map((b) => (
                  <tr key={b.owner.id} className={rowClass}>
                    <td className="py-3.5 pl-6 pr-3">
                      <p className="text-sm font-medium text-slate-900">{b.owner.business_name ?? b.owner.name}</p>
                      <p className="text-xs text-slate-500">{b.owner.email}</p>
                    </td>
                    <td className="px-3 py-3.5 text-right"><SignedAmount value={b.balance} /></td>
                    <td className="px-3 py-3.5 text-right text-sm tabular-nums text-slate-600">
                      {b.pending_payout + b.pending_commission > 0 ? (b.pending_payout + b.pending_commission).toLocaleString("en-US") : "—"}
                    </td>
                    <td className="px-3 py-3.5 text-sm text-slate-700">
                      {b.available_for_payout > 0 ? (
                        <>Pay out <Amount value={b.available_for_payout} /></>
                      ) : b.commission_due > 0 ? (
                        <>Collect <Amount value={b.commission_due} /></>
                      ) : (
                        <span className="text-slate-400">Settled</span>
                      )}
                    </td>
                    <td className="py-3.5 pl-3 pr-6">
                      <div className="flex justify-end gap-2">
                        <StatementButton ownerId={b.owner.id} label="CSV" className="h-8 px-2.5 text-xs" />
                        {(b.available_for_payout > 0 || b.commission_due > 0) && (
                          <Button size="sm" className="h-8 rounded-lg" onClick={() => setDialog({ kind: "record", balance: b })}>
                            {b.available_for_payout > 0 ? "Record payout" : "Record payment"}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ListCard>

      <ListCard>
        <header className="flex items-center gap-2 border-b border-slate-100 px-5 pt-4 md:px-6">
          <HandCoins size={18} className="text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Requests & payments</h2>
        </header>
        <StatusTabs
          tabs={TABS}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        />
        {payoutsQuery.isError ? (
          <ErrorState message={errorMessage(payoutsQuery.error)} onRetry={() => payoutsQuery.refetch()} />
        ) : (
          <ListBody isLoading={payoutsQuery.isLoading} isRefreshing={payoutsQuery.isFetching && !payoutsQuery.isLoading}>
            {payouts && payouts.data.length === 0 ? (
              <EmptyState icon={HandCoins} title="Nothing here" description={status === "REQUESTED" ? "No payout requests or commission payments are waiting." : undefined} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left">
                  <caption className="sr-only">Payouts</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Date</th>
                      <th scope="col" className={thClass}>Owner</th>
                      <th scope="col" className={thClass}>Kind</th>
                      <th scope="col" className={`${thClass} text-right`}>Amount</th>
                      <th scope="col" className={thClass}>Method / details</th>
                      <th scope="col" className={thClass}>Status</th>
                      <th scope="col" className={thLastClass}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payoutsQuery.isLoading && <TableSkeletonRows columns={7} rows={4} />}
                    {payouts?.data.map((p) => (
                      <tr key={p.id} className={rowClass}>
                        <td className="py-3.5 pl-6 pr-3"><When value={p.createdAt} /></td>
                        <td className="px-3 py-3.5">
                          <p className="text-sm font-medium text-slate-900">{p.owner.business_name ?? p.owner.name}</p>
                          <p className="text-xs text-slate-500">{p.owner.phone_number ?? p.owner.email}</p>
                        </td>
                        <td className="px-3 py-3.5 text-sm text-slate-700">{p.kind === "PAYOUT" ? "Payout to owner" : "Commission from owner"}</td>
                        <td className="px-3 py-3.5 text-right"><Amount value={p.amount} /></td>
                        <td className="px-3 py-3.5">
                          <p className="text-sm text-slate-800">{PAYOUT_METHOD_LABEL[p.method]}</p>
                          <p className="max-w-[240px] truncate text-xs text-slate-500" title={p.account_details ?? undefined}>
                            {p.reference ? <span className="font-mono">{p.reference}</span> : p.account_details ?? "—"}
                          </p>
                        </td>
                        <td className="px-3 py-3.5">
                          <StatusPill status={p.status === "REQUESTED" ? "PENDING" : p.status} label={p.status === "REQUESTED" ? "Waiting" : undefined} />
                        </td>
                        <td className="py-3.5 pl-3 pr-6">
                          {p.status === "REQUESTED" && (
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="outline" className="h-8 gap-1 rounded-lg" onClick={() => setDialog({ kind: "reject", payout: p })}>
                                <XCircle size={14} aria-hidden="true" /> Reject
                              </Button>
                              <Button size="sm" className="h-8 gap-1 rounded-lg" onClick={() => setDialog({ kind: "paid", payout: p })}>
                                <CheckCircle2 size={14} aria-hidden="true" /> {p.kind === "PAYOUT" ? "Mark paid" : "Confirm"}
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ListBody>
        )}
        {payouts && (
          <ListFooter
            page={page}
            limit={PAGE_SIZE}
            rowCount={payouts.data.length}
            total={payouts.meta.total}
            noun="payouts"
            isLoading={payoutsQuery.isFetching}
            onPageChange={setPage}
          />
        )}
      </ListCard>

      {dialog?.kind === "paid" && <MarkPaidDialog payout={dialog.payout} onClose={() => setDialog(null)} onDone={refresh} />}
      {dialog?.kind === "reject" && <RejectDialog payout={dialog.payout} onClose={() => setDialog(null)} onDone={refresh} />}
      {dialog?.kind === "record" && <RecordPayoutDialog balance={dialog.balance} onClose={() => setDialog(null)} onDone={refresh} />}
    </div>
  );
}

function MarkPaidDialog({ payout, onClose, onDone }: { payout: IPayout; onClose: () => void; onDone: () => void }) {
  const [reference, setReference] = React.useState(payout.reference ?? "");
  const mutation = useMutation({
    mutationFn: () => markPayoutPaid(payout.id, reference.trim() || undefined),
    onSuccess: (res) => {
      toast.success(res.message);
      onDone();
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const isPayout = payout.kind === "PAYOUT";
  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isPayout ? "Mark payout as paid" : "Confirm commission payment"}</DialogTitle>
          <DialogDescription>
            {isPayout ? (
              <>Send <strong>{payout.amount.toLocaleString("en-US")} BDT</strong> by {PAYOUT_METHOD_LABEL[payout.method]} to {payout.account_details}, then enter the TrxID.</>
            ) : (
              <>Check that <strong>{payout.amount.toLocaleString("en-US")} BDT</strong> with TrxID {payout.reference} arrived in your account.</>
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reference.trim().length < 4) return toast.error("Enter the TrxID / reference");
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="payout-reference">TrxID / reference</Label>
            <Input id="payout-reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} autoFocus className="h-10 rounded-xl font-mono uppercase" />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : isPayout ? "Mark paid" : "Confirm"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({ payout, onClose, onDone }: { payout: IPayout; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = React.useState("");
  const mutation = useMutation({
    mutationFn: () => rejectPayout(payout.id, reason.trim()),
    onSuccess: (res) => {
      toast.success(res.message);
      onDone();
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reject request</DialogTitle>
          <DialogDescription>The owner sees the reason. Nothing is written to the ledger.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length < 3) return toast.error("Give a reason");
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="reject-reason">Reason</Label>
            <Input id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} autoFocus className="h-10 rounded-xl" />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Reject"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RecordPayoutDialog({ balance, onClose, onDone }: { balance: IOwnerBalance; onClose: () => void; onDone: () => void }) {
  const isPayout = balance.available_for_payout > 0;
  const [amount, setAmount] = React.useState(String(isPayout ? balance.available_for_payout : balance.commission_due));
  const [method, setMethod] = React.useState<PayoutMethod>("BKASH");
  const [reference, setReference] = React.useState("");
  const [details, setDetails] = React.useState("");
  const mutation = useMutation({
    mutationFn: () =>
      createPaidPayout({
        owner_id: balance.owner.id,
        kind: isPayout ? "PAYOUT" : "COMMISSION",
        amount: Number(amount),
        method,
        reference: reference.trim(),
        ...(details.trim() ? { account_details: details.trim() } : {}),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      onDone();
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isPayout ? "Record a payout" : "Record a commission payment"}</DialogTitle>
          <DialogDescription>
            {balance.owner.business_name ?? balance.owner.name} · balance <SignedAmount value={balance.balance} />
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!Number(amount) || Number(amount) <= 0) return toast.error("Enter an amount");
            if (reference.trim().length < 4) return toast.error("Enter the TrxID / reference");
            mutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="record-amount">Amount</Label>
              <Input id="record-amount" type="number" min={1} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="record-method">Method</Label>
              <select id="record-method" value={method} onChange={(e) => setMethod(e.target.value as PayoutMethod)} className={selectClass}>
                {PAYOUT_METHODS.map((m) => (
                  <option key={m} value={m}>{PAYOUT_METHOD_LABEL[m]}</option>
                ))}
              </select>
            </div>
          </div>
          {isPayout && (
            <div className="space-y-1.5">
              <Label htmlFor="record-details">Sent to (optional)</Label>
              <Input id="record-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={300} className="h-10 rounded-xl" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="record-reference">TrxID / reference</Label>
            <Input id="record-reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} className="h-10 rounded-xl font-mono uppercase" />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save as paid"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
