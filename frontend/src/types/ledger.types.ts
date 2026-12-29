/** C4 owner ledger & payouts. */
import type { PaymentReceiver } from "./payment.types";

export type LedgerEntryType = "SALE" | "REFUND" | "PAYOUT" | "COMMISSION_PAYMENT" | "ADJUSTMENT";
export type PayoutKind = "PAYOUT" | "COMMISSION";
export type PayoutStatus = "REQUESTED" | "PAID" | "REJECTED" | "CANCELLED";
export type PayoutMethod = "BKASH" | "NAGAD" | "ROCKET" | "BANK" | "CASH" | "OTHER";

export const PAYOUT_METHODS: PayoutMethod[] = ["BKASH", "NAGAD", "ROCKET", "BANK", "CASH", "OTHER"];
export const PAYOUT_METHOD_LABEL: Record<PayoutMethod, string> = {
  BKASH: "bKash",
  NAGAD: "Nagad",
  ROCKET: "Rocket",
  BANK: "Bank transfer",
  CASH: "Cash",
  OTHER: "Other",
};
export const ENTRY_LABEL: Record<LedgerEntryType, string> = {
  SALE: "Booking",
  REFUND: "Refund",
  PAYOUT: "Payout",
  COMMISSION_PAYMENT: "Commission paid",
  ADJUSTMENT: "Adjustment",
};

export interface IEarningsSummary {
  owner: { id: string; name: string; business_name: string | null };
  currency: string;
  commission_percent: number;
  receiver_mode: PaymentReceiver;
  /** > 0: the platform owes the owner · < 0: the owner owes commission */
  balance: number;
  available_for_payout: number;
  commission_due: number;
  pending: { payout: number; commission: number };
  totals: {
    sales_count: number;
    gross_sales: number;
    commission: number;
    net_earnings: number;
    refunds: number;
    payouts_received: number;
    commission_paid: number;
    adjustments: number;
  };
}

export interface ILedgerEntry {
  id: string;
  owner_id: string;
  type: LedgerEntryType;
  receiver: PaymentReceiver | null;
  booking_id: string | null;
  payout_id: string | null;
  gross: number;
  commission: number;
  net: number;
  balance_delta: number;
  commission_rate: number | null;
  description: string | null;
  createdAt: string;
  payout: { id: string; kind: PayoutKind; method: PayoutMethod; reference: string | null } | null;
}

export interface IPayout {
  id: string;
  owner_id: string;
  kind: PayoutKind;
  amount: number;
  method: PayoutMethod;
  account_details: string | null;
  reference: string | null;
  status: PayoutStatus;
  note: string | null;
  reject_reason: string | null;
  processed_at: string | null;
  createdAt: string;
  owner: { id: string; name: string; business_name: string | null; email: string; phone_number: string | null };
}

export interface IOwnerBalance {
  owner: { id: string; name: string; business_name: string | null; email: string };
  entries: number;
  balance: number;
  pending_payout: number;
  pending_commission: number;
  available_for_payout: number;
  commission_due: number;
}

export interface IPaged<T> {
  meta: { page: number; limit: number; total: number };
  data: T[];
}

export interface IRequestPayout {
  amount: number;
  method: PayoutMethod;
  account_details: string;
  note?: string;
}
export interface ICommissionPayment {
  amount: number;
  method: PayoutMethod;
  reference: string;
  note?: string;
}
export interface IAdminCreatePayout {
  owner_id: string;
  kind: PayoutKind;
  amount: number;
  method: PayoutMethod;
  reference: string;
  account_details?: string;
  note?: string;
}
