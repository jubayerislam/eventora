/**
 * A5 notifications API for React Query — throws client-side with the backend message.
 * Raw, non-throwing versions live in "./notification.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import {
  getNotificationsAction,
  getUnreadCountAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "./notification.actions";

export const getNotifications = (queryString?: string) => unwrap(getNotificationsAction(queryString));
export const getUnreadCount = () => unwrap(getUnreadCountAction());
export const markNotificationRead = (id: string) => unwrap(markNotificationReadAction(id));
export const markAllNotificationsRead = () => unwrap(markAllNotificationsReadAction());
