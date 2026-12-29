"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type {
  IAiLogList,
  ICancelFromAlertResult,
  IEventSafety,
  IRunResult,
  ISeaToday,
  ISafetyAlertList,
  ISetSignalResult,
  IUpdateWeatherSettings,
  IWeatherSettings,
} from "@/types/weather.types";

const enc = encodeURIComponent;

// ---- admin ----
export async function getWeatherSettingsAction(): Promise<ApiResult<IWeatherSettings>> {
  return safeRequest(() => httpClient.get<IWeatherSettings>("/weather/settings"), "Failed to load the sea-safety settings");
}

export async function updateWeatherSettingsAction(payload: IUpdateWeatherSettings): Promise<ApiResult<IWeatherSettings>> {
  return safeRequest(() => httpClient.patch<IWeatherSettings>("/weather/settings", payload), "Failed to save the sea-safety settings");
}

export async function setPortSignalAction(level: number, note?: string): Promise<ApiResult<ISetSignalResult>> {
  return safeRequest(() => httpClient.patch<ISetSignalResult>("/weather/signal", { level, ...(note ? { note } : {}) }), "Failed to set the port signal");
}

export async function refreshWeatherAction(): Promise<ApiResult<IRunResult>> {
  return safeRequest(() => httpClient.post<IRunResult>("/weather/refresh", {}), "Failed to refresh the forecast");
}

export async function getAiLogsAction(queryString = ""): Promise<ApiResult<IAiLogList>> {
  return safeRequest(() => httpClient.get<IAiLogList>(`/weather/logs${queryString ? `?${queryString}` : ""}`), "Failed to load the AI activity");
}

// ---- owner / admin ----
export async function getSafetyAlertsAction(queryString = ""): Promise<ApiResult<ISafetyAlertList>> {
  return safeRequest(() => httpClient.get<ISafetyAlertList>(`/weather/alerts${queryString ? `?${queryString}` : ""}`), "Failed to load the sea-safety alerts");
}

export async function cancelSlotFromAlertAction(alertId: string, note?: string): Promise<ApiResult<ICancelFromAlertResult>> {
  if (!alertId) return { success: false, message: "Alert id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.post<ICancelFromAlertResult>(`/weather/alerts/${enc(alertId)}/cancel`, note ? { note } : {}),
    "Failed to cancel the slot",
  );
}

export async function ignoreAlertAction(alertId: string, note?: string): Promise<ApiResult<{ id: string; status: string }>> {
  if (!alertId) return { success: false, message: "Alert id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.post<{ id: string; status: string }>(`/weather/alerts/${enc(alertId)}/ignore`, note ? { note } : {}),
    "Failed to save your decision",
  );
}

// ---- public ----
export async function getSeaTodayAction(place: string): Promise<ApiResult<ISeaToday>> {
  return safeRequest(() => httpClient.get<ISeaToday>(`/weather/today?place=${enc(place)}`), "Failed to load sea conditions");
}

export async function getEventSafetyAction(eventId: string): Promise<ApiResult<IEventSafety>> {
  if (!eventId) return { success: false, message: "Event id is required", statusCode: 404 };
  return safeRequest(() => httpClient.get<IEventSafety>(`/weather/event/${enc(eventId)}`), "Failed to load sea conditions");
}
