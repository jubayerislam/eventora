/**
 * B2 sea-safety API for React Query — throws client-side with the backend message.
 * Raw, non-throwing versions live in "./weather.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import type { IUpdateWeatherSettings } from "@/types/weather.types";
import {
  cancelSlotFromAlertAction,
  getAiLogsAction,
  getEventSafetyAction,
  getSeaTodayAction,
  getSafetyAlertsAction,
  getWeatherSettingsAction,
  ignoreAlertAction,
  refreshWeatherAction,
  setPortSignalAction,
  updateWeatherSettingsAction,
} from "./weather.actions";

export const getWeatherSettings = () => unwrap(getWeatherSettingsAction());
export const updateWeatherSettings = (payload: IUpdateWeatherSettings) => unwrap(updateWeatherSettingsAction(payload));
export const setPortSignal = (level: number, note?: string) => unwrap(setPortSignalAction(level, note));
export const refreshWeather = () => unwrap(refreshWeatherAction());
export const getAiLogs = (queryString?: string) => unwrap(getAiLogsAction(queryString));
export const getSafetyAlerts = (queryString?: string) => unwrap(getSafetyAlertsAction(queryString));
export const cancelSlotFromAlert = (alertId: string, note?: string) => unwrap(cancelSlotFromAlertAction(alertId, note));
export const ignoreAlert = (alertId: string, note?: string) => unwrap(ignoreAlertAction(alertId, note));
export const getEventSafety = (eventId: string) => unwrap(getEventSafetyAction(eventId));

export const getSeaToday = (place: string) => unwrap(getSeaTodayAction(place));
