"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { INotificationList, IUnreadCount } from "@/types/notification.types";

export async function getNotificationsAction(queryString = ""): Promise<ApiResult<INotificationList>> {
  return safeRequest(
    () => httpClient.get<INotificationList>(`/notifications${queryString ? `?${queryString}` : ""}`),
    "Failed to load notifications",
  );
}

export async function getUnreadCountAction(): Promise<ApiResult<IUnreadCount>> {
  return safeRequest(() => httpClient.get<IUnreadCount>("/notifications/unread-count"), "Failed to load notifications");
}

export async function markNotificationReadAction(id: string): Promise<ApiResult<IUnreadCount>> {
  if (!id) return { success: false, message: "Notification id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.patch<IUnreadCount>(`/notifications/${encodeURIComponent(id)}/read`, {}),
    "Failed to mark the notification as read",
  );
}

export async function markAllNotificationsReadAction(): Promise<ApiResult<{ marked: number; unread: number }>> {
  return safeRequest(
    () => httpClient.patch<{ marked: number; unread: number }>("/notifications/read-all", {}),
    "Failed to mark notifications as read",
  );
}
