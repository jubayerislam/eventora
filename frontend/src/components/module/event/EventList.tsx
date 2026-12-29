'use client';

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getEvents } from "@/app/(withCommonLayout)/event/_actions";
import EventCard from "./EventCard";
import { useRouter, useSearchParams } from "next/navigation";
import { useServerManagedDataTable } from "@/hooks/useServerManagedDataTable";
import { useMemo } from "react";
import { Pagination } from "../../Common/Pagination";
import { EventListLoading } from "@/app/(withCommonLayout)/event/loading";
import { Button } from "@/components/ui/button";
import type { IEvent } from "@/types/event.types";
import type { PaginationMeta } from "@/types/api.types";
import { LayoutGrid, Map as MapIcon } from "lucide-react";
import { EventFilterSheetButton, EventFilterSidebar } from "@/components/module/discovery/EventFilterPanel";
import EventMapView from "@/components/module/discovery/EventMapView";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 9;

/** Keys forwarded to the API (A4 filters included; `view` is UI-only) */
const EVENT_ALLOWED_QUERY_KEYS = new Set([
  "page",
  "limit",
  "sortBy",
  "sortOrder",
  "searchTerm",
  "category",
  "tags",
  "minPrice",
  "maxPrice",
  "location",
  "minRating",
  "dateFrom",
  "dateTo",
  "available",
]);

const getSanitizedEventQueryString = (queryString: string) => {
  const currentParams = new URLSearchParams(queryString);
  const sanitizedParams = new URLSearchParams();

  currentParams.forEach((value, key) => {
    if (!EVENT_ALLOWED_QUERY_KEYS.has(key)) {
      return;
    }

    const normalizedValue = value.trim();
    if (!normalizedValue) {
      return;
    }

    if ((key === "page" || key === "limit") && !/^[1-9]\d{0,3}$/.test(normalizedValue)) {
      return;
    }

    sanitizedParams.set(key, normalizedValue);
  });

  return sanitizedParams.toString();
};



const EventList = ({ initialQueryString }: { initialQueryString: string }) => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const t = useT();

  const {
    queryStringFromUrl,
    optimisticPaginationState,
    isRouteRefreshPending,
    handlePaginationChange,
  } = useServerManagedDataTable({
    searchParams,
    defaultPage: DEFAULT_PAGE,
    defaultLimit: DEFAULT_LIMIT,
  });

  const queryString = useMemo(() => {
    return getSanitizedEventQueryString(queryStringFromUrl || initialQueryString);
  }, [initialQueryString, queryStringFromUrl]);

  const { data: eventsResponse, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["events", queryString],
    queryFn: () => getEvents(queryString),
    // Keep showing the current page while the next one loads (no skeleton flash).
    placeholderData: keepPreviousData,
  });

  const response = eventsResponse as { success?: boolean; data?: { data?: unknown; meta?: PaginationMeta } } | undefined;
  const failed = isError || response?.success === false;
  const events: IEvent[] = Array.isArray(response?.data?.data) ? (response!.data!.data as IEvent[]) : [];
  const meta = response?.data?.meta;
  const totalPages = meta?.total ? Math.max(1, Math.ceil(meta.total / (meta.limit || DEFAULT_LIMIT))) : 1;

  const isUpdating = (isFetching || isRouteRefreshPending) && !isLoading;
  const view = searchParams.get("view") === "map" ? "map" : "list";

  const setView = (next: "list" | "map") => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "map") params.set("view", "map");
    else params.delete("view");
    router.push(`?${params.toString()}`, { scroll: false });
  };

  // map view: the pins use the filters only (no paging / sorting)
  const mapQueryString = useMemo(() => {
    const params = new URLSearchParams(queryString);
    ["page", "limit", "sortBy", "sortOrder"].forEach((k) => params.delete(k));
    return params.toString();
  }, [queryString]);

  const toggleClass = (active: boolean) =>
    cn(
      "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-black uppercase tracking-widest transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
      active ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900",
    );

  return (
    <section className="bg-slate-50 py-12" aria-labelledby="event-results-heading">
      <div className="container-max px-6 grid grid-cols-1 lg:grid-cols-[18rem_1fr] gap-8 items-start">
        <EventFilterSidebar />
        <div className="min-w-0">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h2 id="event-results-heading" className="text-sm font-bold text-slate-600">
            {view === "map" ? t("evl.mapView") : isLoading ? t("evl.loadingEvents") : t("evl.found", { n: meta?.total ?? events.length })}
          </h2>
          <div className="flex items-center gap-2">
            <EventFilterSheetButton total={meta?.total} />
            <div className="inline-flex rounded-full border border-slate-200 bg-white p-1" role="group" aria-label={t("evl.resultView")}>
              <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")} className={toggleClass(view === "list")}>
                <LayoutGrid size={14} aria-hidden="true" /> {t("evl.list")}
              </button>
              <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")} className={toggleClass(view === "map")}>
                <MapIcon size={14} aria-hidden="true" /> {t("evl.map")}
              </button>
            </div>
          </div>
        </div>

        {view === "map" ? (
          <EventMapView queryString={mapQueryString} />
        ) : (
        <>

        {isLoading && <EventListLoading />}

        {!isLoading && failed && events.length === 0 && (
          <div role="alert" className="rounded-panel border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-lg font-bold text-slate-900">{t("ev.loadFailed")}</p>
            <p className="mt-1 text-sm text-slate-500">{t("ev.checkConnection")}</p>
            <Button variant="outline" className="mt-6 rounded-full" onClick={() => refetch()} disabled={isFetching}>
              {t("common.tryAgain")}
            </Button>
          </div>
        )}

        {!isLoading && !failed && events.length === 0 && (
          <div className="rounded-panel border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-lg font-bold text-slate-900">{t("evl.noneFound")}</p>
            <p className="mt-1 text-sm text-slate-500">{t("evl.noneFoundText")}</p>
          </div>
        )}

        {!isLoading && events.length > 0 && (
          <>
            <p className="sr-only" role="status" aria-live="polite">
              {isUpdating ? t("evl.updating") : t("evl.showing", { n: events.length, total: meta?.total ?? events.length })}
            </p>
            <ul
              aria-busy={isUpdating}
              className={`grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-8 transition-opacity ${isUpdating ? "opacity-60" : "opacity-100"}`}
            >
              {events.map((event) => (
                <li key={event.id}>
                  <EventCard event={event} />
                </li>
              ))}
            </ul>

            <div className="mt-8 space-y-3">
              <Pagination
                currentPage={optimisticPaginationState.pageIndex + 1}
                totalPages={totalPages}
                isLoading={isUpdating}
                label={t("evl.pages")}
                onPageChange={(page) => {
                  handlePaginationChange({
                    pageIndex: page - 1,
                    pageSize: optimisticPaginationState.pageSize,
                  });
                }}
              />

              <p className="text-center text-sm text-slate-500">{t("evl.total", { n: meta?.total ?? events.length })}</p>
            </div>
          </>
        )}
        </>
        )}
        </div>
      </div>
    </section>
  );
};

export default EventList;
