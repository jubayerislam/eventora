"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import { toApiError } from "@/lib/api/errors";
import type { ApiResult } from "@/types/api.types";
import type {
  IAdminCreatePayout,
  ICommissionPayment,
  IEarningsSummary,
  ILedgerEntry,
  IOwnerBalance,
  IPaged,
  IPayout,
  IRequestPayout,
  PayoutKind,
  PayoutStatus,
} from "@/types/ledger.types";

const enc = encodeURIComponent;
const qs = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") search.set(k, String(v));
  const s = search.toString();
  return s ? `?${s}` : "";
};

// ---- owner ----
export async function getMyEarningsAction(): Promise<ApiResult<IEarningsSummary>> {
  return safeRequest(() => httpClient.get<IEarningsSummary>("/earnings/me"), "Failed to load your earnings");
}

export async function getMyLedgerAction(params: { month?: string; page?: number; limit?: number }): Promise<ApiResult<IPaged<ILedgerEntry>>> {
  return safeRequest(() => httpClient.get<IPaged<ILedgerEntry>>(`/earnings/me/entries${qs(params)}`), "Failed to load the ledger");
}

/** CSV statement (raw text, not the usual JSON envelope). */
export async function getStatementCsvAction(month?: string, ownerId?: string): Promise<ApiResult<string>> {
  try {
    const path = ownerId ? `/earnings/owners/${enc(ownerId)}/statement` : "/earnings/me/statement";
    const csv = (await httpClient.get<string>(`${path}${qs({ month })}`)) as unknown;
    if (typeof csv !== "string") return { success: false, message: "Unexpected statement format" };
    return { success: true, message: "Statement ready", data: csv };
  } catch (error) {
    return toApiError(error, "Failed to download the statement");
  }
}

export async function requestPayoutAction(payload: IRequestPayout): Promise<ApiResult<IPayout>> {
  return safeRequest(() => httpClient.post<IPayout>("/payouts/request", payload), "Failed to request the payout");
}

export async function submitCommissionPaymentAction(payload: ICommissionPayment): Promise<ApiResult<IPayout>> {
  return safeRequest(() => httpClient.post<IPayout>("/payouts/commission", payload), "Failed to submit the payment");
}

export async function cancelPayoutAction(id: string): Promise<ApiResult<IPayout>> {
  return safeRequest(() => httpClient.patch<IPayout>(`/payouts/${enc(id)}/cancel`, {}), "Failed to cancel the request");
}

// ---- owner + admin ----
export async function getPayoutsAction(params: {
  status?: PayoutStatus;
  kind?: PayoutKind;
  owner_id?: string;
  page?: number;
  limit?: number;
}): Promise<ApiResult<IPaged<IPayout>>> {
  return safeRequest(() => httpClient.get<IPaged<IPayout>>(`/payouts${qs(params)}`), "Failed to load payouts");
}

// ---- admin ----
export async function getOwnerBalancesAction(): Promise<ApiResult<IOwnerBalance[]>> {
  return safeRequest(() => httpClient.get<IOwnerBalance[]>("/earnings/owners"), "Failed to load owner balances");
}

export async function markPayoutPaidAction(id: string, reference?: string, note?: string): Promise<ApiResult<IPayout>> {
  return safeRequest(
    () => httpClient.patch<IPayout>(`/payouts/${enc(id)}/paid`, { ...(reference ? { reference } : {}), ...(note ? { note } : {}) }),
    "Failed to mark the payout as paid",
  );
}

export async function rejectPayoutAction(id: string, reason: string): Promise<ApiResult<IPayout>> {
  return safeRequest(() => httpClient.patch<IPayout>(`/payouts/${enc(id)}/reject`, { reason }), "Failed to reject the request");
}

export async function createPaidPayoutAction(payload: IAdminCreatePayout): Promise<ApiResult<IPayout>> {
  return safeRequest(() => httpClient.post<IPayout>("/payouts", payload), "Failed to record the payout");
}

export async function syncLedgerAction(): Promise<ApiResult<{ bookings: number; entries_created: number }>> {
  return safeRequest(() => httpClient.post<{ bookings: number; entries_created: number }>("/earnings/sync", {}), "Failed to synchronise the ledger");
}
