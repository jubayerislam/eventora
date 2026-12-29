"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDownToLine, BookOpenText, HandCoins, Info, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Amount,
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  ListFooter,
  ListPageHeader,
  StatusPill,
  TableSkeletonRows,
  headRowClass,
  rowClass,
  thClass,
  thFirstClass,
  thLastClass,
  theadClass,
} from "@/components/DashboardCommonFile/listUI";
import { StatTile } from "@/components/module/payment/paymentUi";
import {
  cancelPayout,
  getMyEarnings,
  getMyLedger,
  getPayouts,
  requestPayout,
  submitCommissionPayment,
} from "@/components/services/ledger.service";
import { ENTRY_LABEL, PAYOUT_METHODS, PAYOUT_METHOD_LABEL, type IEarningsSummary, type PayoutMethod } from "@/types/ledger.types";
import { ENTRY_STATUS, SignedAmount, StatementButton, When, errorMessage, selectClass } from "./earningsUi";

const PAGE_SIZE = 10;

/** Owner: /owner-dashboard/earnings — balance, ledger, CSV statement, payout requests / commission payments (C4). */
export default function OwnerEarnings() {
  const queryClient = useQueryClient();
  const [month, setMonth] = React.useState("");
  const [page, setPage] = React.useState(1);

  const summaryQuery = useQuery({ queryKey: ["earnings", "me"], queryFn: getMyEarnings });
  const ledgerQuery = useQuery({
    queryKey: ["earnings", "ledger", month, page],
    queryFn: () => getMyLedger({ month: month || undefined, page, limit: PAGE_SIZE }),
    placeholderData: (prev) => prev,
  });
  const payoutsQuery = useQuery({ queryKey: ["payouts", "me"], queryFn: () => getPayouts({ limit: 20 }) });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["earnings"] });
    queryClient.invalidateQueries({ queryKey: ["payouts"] });
  };

  const cancel = useMutation({
    mutationFn: (id: string) => cancelPayout(id),
    onSuccess: (res) => {
      toast.success(res.message);
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const summary = summaryQuery.data?.data;
  const ledger = ledgerQuery.data?.data;
  const payouts = payoutsQuery.data?.data.data ?? [];

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Earnings"
        description="Every confirmed payment, refund and payout in one ledger."
        action={
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="earnings-month" className="text-xs text-slate-500">
                Month
              </Label>
              <Input
                id="earnings-month"
                type="month"
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-44 rounded-xl"
              />
            </div>
            <StatementButton month={month} />
          </div>
        }
      />

      {summaryQuery.isError ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState message={errorMessage(summaryQuery.error)} onRetry={() => summaryQuery.refetch()} />
        </div>
      ) : !summary ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          <BalanceBanner summary={summary} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label={`Gross sales · ${summary.totals.sales_count}`} value={<Amount value={summary.totals.gross_sales} />} />
            <StatTile label={`Commission (${summary.commission_percent}%)`} value={<Amount value={summary.totals.commission} />} />
            <StatTile label="Refunds" value={<Amount value={summary.totals.refunds} />} tone={summary.totals.refunds ? "amber" : "slate"} />
            <StatTile label="Your net earnings" value={<Amount value={summary.totals.net_earnings} />} tone="emerald" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <PayoutRequestCard summary={summary} onDone={refresh} />
            <CommissionPaymentCard summary={summary} onDone={refresh} />
          </div>
        </>
      )}

      <ListCard>
        <header className="flex items-center gap-2 border-b border-slate-100 px-5 py-4 md:px-6">
          <BookOpenText size={18} className="text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Ledger</h2>
        </header>
        {ledgerQuery.isError ? (
          <ErrorState message={errorMessage(ledgerQuery.error)} onRetry={() => ledgerQuery.refetch()} />
        ) : (
          <ListBody isLoading={ledgerQuery.isLoading} isRefreshing={ledgerQuery.isFetching && !ledgerQuery.isLoading}>
            {ledger && ledger.data.length === 0 ? (
              <EmptyState icon={BookOpenText} title="No entries yet" description="Entries appear when a payment is confirmed." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left">
                  <caption className="sr-only">Ledger entries</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Date</th>
                      <th scope="col" className={thClass}>Type</th>
                      <th scope="col" className={thClass}>Description</th>
                      <th scope="col" className={`${thClass} text-right`}>Gross</th>
                      <th scope="col" className={`${thClass} text-right`}>Commission</th>
                      <th scope="col" className={`${thClass} text-right`}>Net</th>
                      <th scope="col" className={`${thLastClass} text-right`}>Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledgerQuery.isLoading && <TableSkeletonRows columns={7} rows={5} />}
                    {ledger?.data.map((e) => (
                      <tr key={e.id} className={rowClass}>
                        <td className="py-3.5 pl-6 pr-3"><When value={e.createdAt} /></td>
                        <td className="px-3 py-3.5"><StatusPill status={ENTRY_STATUS[e.type]} label={ENTRY_LABEL[e.type]} /></td>
                        <td className="px-3 py-3.5">
                          <p className="text-sm text-slate-800">{e.description ?? "—"}</p>
                          {e.receiver && (
                            <p className="text-xs text-slate-500">{e.receiver === "OWNER" ? "Paid to your QR" : "Paid to the platform"}</p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right text-sm tabular-nums text-slate-700">{e.gross ? e.gross.toLocaleString("en-US") : "—"}</td>
                        <td className="px-3 py-3.5 text-right text-sm tabular-nums text-slate-700">{e.commission ? e.commission.toLocaleString("en-US") : "—"}</td>
                        <td className="px-3 py-3.5 text-right text-sm tabular-nums text-slate-700">{e.net ? e.net.toLocaleString("en-US") : "—"}</td>
                        <td className="py-3.5 pl-3 pr-6 text-right"><SignedAmount value={e.balance_delta} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ListBody>
        )}
        {ledger && (
          <ListFooter
            page={page}
            limit={PAGE_SIZE}
            rowCount={ledger.data.length}
            total={ledger.meta.total}
            noun="entries"
            isLoading={ledgerQuery.isFetching}
            onPageChange={setPage}
          />
        )}
      </ListCard>

      <ListCard>
        <header className="flex items-center gap-2 border-b border-slate-100 px-5 py-4 md:px-6">
          <HandCoins size={18} className="text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Payouts & commission payments</h2>
        </header>
        {payoutsQuery.isError ? (
          <ErrorState message={errorMessage(payoutsQuery.error)} onRetry={() => payoutsQuery.refetch()} />
        ) : payouts.length === 0 && !payoutsQuery.isLoading ? (
          <EmptyState icon={HandCoins} title="Nothing yet" description="Payout requests and commission payments show up here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <caption className="sr-only">Payouts</caption>
              <thead className={theadClass}>
                <tr className={headRowClass}>
                  <th scope="col" className={thFirstClass}>Date</th>
                  <th scope="col" className={thClass}>Kind</th>
                  <th scope="col" className={`${thClass} text-right`}>Amount</th>
                  <th scope="col" className={thClass}>Method</th>
                  <th scope="col" className={thClass}>Reference</th>
                  <th scope="col" className={thClass}>Status</th>
                  <th scope="col" className={thLastClass}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payoutsQuery.isLoading && <TableSkeletonRows columns={7} rows={3} />}
                {payouts.map((p) => (
                  <tr key={p.id} className={rowClass}>
                    <td className="py-3.5 pl-6 pr-3"><When value={p.createdAt} /></td>
                    <td className="px-3 py-3.5 text-sm text-slate-800">{p.kind === "PAYOUT" ? "Payout to you" : "Commission you paid"}</td>
                    <td className="px-3 py-3.5 text-right"><Amount value={p.amount} /></td>
                    <td className="px-3 py-3.5 text-sm text-slate-700">{PAYOUT_METHOD_LABEL[p.method]}</td>
                    <td className="px-3 py-3.5 font-mono text-xs text-slate-600">{p.reference ?? "—"}</td>
                    <td className="px-3 py-3.5">
                      <StatusPill status={p.status === "REQUESTED" ? "PENDING" : p.status} label={p.status === "REQUESTED" ? "Waiting" : undefined} />
                      {p.reject_reason && <p className="mt-1 max-w-[220px] text-xs text-rose-600">{p.reject_reason}</p>}
                    </td>
                    <td className="py-3.5 pl-3 pr-6 text-right">
                      {p.status === "REQUESTED" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-lg text-slate-600"
                          disabled={cancel.isPending}
                          onClick={() => cancel.mutate(p.id)}
                        >
                          Cancel
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ListCard>
    </div>
  );
}

function BalanceBanner({ summary }: { summary: IEarningsSummary }) {
  const owed = summary.balance > 0;
  const owes = summary.balance < 0;
  return (
    <section
      aria-label="Balance"
      className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between md:p-6"
    >
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Balance</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
          {Math.abs(summary.balance).toLocaleString("en-US")} <span className="text-base font-medium text-slate-400">{summary.currency}</span>
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {owed && "The platform holds this for you. Request a payout below."}
          {owes && "Commission you owe the platform (customers paid your own QR)."}
          {!owed && !owes && "All settled."}
        </p>
      </div>
      <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 md:max-w-sm">
        <Info size={14} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
        <span>
          Payments are received by <strong>{summary.receiver_mode === "OWNER" ? "you (your QR)" : "the platform"}</strong>.{" "}
          {summary.receiver_mode === "OWNER"
            ? "Commission adds up as money you owe; pay it to the platform's QR and submit the TrxID."
            : "Your share adds up as your balance; the admin sends payouts with a TrxID."}
        </span>
      </div>
    </section>
  );
}

function PayoutRequestCard({ summary, onDone }: { summary: IEarningsSummary; onDone: () => void }) {
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState<PayoutMethod>("BKASH");
  const [details, setDetails] = React.useState("");
  const mutation = useMutation({
    mutationFn: () => requestPayout({ amount: Number(amount), method, account_details: details.trim() }),
    onSuccess: (res) => {
      toast.success(res.message);
      setAmount("");
      onDone();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const available = summary.available_for_payout;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!value || value <= 0) return toast.error("Enter an amount");
    if (value > available) return toast.error(`You can request at most ${available} ${summary.currency}`);
    if (details.trim().length < 3) return toast.error("Where should we send it?");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6" aria-labelledby="payout-heading">
      <div>
        <h2 id="payout-heading" className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <ArrowDownToLine size={18} className="text-primary" aria-hidden="true" /> Request a payout
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Available: <Amount value={available} />
          {summary.pending.payout > 0 && <span className="ml-1 text-xs">({summary.pending.payout.toLocaleString("en-US")} waiting)</span>}
        </p>
      </div>
      {available <= 0 ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Nothing to pay out right now.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="payout-amount">Amount</Label>
              <Input id="payout-amount" type="number" min={1} max={available} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="payout-method">Method</Label>
              <select id="payout-method" value={method} onChange={(e) => setMethod(e.target.value as PayoutMethod)} className={selectClass}>
                {PAYOUT_METHODS.filter((m) => m !== "CASH").map((m) => (
                  <option key={m} value={m}>{PAYOUT_METHOD_LABEL[m]}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payout-details">Send to</Label>
            <Input id="payout-details" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="bKash 01XXXXXXXXX / bank account" maxLength={300} className="h-10 rounded-xl" />
          </div>
          <Button type="submit" disabled={mutation.isPending} className="h-10 gap-2 rounded-xl">
            <Send size={16} aria-hidden="true" /> {mutation.isPending ? "Sending…" : "Request payout"}
          </Button>
        </>
      )}
    </form>
  );
}

function CommissionPaymentCard({ summary, onDone }: { summary: IEarningsSummary; onDone: () => void }) {
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState<PayoutMethod>("BKASH");
  const [reference, setReference] = React.useState("");
  const mutation = useMutation({
    mutationFn: () => submitCommissionPayment({ amount: Number(amount), method, reference: reference.trim() }),
    onSuccess: (res) => {
      toast.success(res.message);
      setAmount("");
      setReference("");
      onDone();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const due = summary.commission_due;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!value || value <= 0) return toast.error("Enter an amount");
    if (value > due) return toast.error(`You owe ${due} ${summary.currency}`);
    if (reference.trim().length < 4) return toast.error("Enter the TrxID");
    mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6" aria-labelledby="commission-heading">
      <div>
        <h2 id="commission-heading" className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <HandCoins size={18} className="text-primary" aria-hidden="true" /> Pay commission
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Due: <Amount value={due} />
          {summary.pending.commission > 0 && <span className="ml-1 text-xs">({summary.pending.commission.toLocaleString("en-US")} being checked)</span>}
        </p>
      </div>
      {due <= 0 ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">You owe no commission.</p>
      ) : (
        <>
          <p className="text-xs text-slate-500">Send the amount to the platform&apos;s bKash / Nagad / Rocket account, then enter the TrxID. The admin confirms it.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="commission-amount">Amount</Label>
              <Input id="commission-amount" type="number" min={1} max={due} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="commission-method">Method</Label>
              <select id="commission-method" value={method} onChange={(e) => setMethod(e.target.value as PayoutMethod)} className={selectClass}>
                {PAYOUT_METHODS.map((m) => (
                  <option key={m} value={m}>{PAYOUT_METHOD_LABEL[m]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="commission-ref">TrxID</Label>
              <Input id="commission-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} className="h-10 rounded-xl font-mono uppercase" />
            </div>
          </div>
          <Button type="submit" disabled={mutation.isPending} className="h-10 gap-2 rounded-xl">
            <Send size={16} aria-hidden="true" /> {mutation.isPending ? "Sending…" : "Submit payment"}
          </Button>
        </>
      )}
    </form>
  );
}
