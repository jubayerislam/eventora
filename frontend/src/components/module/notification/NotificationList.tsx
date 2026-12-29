"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  ListFooter,
  ListPageHeader,
  MobileSkeletonItems,
  StatusTabs,
} from "@/components/DashboardCommonFile/listUI";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import { getNotifications, markAllNotificationsRead, markNotificationRead } from "@/components/services/notification.service";
import { cn } from "@/lib/utils";
import type { INotification } from "@/types/notification.types";
import { DEFAULT_NOTIFICATION_STYLE, NOTIFICATION_STYLE, safeLink, timeAgo } from "./notificationUi";

const LIMIT = 15;
const TABS = [
  { value: "ALL", label: "All" },
  { value: "UNREAD", label: "Unread" },
] as const;

/** A5: full notification list (all roles). */
export default function NotificationList() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<string>("ALL");
  const [page, setPage] = useState(1);

  const queryString = `page=${page}&limit=${LIMIT}${tab === "UNREAD" ? "&unread=true" : ""}`;
  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["notifications", "list", queryString],
    queryFn: () => getNotifications(queryString),
    placeholderData: keepPreviousData,
  });
  const items: INotification[] = data?.data?.data ?? [];
  const meta = data?.data?.meta;
  const total = meta?.total ?? 0;
  const unread = meta?.unread ?? 0;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const markOne = useMutation({ mutationFn: markNotificationRead, onSuccess: invalidate });
  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: (res) => {
      toast.success(res.message || "All notifications marked as read");
      return invalidate();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Failed to mark notifications as read"),
  });

  const open = (n: INotification) => {
    if (!n.read_at) markOne.mutate(n.id);
    const link = safeLink(n.link);
    if (link) router.push(link);
  };

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Notifications"
        total={total}
        description="Booking, payment, refund and approval updates for your account."
        action={
          <Button
            variant="outline"
            className="rounded-xl"
            disabled={unread === 0 || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            <CheckCheck className="mr-1.5 h-4 w-4" aria-hidden="true" /> Mark all read
            {unread > 0 && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs tabular-nums">{unread}</span>}
          </Button>
        }
      />

      <ListCard>
        <StatusTabs
          tabs={TABS}
          value={tab}
          label="Filter notifications"
          onChange={(value) => {
            setTab(value);
            setPage(1);
          }}
        />
        <ListBody isLoading={isLoading} isRefreshing={!isLoading && isFetching}>
          {isError ? (
            <ErrorState message={error instanceof Error ? error.message : "We couldn't load notifications."} onRetry={() => refetch()} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {isLoading && <MobileSkeletonItems />}
              {items.map((n) => {
                const style = NOTIFICATION_STYLE[n.type] ?? DEFAULT_NOTIFICATION_STYLE;
                const Icon = style.icon;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => open(n)}
                      className={cn(
                        "flex w-full gap-4 px-4 py-4 text-left transition-colors hover:bg-slate-50/70 focus-visible:bg-slate-50 focus-visible:outline-none md:px-6",
                        !n.read_at && "bg-sky-50/40",
                      )}
                    >
                      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", style.className)}>
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2">
                          <span className={cn("text-sm text-slate-900", !n.read_at && "font-semibold")}>{n.title}</span>
                          {!n.read_at && (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-700">New</span>
                          )}
                        </span>
                        <span className="mt-1 block text-sm text-slate-600">{n.body}</span>
                        <span className="mt-1 block text-xs text-slate-400" title={formatDhakaDate(n.createdAt)}>
                          {timeAgo(n.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {!isLoading && !isError && items.length === 0 && (
            <EmptyState
              icon={Bell}
              title={tab === "UNREAD" ? "No unread notifications" : "No notifications yet"}
              description="Updates about your bookings, payments and events will appear here."
            />
          )}
        </ListBody>
        {!isError && (
          <ListFooter
            page={page}
            limit={meta?.limit ?? LIMIT}
            rowCount={items.length}
            total={total}
            noun="notifications"
            isLoading={isFetching}
            onPageChange={setPage}
          />
        )}
      </ListCard>
    </div>
  );
}
