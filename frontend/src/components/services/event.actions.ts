"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { EventStatus, IEvent, IEventsListData } from "@/types/event.types";

/** Public event catalogue. */
export async function getPublicEventsAction(queryString?: string): Promise<ApiResult<IEventsListData>> {
  return safeRequest(
    () => httpClient.get<IEventsListData>(queryString ? `/event?${queryString}` : "/event"),
    "Failed to load events",
  );
}

/** Single public event (approved + active only). */
export async function getEventByIdAction(id: string): Promise<ApiResult<IEvent>> {
  if (!id) return { success: false, message: "Event id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.get<IEvent>(`/event/${encodeURIComponent(id)}`),
    "Failed to load event details",
  );
}

/** Single event for owner/admin dashboards (any status; owner must own it). */
export async function getOwnerEventByIdAction(id: string): Promise<ApiResult<IEvent>> {
  if (!id) return { success: false, message: "Event id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.get<IEvent>(`/event/auth/${encodeURIComponent(id)}`),
    "Failed to load event details",
  );
}

/** Events visible to the logged-in owner / admin. */
export async function getOwnerEventsAction(queryString?: string): Promise<ApiResult<IEventsListData>> {
  return safeRequest(
    () => httpClient.get<IEventsListData>(queryString ? `/event/auth?${queryString}` : "/event/auth"),
    "Failed to load events",
  );
}

/** Toggle visibility, or set it explicitly when `isActive` is given. */
export async function updateActiveStatusAction(id: string, isActive?: boolean): Promise<ApiResult<IEvent>> {
  return safeRequest(
    () =>
      httpClient.patch<IEvent>(
        `/event/${encodeURIComponent(id)}/active-status`,
        typeof isActive === "boolean" ? { isActive } : {},
      ),
    "Failed to update event visibility",
  );
}

export async function updateEventStatusAction(id: string, status: EventStatus): Promise<ApiResult<IEvent>> {
  return safeRequest(
    () => httpClient.patch<IEvent>(`/event/${encodeURIComponent(id)}/status`, { status }),
    "Failed to update event status",
  );
}

export async function createEventAction(data: FormData): Promise<ApiResult<IEvent>> {
  return safeRequest(
    () =>
      httpClient.post<IEvent>("/event", data, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    "Failed to create event. Please try again.",
  );
}

export async function updateEventAction(id: string, data: FormData): Promise<ApiResult<IEvent>> {
  return safeRequest(
    () =>
      httpClient.patch<IEvent>(`/event/${encodeURIComponent(id)}`, data, {
        headers: { "Content-Type": "multipart/form-data" },
      }),
    "Failed to update event. Please try again.",
  );
}
