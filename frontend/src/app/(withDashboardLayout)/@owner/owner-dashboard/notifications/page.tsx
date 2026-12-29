import type { Metadata } from "next";
import NotificationList from "@/components/module/notification/NotificationList";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

export default function NotificationsPage() {
  return <NotificationList />;
}
