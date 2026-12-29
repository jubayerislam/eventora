"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Building2, CalendarDays, ChevronRight, Phone, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useServerManagedDataTable } from "@/hooks/useServerManagedDataTable";
import { getOwners } from "@/components/services/owner.service";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import {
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
import type { IOwner } from "@/types/account.types";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const OWNER_BASE = "/admin-dashboard/owner";

const OWNER_ALLOWED_QUERY_KEYS = new Set([
  "page",
  "limit",
  "sortBy",
  "sortOrder",
  "searchTerm",
  "isApproved",
]);

/** Server: `?isApproved=true|false` (owner.controller getAllOwners). */
const APPROVAL_TABS = [
  { value: "ALL", label: "All" },
  { value: "true", label: "Approved" },
  { value: "false", label: "Pending" },
] as const;

/** Sort fields must match the server whitelist (OWNER_SORT_FIELDS). */
const SORT_OPTIONS = [
  { value: "default", label: "Newest first" },
  { value: "createdAt:asc", label: "Oldest first" },
  { value: "name:asc", label: "Name: A to Z" },
  { value: "business_name:asc", label: "Business: A to Z" },
] as const;

export const getSanitizedOwnerQueryString = (queryString: string) => {
  const currentParams = new URLSearchParams(queryString);
  const sanitizedParams = new URLSearchParams();

  currentParams.forEach((value, key) => {
    if (!OWNER_ALLOWED_QUERY_KEYS.has(key)) {
      return;
    }

    const normalizedValue = value.trim();
    if (!normalizedValue) {
      return;
    }

    sanitizedParams.set(key, normalizedValue);
  });

  return sanitizedParams.toString();
};

const ApprovalPill = ({ owner }: { owner: IOwner }) => (
  <StatusPill status={owner.isApproved ? "APPROVED" : "PENDING"} />
);

const AdminOwnerDashboard = () => {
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
  } = useServerManagedDataTable({
    searchParams,
    defaultPage: DEFAULT_PAGE,
    defaultLimit: DEFAULT_LIMIT,
  });

  const queryString = useMemo(() => getSanitizedOwnerQueryString(queryStringFromUrl), [queryStringFromUrl]);

  const {
    data: ownerResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["owners", queryString],
    queryFn: () => getOwners(queryString),
    placeholderData: keepPreviousData,
  });

  const owners: IOwner[] = Array.isArray(ownerResponse?.data?.data) ? ownerResponse.data.data : [];
  const meta = ownerResponse?.data?.meta;
  const total = meta?.total ?? 0;
  const limit = meta?.limit || DEFAULT_LIMIT;
  const page = optimisticPaginationState.pageIndex + 1;
  const isRefreshing = !isLoading && (isFetching || isRouteRefreshPending);

  const approvalParam = searchParams.get("isApproved");
  const currentTab = approvalParam === "true" || approvalParam === "false" ? approvalParam : "ALL";
  const sortValue = sortValueFrom(optimisticSortingState);
  const hasActiveFilters = Boolean(
    searchParams.get("searchTerm") || searchParams.get("isApproved") || searchParams.get("sortBy"),
  );

  const handleSearch = () => updateParams({ searchTerm: searchInput.trim() || undefined, page: "1" });
  const handleTabChange = (value: string) =>
    updateParams({ isApproved: value === "ALL" ? undefined : value, page: "1" });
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
      {
        searchTerm: undefined,
        isApproved: undefined,
        sortBy: undefined,
        sortOrder: undefined,
        limit: String(DEFAULT_LIMIT),
        page: "1",
      },
      false,
    );
  };

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Owners"
        total={total}
        description="Approve and manage the businesses that host experiences."
        action={
          <Button asChild className="h-10 gap-2 rounded-xl">
            <Link href={`${OWNER_BASE}/create`}>
              <Plus size={16} aria-hidden="true" /> Add owner
            </Link>
          </Button>
        }
      />

      <ListCard>
        <StatusTabs tabs={APPROVAL_TABS} value={currentTab} onChange={handleTabChange} label="Filter by approval" />

        <ListToolbar>
          <SearchField
            id="owner-search"
            label="Search owners"
            placeholder="Search by name, email or business"
            value={searchInput}
            onChange={setSearchInput}
            onSubmit={handleSearch}
          />
          <SortSelect
            id="owner-sort"
            value={sortValue}
            options={SORT_OPTIONS}
            onChange={handleSortChange}
            showReset={hasActiveFilters}
            onReset={clearAll}
          />
        </ListToolbar>

        <ListBody isLoading={isLoading} isRefreshing={isRefreshing}>
          {isError ? (
            <ErrorState message="We couldn't load owners." onRetry={() => refetch()} />
          ) : (
            <>
              {/* Mobile list */}
              <ul className="divide-y divide-slate-100 md:hidden">
                {isLoading ? (
                  <MobileSkeletonItems />
                ) : (
                  owners.map((owner) => (
                    <li key={owner.id}>
                      <Link
                        href={`${OWNER_BASE}/${owner.id}`}
                        className="flex items-start gap-3 p-4 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                      >
                        <InitialsAvatar name={owner.name} className="h-9 w-9" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-3">
                            <p className="line-clamp-1 font-medium text-slate-900">{owner.name}</p>
                            <ApprovalPill owner={owner} />
                          </div>
                          <p className="truncate text-xs text-slate-500">{owner.email}</p>
                          <p className="truncate text-xs text-slate-500">
                            {owner.business_name || "No business name"} · Joined {formatDhakaDate(owner.createdAt)}
                          </p>
                        </div>
                        <ChevronRight size={16} className="mt-1 shrink-0 text-slate-300" aria-hidden="true" />
                      </Link>
                    </li>
                  ))
                )}
              </ul>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[960px] text-left">
                  <caption className="sr-only">Owners</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Owner</th>
                      <th scope="col" className={thClass}>Business</th>
                      <th scope="col" className={thClass}>Phone</th>
                      <th scope="col" className={`${thClass} text-right`}>Reviews</th>
                      <th scope="col" className={thClass}>Approval</th>
                      <th scope="col" className={thClass}>Joined</th>
                      <th scope="col" className={thLastClass}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && <TableSkeletonRows columns={7} />}

                    {!isLoading &&
                      owners.map((owner) => (
                        <tr key={owner.id} className={rowClass}>
                          <td className="py-4 pl-6 pr-3">
                            <div className="flex items-center gap-3">
                              <InitialsAvatar name={owner.name} className="h-9 w-9" />
                              <div className="min-w-0 max-w-[240px]">
                                <Link
                                  href={`${OWNER_BASE}/${owner.id}`}
                                  className="line-clamp-1 font-medium text-slate-900 hover:text-primary focus-visible:outline-none focus-visible:underline"
                                >
                                  {owner.name}
                                </Link>
                                <p className="truncate text-xs text-slate-500">{owner.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-4">
                            <div className="min-w-0 max-w-[240px]">
                              <p className="truncate text-sm font-medium text-slate-900">
                                {owner.business_name || <span className="font-normal text-slate-400">—</span>}
                              </p>
                              {owner.business_address && (
                                <p className="truncate text-xs text-slate-500">{owner.business_address}</p>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-600">
                            {owner.phone_number ? (
                              <span className="inline-flex items-center gap-1.5 tabular-nums">
                                <Phone size={14} className="text-slate-400" aria-hidden="true" />
                                {owner.phone_number}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-4 text-right text-sm font-medium tabular-nums text-slate-700">
                            {owner.total_reviews ?? 0}
                          </td>
                          <td className="px-3 py-4">
                            <ApprovalPill owner={owner} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays size={14} className="text-slate-400" aria-hidden="true" />
                              {formatDhakaDate(owner.createdAt)}
                            </span>
                          </td>
                          <td className="py-4 pl-3 pr-6 text-right">
                            <Link
                              href={`${OWNER_BASE}/${owner.id}`}
                              aria-label={`View owner ${owner.name}`}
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

              {!isLoading && owners.length === 0 && (
                <EmptyState
                  icon={Building2}
                  title={hasActiveFilters ? "No owners match your filters" : "No owners yet"}
                  description={
                    hasActiveFilters
                      ? "Try a different search or approval status."
                      : "Add an owner to start listing experiences."
                  }
                  action={
                    hasActiveFilters ? (
                      <Button variant="outline" size="sm" className="rounded-xl" onClick={clearAll}>
                        Clear filters
                      </Button>
                    ) : (
                      <Button asChild size="sm" className="rounded-xl">
                        <Link href={`${OWNER_BASE}/create`}>Add owner</Link>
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
            rowCount={owners.length}
            total={total}
            noun="owners"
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

export default AdminOwnerDashboard;
