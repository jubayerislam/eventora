"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getStatementCsv } from "@/components/services/ledger.service";
import type { LedgerEntryType } from "@/types/ledger.types";

/* Shared bits for the C4 earnings / payouts screens. */

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit", hour12: true });

export const When = ({ value }: { value: string }) => (
  <span className="block whitespace-nowrap leading-tight">
    <span className="block text-sm font-medium text-slate-900">{dateFmt.format(new Date(value))}</span>
    <span className="block text-xs text-slate-500">{timeFmt.format(new Date(value))}</span>
  </span>
);

/** Signed money: green for +, rose for −. */
export const SignedAmount = ({ value, className }: { value: number; className?: string }) => (
  <span
    className={cn(
      "whitespace-nowrap font-semibold tabular-nums",
      value > 0 ? "text-emerald-700" : value < 0 ? "text-rose-700" : "text-slate-500",
      className,
    )}
  >
    {value > 0 ? "+" : value < 0 ? "−" : ""}
    {Math.abs(value).toLocaleString("en-US")}
    <span className="ml-1 text-xs font-medium text-slate-400">BDT</span>
  </span>
);

export const ENTRY_STATUS: Record<LedgerEntryType, string> = {
  SALE: "CONFIRMED",
  REFUND: "REFUNDED",
  PAYOUT: "PAID",
  COMMISSION_PAYMENT: "COMPLETED",
  ADJUSTMENT: "PENDING",
};

/** "YYYY-MM" of now in Asia/Dhaka. */
export const currentMonth = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);

const saveCsv = (filename: string, csv: string) => {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

/** Downloads the monthly CSV statement (own, or an owner's for admins). */
export const StatementButton = ({ month, ownerId, className, label = "CSV statement" }: { month?: string; ownerId?: string; className?: string; label?: string }) => {
  const [pending, setPending] = React.useState(false);
  const download = async () => {
    setPending(true);
    try {
      const res = await getStatementCsv(month || undefined, ownerId);
      saveCsv(`statement-${month || "all"}.csv`, res.data);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  };
  return (
    <Button type="button" variant="outline" onClick={download} disabled={pending} className={cn("h-10 gap-2 rounded-xl", className)}>
      <Download size={16} aria-hidden="true" /> {pending ? "Preparing…" : label}
    </Button>
  );
};

export const selectClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";
