"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Ticket, Plus, CalendarDays, Users } from "lucide-react";
import { getBooking } from "@/components/services/booking.services";
import { useServerManagedDataTable } from "@/hooks/useServerManagedDataTable";
import { Button } from "@/components/ui/button";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import {
  Amount,
  EmptyState,
  ErrorState,
  InitialsAvatar,
  ListBody,
  ListCard,
  ListFooter,
  ListPageHeader,
  ListToolbar,
  MobileSkeletonItems,
  SearchField,
  SlotWhen,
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
import type { IBookingListItem } from "@/types/booking.types";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const CUSTOMER_BASE = "/customer-dashboard/booking";

const BOOKING_ALLOWED_QUERY_KEYS = new Set(["page", "limit", "sortBy", "sortOrder", "searchTerm", "status"]);

const STATUS_TABS = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Awaiting payment" },
  { value: "PAYMENT_SUBMITTED", label: "Verifying" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
] as const;

const SORT_OPTIONS = [
  { value: "default", label: "Newest first" },
  { value: "createdAt:asc", label: "Oldest first" },
  { value: "slot_start:asc", label: "Activity date: soonest" },
  { value: "slot_start:desc", label: "Activity date: latest" },
  { value: "total_amount:desc", label: "Amount: high to low" },
  { value: "total_amount:asc", label: "Amount: low to high" },
  { value: "seats:desc", label: "Most guests" },
] as const;

const bookingRef = (id: string) => `#${id.slice(-8).toUpperCase()}`;
/** A6: a cancelled paid booking shows its refund state instead of "PAID". */
const paymentStatusOf = (row: IBookingListItem) =>
  row.refund_status === "PENDING" ? "REFUND_PENDING" : row.refund_status === "REFUNDED" ? "REFUNDED" : row.payment?.status ?? row.payment_status;

const getSanitizedBookingQueryString = (queryString: string) => {
  const currentParams = new URLSearchParams(queryString);
  const sanitizedParams = new URLSearchParams();
  currentParams.forEach((value, key) => {
    if (!BOOKING_ALLOWED_QUERY_KEYS.has(key)) return;
    const normalizedValue = value.trim();
    if (!normalizedValue) return;
    sanitizedParams.set(key, normalizedValue);
  });
  return sanitizedParams.toString();
};

const CustomerBookingDashboard = ({
  basePath = CUSTOMER_BASE,
  title = "My Bookings",
  description = "Review your history and active reservations.",
}: {
  basePath?: string;
  title?: string;
  description?: string;
}) => {
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get("searchTerm") || "");
  const isCustomerView = basePath === CUSTOMER_BASE;

  const {
    queryStringFromUrl,
    optimisticPaginationState,
    optimisticSortingState,
    isRouteRefreshPending,
    updateParams,
    handlePaginationChange,
    handleSortingChange,
  } = useServerManagedDataTable({
    searchParams,
    defaultPage: DEFAULT_PAGE,
    defaultLimit: DEFAULT_LIMIT,
  });

  const queryString = useMemo(() => getSanitizedBookingQueryString(queryStringFromUrl), [queryStringFromUrl]);

  const {
    data: bookingResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["bookings", queryString],
    queryFn: () => getBooking(queryString),
    placeholderData: keepPreviousData,
  });

  const rows: IBookingListItem[] = Array.isArray(bookingResponse?.data?.data) ? bookingResponse.data.data : [];
  const meta = bookingResponse?.data?.meta;
  const total = meta?.total ?? 0;
  const limit = meta?.limit || DEFAULT_LIMIT;
  const page = optimisticPaginationState.pageIndex + 1;
  const isRefreshing = !isLoading && (isFetching || isRouteRefreshPending);

  const currentStatus = searchParams.get("status") || "ALL";
  const sortValue = sortValueFrom(optimisticSortingState);
  const hasActiveFilters = Boolean(searchParams.get("searchTerm") || searchParams.get("status") || searchParams.get("sortBy"));

  const handleSearch = () => updateParams({ searchTerm: searchInput.trim() || undefined, page: "1" });
  const handleStatusChange = (value: string) =>
    updateParams({ status: value === "ALL" ? undefined : value, page: "1" });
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
    updateParams(
      { searchTerm: undefined, status: undefined, sortBy: undefined, sortOrder: undefined, limit: String(DEFAULT_LIMIT), page: "1" },
      false,
    );
  };

  const columnCount = isCustomerView ? 8 : 9;

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title={title}
        total={total}
        description={description}
        action={
          isCustomerView && (
            <Button asChild className="h-10 gap-2 rounded-xl">
              <Link href="/event">
                <Plus size={16} aria-hidden="true" /> Book an experience
              </Link>
            </Button>
          )
        }
      />

      <ListCard>
        <StatusTabs tabs={STATUS_TABS} value={currentStatus} onChange={handleStatusChange} />

        <ListToolbar>
          <SearchField
            id="booking-search"
            label="Search bookings"
            placeholder="Search by event name or booking ID"
            value={searchInput}
            onChange={setSearchInput}
            onSubmit={handleSearch}
          />
          <SortSelect
            id="booking-sort"
            value={sortValue}
            options={SORT_OPTIONS}
            onChange={handleSortChange}
            showReset={hasActiveFilters}
            onReset={clearAll}
          />
        </ListToolbar>

        <ListBody isLoading={isLoading} isRefreshing={isRefreshing}>
          {isError ? (
            <ErrorState message="We couldn't load bookings." onRetry={() => refetch()} />
          ) : (
            <>
              {/* Mobile list */}
              <ul className="divide-y divide-slate-100 md:hidden">
                {isLoading ? (
                  <MobileSkeletonItems />
                ) : (
                  rows.map((row) => (
                    <li key={row.id}>
                      <Link
                        href={`${basePath}/${row.id}`}
                        className="flex items-start gap-3 p-4 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <p className="line-clamp-1 font-medium text-slate-900">{row.event?.title ?? "Event"}</p>
                            <Amount value={row.total_amount} className="text-sm" />
                          </div>
                          {row.slot && (
                            <p className="text-xs font-medium text-slate-700">
                              <CalendarDays size={12} className="mr-1 inline text-primary" aria-hidden="true" />
                              {formatDhakaDate(row.slot.start_at, {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                                hour12: true,
                              })}
                            </p>
                          )}
                          <p className="text-xs text-slate-500">
                            <span className="font-mono">{bookingRef(row.id)}</span> · Booked {formatDhakaDate(row.createdAt)} · {row.seats}{" "}
                            {row.seats === 1 ? "guest" : "guests"}
                          </p>
                          {!isCustomerView && row.customer && (
                            <p className="truncate text-xs text-slate-500">{row.customer.name}</p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            <StatusPill status={row.status} />
                            <StatusPill status={paymentStatusOf(row)} />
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
                <table className="w-full min-w-[1000px] text-left">
                  <caption className="sr-only">{title}</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Booking</th>
                      {!isCustomerView && <th scope="col" className={thClass}>Customer</th>}
                      <th scope="col" className={thClass}>Date</th>
                      <th scope="col" className={thClass}>Booked on</th>
                      <th scope="col" className={`${thClass} text-right`}>Guests</th>
                      <th scope="col" className={`${thClass} text-right`}>Amount</th>
                      <th scope="col" className={thClass}>Payment</th>
                      <th scope="col" className={thClass}>Status</th>
                      <th scope="col" className={thLastClass}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && <TableSkeletonRows columns={columnCount} />}

                    {!isLoading &&
                      rows.map((row) => (
                        <tr key={row.id} className={rowClass}>
                          <td className="py-4 pl-6 pr-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <Ticket size={16} aria-hidden="true" />
                              </div>
                              <div className="min-w-0">
                                <Link
                                  href={`${basePath}/${row.id}`}
                                  className="line-clamp-1 font-medium text-slate-900 hover:text-primary focus-visible:outline-none focus-visible:underline"
                                >
                                  {row.event?.title ?? "Event"}
                                </Link>
                                <p className="font-mono text-xs text-slate-500">{bookingRef(row.id)}</p>
                              </div>
                            </div>
                          </td>
                          {!isCustomerView && (
                            <td className="px-3 py-4">
                              {row.customer ? (
                                <div className="flex items-center gap-2.5">
                                  <InitialsAvatar name={row.customer.name} />
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-slate-900">{row.customer.name}</p>
                                    <p className="truncate text-xs text-slate-500">{row.customer.email}</p>
                                  </div>
                                </div>
                              ) : (
                                <span className="text-sm text-slate-400">—</span>
                              )}
                            </td>
                          )}
                          <td className="px-3 py-4">
                            <span className="flex items-start gap-2">
                              <CalendarDays size={14} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                              <SlotWhen start={row.slot?.start_at} />
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-xs text-slate-500">
                            {formatDhakaDate(row.createdAt)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-right text-sm tabular-nums text-slate-700">
                            <span className="inline-flex items-center gap-1.5">
                              <Users size={14} className="text-slate-400" aria-hidden="true" />
                              {row.seats}
                            </span>
                          </td>
                          <td className="px-3 py-4 text-right text-sm">
                            <Amount value={row.total_amount} />
                          </td>
                          <td className="px-3 py-4">
                            <StatusPill status={paymentStatusOf(row)} />
                          </td>
                          <td className="px-3 py-4">
                            <StatusPill status={row.status} />
                          </td>
                          <td className="py-4 pl-3 pr-6 text-right">
                            <Link
                              href={`${basePath}/${row.id}`}
                              aria-label={`View booking ${bookingRef(row.id)} for ${row.event?.title ?? "event"}`}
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

              {!isLoading && rows.length === 0 && (
                <EmptyState
                  icon={Ticket}
                  title={hasActiveFilters ? "No bookings match your filters" : "No bookings yet"}
                  description={
                    hasActiveFilters
                      ? "Try a different search or status."
                      : isCustomerView
                        ? "When you book an experience, it will appear here."
                        : "Bookings will appear here once customers start booking."
                  }
                  action={
                    hasActiveFilters ? (
                      <Button variant="outline" size="sm" className="rounded-xl" onClick={clearAll}>
                        Clear filters
                      </Button>
                    ) : (
                      isCustomerView && (
                        <Button asChild size="sm" className="rounded-xl">
                          <Link href="/event">Browse experiences</Link>
                        </Button>
                      )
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
            rowCount={rows.length}
            total={total}
            noun="bookings"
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

export default CustomerBookingDashboard;
