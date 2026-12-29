"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type {
  IForecast,
  IInsightsAnswer,
  IInsightsSummary,
  IPriceDecisionResult,
  IPricingOverview,
  IRiskFlag,
  IRiskFlagList,
  IRiskScanResult,
} from "@/types/insights.types";

const enc = encodeURIComponent;
const qs = (queryString?: string) => (queryString ? `?${queryString}` : "");

// ---- B8 / B5 (owner: own data, admin: ?owner_id= or the platform) ----
export async function getInsightsSummaryAction(queryString = ""): Promise<ApiResult<IInsightsSummary>> {
  return safeRequest(() => httpClient.get<IInsightsSummary>(`/insights/summary${qs(queryString)}`), "Failed to load your insights");
}

export async function getForecastAction(queryString = ""): Promise<ApiResult<IForecast>> {
  return safeRequest(() => httpClient.get<IForecast>(`/insights/forecast${qs(queryString)}`), "Failed to load the demand forecast");
}

export async function askInsightsAction(question: string): Promise<ApiResult<IInsightsAnswer>> {
  return safeRequest(() => httpClient.post<IInsightsAnswer>("/insights/ask", { question }), "Failed to answer the question");
}

// ---- B4 ----
export async function getPricingAction(queryString = ""): Promise<ApiResult<IPricingOverview>> {
  return safeRequest(() => httpClient.get<IPricingOverview>(`/insights/pricing${qs(queryString)}`), "Failed to load the price suggestions");
}

export async function refreshPricingAction(): Promise<ApiResult<IPricingOverview>> {
  return safeRequest(() => httpClient.post<IPricingOverview>("/insights/pricing/refresh", {}), "Failed to recalculate the price suggestions");
}

export async function acceptPriceAction(id: string, note?: string): Promise<ApiResult<IPriceDecisionResult>> {
  if (!id) return { success: false, message: "Suggestion id is required", statusCode: 404 };
  return safeRequest(() => httpClient.post<IPriceDecisionResult>(`/insights/pricing/${enc(id)}/accept`, note ? { note } : {}), "Failed to apply the price");
}

export async function ignorePriceAction(id: string, note?: string): Promise<ApiResult<IPriceDecisionResult>> {
  if (!id) return { success: false, message: "Suggestion id is required", statusCode: 404 };
  return safeRequest(() => httpClient.post<IPriceDecisionResult>(`/insights/pricing/${enc(id)}/ignore`, note ? { note } : {}), "Failed to save your decision");
}

export async function updatePricingSettingsAction(
  eventId: string,
  payload: { max_change_percent?: number; base_price?: number | null },
): Promise<ApiResult<unknown>> {
  if (!eventId) return { success: false, message: "Event id is required", statusCode: 404 };
  return safeRequest(() => httpClient.patch<unknown>(`/insights/pricing/settings/${enc(eventId)}`, payload), "Failed to save the price limits");
}

// ---- B7 (admin) ----
export async function getRiskFlagsAction(queryString = ""): Promise<ApiResult<IRiskFlagList>> {
  return safeRequest(() => httpClient.get<IRiskFlagList>(`/risk/flags${qs(queryString)}`), "Failed to load the risk flags");
}

export async function reviewRiskFlagAction(id: string, action: "REVIEWED" | "DISMISSED" | "REOPEN", note?: string): Promise<ApiResult<IRiskFlag>> {
  if (!id) return { success: false, message: "Flag id is required", statusCode: 404 };
  return safeRequest(() => httpClient.post<IRiskFlag>(`/risk/flags/${enc(id)}/review`, { action, ...(note ? { note } : {}) }), "Failed to update the flag");
}

export async function runRiskScanAction(): Promise<ApiResult<IRiskScanResult>> {
  return safeRequest(() => httpClient.post<IRiskScanResult>("/risk/scan", {}), "Failed to run the checks");
}
