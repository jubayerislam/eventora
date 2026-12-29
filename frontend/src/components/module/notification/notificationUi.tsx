import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  CheckCircle2,
  Clock,
  MessageSquareWarning,
  ReceiptText,
  Undo2,
  XCircle,
} from "lucide-react";

/** Icon + colour per notification type (unknown types fall back to a bell). */
export const NOTIFICATION_STYLE: Record<string, { icon: LucideIcon; className: string }> = {
  BOOKING_CONFIRMED: { icon: CalendarCheck, className: "bg-emerald-50 text-emerald-600" },
  NEW_BOOKING: { icon: CalendarCheck, className: "bg-sky-50 text-sky-600" },
  PAYMENT_VERIFIED: { icon: CheckCircle2, className: "bg-emerald-50 text-emerald-600" },
  PAYMENT_REJECTED: { icon: XCircle, className: "bg-rose-50 text-rose-600" },
  BOOKING_CANCELLED: { icon: CalendarX, className: "bg-rose-50 text-rose-600" },
  SLOT_CANCELLED: { icon: CalendarX, className: "bg-orange-50 text-orange-600" },
  REFUND_DONE: { icon: Undo2, className: "bg-indigo-50 text-indigo-600" },
  BOOKING_REMINDER: { icon: CalendarClock, className: "bg-amber-50 text-amber-600" },
  EVENT_PENDING: { icon: Clock, className: "bg-amber-50 text-amber-600" },
  EVENT_APPROVED: { icon: CheckCircle2, className: "bg-emerald-50 text-emerald-600" },
  EVENT_REJECTED: { icon: XCircle, className: "bg-rose-50 text-rose-600" },
  REVIEW_FLAGGED: { icon: MessageSquareWarning, className: "bg-rose-50 text-rose-600" },
  SAFETY_ALERT: { icon: AlertTriangle, className: "bg-orange-50 text-orange-600" },
  PAYMENT_SUBMITTED: { icon: ReceiptText, className: "bg-sky-50 text-sky-600" },
};
export const DEFAULT_NOTIFICATION_STYLE = { icon: Bell, className: "bg-slate-100 text-slate-600" };

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "5 minutes ago", "yesterday", ... */
export const timeAgo = (iso: string, now = Date.now()) => {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
};

/** Only same-site paths are followed (links are created by the server, this is defence in depth). */
export const safeLink = (link: string | null | undefined) => (link && link.startsWith("/") && !link.startsWith("//") ? link : null);
