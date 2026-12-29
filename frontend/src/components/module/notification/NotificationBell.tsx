"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getNotifications,
  getUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/components/services/notification.service";
import { ROLE_HOME } from "@/constants/role.type";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/auth.types";
import type { INotification } from "@/types/notification.types";
import { DEFAULT_NOTIFICATION_STYLE, NOTIFICATION_STYLE, safeLink, timeAgo } from "./notificationUi";

const POLL_MS = 60_000;

/** A5: bell icon with the unread count in the dashboard header; the dropdown shows the latest notifications. */
export function NotificationBell({ role }: { role: UserRole }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: countRes } = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: getUnreadCount,
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const unread = countRes?.data?.unread ?? 0;

  const { data: listRes, isLoading, refetch } = useQuery({
    queryKey: ["notifications", "latest"],
    queryFn: () => getNotifications("limit=8"),
    enabled: false,
  });
  const items: INotification[] = listRes?.data?.data ?? [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const markOne = useMutation({ mutationFn: markNotificationRead, onSuccess: invalidate });
  const markAll = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: invalidate });

  const open = (n: INotification) => {
    if (!n.read_at) markOne.mutate(n.id);
    const link = safeLink(n.link);
    if (link) router.push(link);
  };

  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <DropdownMenu onOpenChange={(isOpen) => isOpen && void refetch()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-10 w-10 rounded-full" aria-label={label}>
          <Bell className="h-5 w-5 text-slate-600" aria-hidden="true" />
          {unread > 0 && (
            <span
              className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white tabular-nums"
              aria-hidden="true"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[360px] max-w-[calc(100vw-1rem)] p-0">
        <div className="flex items-center justify-between px-4 py-3">
          <DropdownMenuLabel className="p-0 text-sm font-semibold text-slate-900">Notifications</DropdownMenuLabel>
          <button
            type="button"
            onClick={() => markAll.mutate()}
            disabled={unread === 0 || markAll.isPending}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary/5 disabled:pointer-events-none disabled:opacity-40"
          >
            <CheckCheck size={14} aria-hidden="true" /> Mark all read
          </button>
        </div>
        <DropdownMenuSeparator className="m-0" />
        <ul className="max-h-[380px] overflow-y-auto" aria-busy={isLoading}>
          {isLoading && (
            <li className="flex items-center justify-center py-10 text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading" />
            </li>
          )}
          {!isLoading && items.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-slate-500">You&apos;re all caught up.</li>
          )}
          {items.map((n) => {
            const style = NOTIFICATION_STYLE[n.type] ?? DEFAULT_NOTIFICATION_STYLE;
            const Icon = style.icon;
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => open(n)}
                  className={cn(
                    "flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none",
                    !n.read_at && "bg-sky-50/40",
                  )}
                >
                  <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full", style.className)}>
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className={cn("text-sm text-slate-900", !n.read_at && "font-semibold")}>{n.title}</span>
                      {!n.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sky-500" aria-label="Unread" />}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{n.body}</span>
                    <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <DropdownMenuSeparator className="m-0" />
        <Link
          href={`${ROLE_HOME[role]}/notifications`}
          className="block px-4 py-2.5 text-center text-sm font-medium text-primary hover:bg-slate-50"
        >
          View all notifications
        </Link>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
