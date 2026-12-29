"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { CalendarRange, ChevronRight, MapPin, Star } from "lucide-react";
import { getOwnerEvents } from "@/components/services/event.service";
import { useServerManagedDataTable } from "@/hooks/useServerManagedDataTable";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Amount,
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  ListFooter,
  ListPageHeader,
  ListToolbar,
  MobileSkeletonItems,
  SearchField,
  SortSelect,
  StatusPill,
  StatusTabs,
  TableSkeletonRows,
  headRowClass,
  rowClass,
  sortValueFrom,
  thClass,
  thFirstClass,
  thLastClass,
  theadClass,
  viewLinkClass,
} from "@/components/DashboardCommonFile/listUI";
import type { IEvent } from "@/types/event.types";
import { formatSlotShort } from "@/lib/slotTime";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const PLACEHOLDER_IMAGE = "/placeholder.svg";

const EVENT_ALLOWED_QUERY_KEYS = new Set(["page", "limit", "sortBy", "sortOrder", "searchTerm", "status"]);

const STATUS_TABS = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
] as const;

/** Sort fields must match the server whitelist (EVENT_SORT_FIELDS). */
const SORT_OPTIONS = [
  { value: "default", label: "Newest first" },
  { value: "createdAt:asc", label: "Oldest first" },
  { value: "title:asc", label: "Title: A to Z" },
  { value: "per_person_price:desc", label: "Price: high to low" },
  { value: "per_person_price:asc", label: "Price: low to high" },
  { value: "average_rating:desc", label: "Top rated" },
  { value: "capacity:desc", label: "Seats per slot: most" },
  { value: "capacity:desc", label: "Largest capacity" },
] as const;

interface EventDashboardProps {
  basePath: string;
  title?: string;
  description?: string;
}

const getSanitizedEventQueryString = (queryString: string) => {
  const currentParams = new URLSearchParams(queryString);
  const sanitizedParams = new URLSearchParams();
  currentParams.forEach((value, key) => {
    if (!EVENT_ALLOWED_QUERY_KEYS.has(key)) return;
    const normalizedValue = value.trim();
    if (!normalizedValue || (key === "status" && normalizedValue === "ALL")) return;
    sanitizedParams.set(key, normalizedValue);
  });
  return sanitizedParams.toString();
};

const EventThumb = ({ event, size }: { event: IEvent; size: "sm" | "md" }) => (
  <div
    className={cn(
      "relative shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100",
      size === "md" ? "h-11 w-14" : "h-10 w-10",
    )}
  >
    <Image
      src={event.images?.[0] || PLACEHOLDER_IMAGE}
      alt=""
      fill
      sizes="56px"
      className="object-cover"
    />
  </div>
);

/** Upcoming availability over all future open slots of the event. */
const UpcomingCell = ({ event }: { event: IEvent }) => {
  const slots = event.upcoming_slots ?? 0;
  const seats = event.upcoming_remaining_seats ?? event.remaining_seats;
  return (
    <div className="ml-auto text-right">
      <p className="text-sm tabular-nums text-slate-700">
        <span className="font-semibold text-slate-900">{seats.toLocaleString("en-US")}</span>
        <span className="text-slate-400"> seats · {slots} slot{slots === 1 ? "" : "s"}</span>
      </p>
      <p className={cn("text-xs", event.next_slot_at ? "text-slate-500" : "text-amber-700")}>
        {event.next_slot_at ? `Next ${formatSlotShort(event.next_slot_at)}` : "No upcoming dates"}
      </p>
    </div>
  );
};

const RatingCell = ({ average, count }: { average?: number; count?: number }) => {
  if (!count) return <span className="text-xs font-medium text-slate-400">New</span>;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm tabular-nums">
      <Star size={14} className="fill-amber-400 text-amber-400" aria-hidden="true" />
      <span className="font-semibold text-slate-900">{(average ?? 0).toFixed(1)}</span>
      <span className="text-xs text-slate-400">({count})</span>
    </span>
  );
};

const EventDashboard = ({
  basePath,
  title = "All Events",
  description = "Review, approve and manage events from all owners.",
}: EventDashboardProps) => {
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get("searchTerm") || "");

  const {
    queryStringFromUrl,
    optimisticPaginationState,
    optimisticSortingState,
    isRouteRefreshPending,
    updateParams,
    handlePaginationChange,
    handleSortingChange,
  } = useServerManagedDataTable({ searchParams, defaultPage: DEFAULT_PAGE, defaultLimit: DEFAULT_LIMIT });

  const queryString = useMemo(() => getSanitizedEventQueryString(queryStringFromUrl), [queryStringFromUrl]);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["owner-events", queryString],
    queryFn: () => getOwnerEvents(queryString),
    placeholderData: keepPreviousData,
  });

  const events: IEvent[] = Array.isArray(data?.data?.data) ? data.data.data : [];
  const meta = data?.data?.meta;
  const total = meta?.total ?? 0;
  const limit = meta?.limit || DEFAULT_LIMIT;
  const page = optimisticPaginationState.pageIndex + 1;
  const isRefreshing = !isLoading && (isFetching || isRouteRefreshPending);

  const currentStatus = searchParams.get("status") || "ALL";
  const sortValue = sortValueFrom(optimisticSortingState);
  const hasActiveFilters = Boolean(searchParams.get("searchTerm") || searchParams.get("status") || searchParams.get("sortBy"));

  const handleSearch = () => updateParams({ searchTerm: searchInput.trim() || undefined });
  const handleStatusChange = (value: string) => updateParams({ status: value === "ALL" ? undefined : value });
  const handleSortChange = (value: string) => {
    if (value === "default") {
      handleSortingChange([]);
      return;
    }
    const [sortBy, sortOrder] = value.split(":");
    handleSortingChange([{ id: sortBy, desc: sortOrder === "desc" }]);
  };
  const clearAll = () => {
    setSearchInput("");
    updateParams({ searchTerm: undefined, status: undefined, sortBy: undefined, sortOrder: undefined });
  };

  const ownerLabel = (event: IEvent) => event.owner?.business_name || event.owner?.name;

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader title={title} total={total} description={description} />

      <ListCard>
        <StatusTabs tabs={STATUS_TABS} value={currentStatus} onChange={handleStatusChange} />

        <ListToolbar>
          <SearchField
            id="event-dashboard-search"
            label="Search events"
            placeholder="Search by title or location"
            value={searchInput}
            onChange={setSearchInput}
            onSubmit={handleSearch}
          />
          <SortSelect
            id="event-dashboard-sort"
            value={sortValue}
            options={SORT_OPTIONS}
            onChange={handleSortChange}
            showReset={hasActiveFilters}
            onReset={clearAll}
          />
        </ListToolbar>

        <ListBody isLoading={isLoading} isRefreshing={isRefreshing}>
          {isError ? (
            <ErrorState message="We couldn't load events." onRetry={() => refetch()} />
          ) : (
            <>
              {/* Mobile list */}
              <ul className="divide-y divide-slate-100 md:hidden">
                {isLoading ? (
                  <MobileSkeletonItems />
                ) : (
                  events.map((event) => (
                    <li key={event.id}>
                      <Link
                        href={`${basePath}/${event.id}`}
                        className="flex items-start gap-3 p-4 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                      >
                        <EventThumb event={event} size="sm" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <p className="line-clamp-1 font-medium text-slate-900">{event.title}</p>
                            <Amount value={event.per_person_price} className="text-sm" />
                          </div>
                          <p className="truncate text-xs text-slate-500">
                            {event.location || "No location"}
                            {ownerLabel(event) && ` · ${ownerLabel(event)}`}
                          </p>
                          <p className="text-xs tabular-nums text-slate-500">
                            {event.upcoming_remaining_seats ?? event.remaining_seats} seats · {event.upcoming_slots ?? 0} slots
                            {event.next_slot_at ? ` · Next ${formatSlotShort(event.next_slot_at)}` : ""}
                          </p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <StatusPill status={event.status} />
                            <StatusPill status={event.isActive ? "ACTIVE" : "INACTIVE"} />
                          </div>
                        </div>
                        <ChevronRight size={16} className="mt-1 shrink-0 text-slate-300" aria-hidden="true" />
                      </Link>
                    </li>
                  ))
                )}
              </ul>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1040px] text-left">
                  <caption className="sr-only">{title}</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Event</th>
                      <th scope="col" className={thClass}>Owner</th>
                      <th scope="col" className={`${thClass} text-right`}>Price</th>
                      <th scope="col" className={`${thClass} text-right`}>Upcoming</th>
                      <th scope="col" className={thClass}>Rating</th>
                      <th scope="col" className={thClass}>Status</th>
                      <th scope="col" className={thClass}>Visibility</th>
                      <th scope="col" className={thLastClass}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && <TableSkeletonRows columns={8} />}

                    {!isLoading &&
                      events.map((event) => (
                        <tr key={event.id} className={rowClass}>
                          <td className="py-4 pl-6 pr-3">
                            <div className="flex items-center gap-3">
                              <EventThumb event={event} size="md" />
                              <div className="min-w-0 max-w-[260px]">
                                <Link
                                  href={`${basePath}/${event.id}`}
                                  className="line-clamp-1 font-medium text-slate-900 hover:text-primary focus-visible:outline-none focus-visible:underline"
                                >
                                  {event.title}
                                </Link>
                                <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                                  <MapPin size={12} className="shrink-0 text-slate-400" aria-hidden="true" />
                                  <span className="truncate">{event.location || "No location"}</span>
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-4">
                            {event.owner ? (
                              <div className="min-w-0 max-w-[200px]">
                                <p className="truncate text-sm font-medium text-slate-900">
                                  {event.owner.business_name || event.owner.name}
                                </p>
                                {event.owner.business_name && (
                                  <p className="truncate text-xs text-slate-500">{event.owner.name}</p>
                                )}
                              </div>
                            ) : (
                              <span className="text-sm text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-4 text-right text-sm">
                            <Amount value={event.per_person_price} />
                          </td>
                          <td className="px-3 py-4">
                            <UpcomingCell event={event} />
                          </td>
                          <td className="px-3 py-4">
                            <RatingCell average={event.average_rating} count={event.total_reviews} />
                          </td>
                          <td className="px-3 py-4">
                            <StatusPill status={event.status} />
                          </td>
                          <td className="px-3 py-4">
                            <StatusPill status={event.isActive ? "ACTIVE" : "INACTIVE"} />
                          </td>
                          <td className="py-4 pl-3 pr-6 text-right">
                            <Link
                              href={`${basePath}/${event.id}`}
                              aria-label={`View ${event.title}`}
                              className={viewLinkClass}
                            >
                              View <ChevronRight size={14} aria-hidden="true" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {!isLoading && events.length === 0 && (
                <EmptyState
                  icon={CalendarRange}
                  title={hasActiveFilters ? "No events match your filters" : "No events yet"}
                  description={
                    hasActiveFilters
                      ? "Try a different search or status."
                      : "Events created by owners will appear here for review."
                  }
                  action={
                    hasActiveFilters && (
                      <Button variant="outline" size="sm" className="rounded-xl" onClick={clearAll}>
                        Clear filters
                      </Button>
                    )
                  }
                />
              )}
            </>
          )}
        </ListBody>

        {!isError && (
          <ListFooter
            page={page}
            limit={limit}
            rowCount={events.length}
            total={total}
            noun="events"
            isLoading={isFetching || isRouteRefreshPending}
            onPageChange={(nextPage) =>
              handlePaginationChange({ pageIndex: nextPage - 1, pageSize: optimisticPaginationState.pageSize })
            }
          />
        )}
      </ListCard>
    </div>
  );
};

export default EventDashboard;
