/**
 * B4/B5/B8 insights + B7 risk flags for React Query — throws client-side with the backend message.
 * Raw, non-throwing versions live in "./insights.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import {
  acceptPriceAction,
  askInsightsAction,
  getForecastAction,
  getInsightsSummaryAction,
  getPricingAction,
  getRiskFlagsAction,
  ignorePriceAction,
  refreshPricingAction,
  reviewRiskFlagAction,
  runRiskScanAction,
  updatePricingSettingsAction,
} from "./insights.actions";

export const getInsightsSummary = (queryString?: string) => unwrap(getInsightsSummaryAction(queryString));
export const getForecast = (queryString?: string) => unwrap(getForecastAction(queryString));
export const askInsights = (question: string) => unwrap(askInsightsAction(question));
export const getPricing = (queryString?: string) => unwrap(getPricingAction(queryString));
export const refreshPricing = () => unwrap(refreshPricingAction());
export const acceptPrice = (id: string, note?: string) => unwrap(acceptPriceAction(id, note));
export const ignorePrice = (id: string, note?: string) => unwrap(ignorePriceAction(id, note));
export const updatePricingSettings = (eventId: string, payload: { max_change_percent?: number; base_price?: number | null }) =>
  unwrap(updatePricingSettingsAction(eventId, payload));
export const getRiskFlags = (queryString?: string) => unwrap(getRiskFlagsAction(queryString));
export const reviewRiskFlag = (id: string, action: "REVIEWED" | "DISMISSED" | "REOPEN", note?: string) => unwrap(reviewRiskFlagAction(id, action, note));
export const runRiskScan = () => unwrap(runRiskScanAction());
