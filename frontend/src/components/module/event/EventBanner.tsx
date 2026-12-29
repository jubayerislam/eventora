"use client";

import { useSearchParams } from "next/navigation";
import { Sparkles, Search, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useServerManagedDataTable } from "@/hooks/useServerManagedDataTable";
import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { EVENT_FILTER_KEYS } from "@/components/module/discovery/EventFilterPanel";
import { useT } from "@/i18n/I18nProvider";
import type { DictKey } from "@/i18n";


const EVENT_SORT_OPTIONS: { value: string; label: DictKey }[] = [
  { value: "default", label: "evb.sortDefault" },
  { value: "createdAt:desc", label: "evb.sortNewest" },
  { value: "title:asc", label: "evb.sortTitle" },
  { value: "per_person_price:asc", label: "evb.sortPriceLow" },
  { value: "per_person_price:desc", label: "evb.sortPriceHigh" },
];

const EVENT_LIMIT_OPTIONS = [
  { value: "6" },
  { value: "9" },
  { value: "12" },
  { value: "18" },
];

export default function EventBanner() {
  const searchParams = useSearchParams();
  const t = useT();
  const [isPending, startTransition] = useTransition();
  const urlSearchTerm = searchParams.get("searchTerm") || "";
  const searchParamsKey = searchParams.toString();
  const [searchInput, setSearchInput] = useState(urlSearchTerm);
  // Re-sync the input when the URL changes (back/forward, reset, etc.).
  // Adjusting state during render avoids an extra effect-driven re-render.
  const [syncedParamsKey, setSyncedParamsKey] = useState(searchParamsKey);
  if (syncedParamsKey !== searchParamsKey) {
    setSyncedParamsKey(searchParamsKey);
    setSearchInput(urlSearchTerm);
  }

  const { updateParams, handleSortingChange, optimisticSortingState } =
    useServerManagedDataTable({
      searchParams,
      defaultPage: 1,
      defaultLimit: 9,
    });

  const currentLimit = searchParams.get("limit") || "9";
  const sortValue = optimisticSortingState[0]
    ? `${optimisticSortingState[0].id}:${optimisticSortingState[0].desc ? "desc" : "asc"}`
    : "default";

  const handleSortChange = (value: string) => {
    if (value === "default") {
      handleSortingChange([]);
    } else {
      const [sortBy, sortOrder] = value.split(":");
      handleSortingChange([{ id: sortBy, desc: sortOrder === "desc" }]);
    }
  };

  const handleLimitChange = (value: string) => {
    startTransition(() => {
      updateParams({ limit: value, page: "1" });
    });
  };

  const handleSearch = () => {
    const normalizedValue = searchInput.trim();
    updateParams({ searchTerm: normalizedValue || undefined });
  };

  const selectClass =
    "appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-200 text-sm font-bold text-slate-800 py-2 pl-3 pr-8 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60";

  return (
    <section aria-labelledby="events-heading">
      <div className="relative w-full overflow-hidden shadow-2xl bg-slate-900 flex items-center justify-center">
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat"
          style={{
            backgroundImage: `url('https://images.unsplash.com/photo-1505118380757-91f5f5632de0?q=80&w=2000')`,
          }}
        >
          <div className="absolute inset-0 bg-slate-900/40" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-transparent to-slate-900/40" />
        </div>

        <div className="container-max px-6 py-12 relative z-10 flex flex-col items-center text-center space-y-10">
          <div className="max-w-3xl space-y-6">
            <div className="flex items-center justify-center gap-2">
              <div className="bg-secondary p-1.5 rounded-lg shadow-lg shadow-secondary/30">
                <Sparkles size={14} className="text-white" aria-hidden="true" />
              </div>
              <span className="text-xs font-black uppercase tracking-[0.3em] text-secondary-light">
                {t("evb.eyebrow")}
              </span>
            </div>

            <div className="space-y-4">
              <h1 id="events-heading" className="text-4xl md:text-5xl font-black text-white leading-tight tracking-tight">
                {t("evb.title1")} <span className="text-primary-light">{t("evb.titleAccent")}</span> {t("evb.title2")}
              </h1>
              <p className="text-sm md:text-lg text-slate-200 font-medium max-w-xl mx-auto leading-relaxed">
                {t("evb.lead")}
              </p>
            </div>
          </div>

          {/* SEARCH & FILTERS */}
          <div className="w-full max-w-5xl">
            <div className="relative group">
              <div aria-hidden="true" className="absolute -inset-1 bg-gradient-to-r from-primary/10 to-secondary/10 rounded-panel blur-xl opacity-50 group-hover:opacity-100 transition duration-1000" />

              <div className="relative bg-white border border-slate-100 rounded-2xl md:rounded-full shadow-[0_20px_50px_-12px_rgba(0,0,0,0.08)] p-2 flex flex-col md:flex-row items-center gap-2">
                <form
                  role="search"
                  aria-label={t("evb.searchEvents")}
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSearch();
                  }}
                  className="flex items-center gap-2 pl-4 pr-1 flex-1 w-full bg-slate-50/50 rounded-full border border-slate-100/50 focus-within:ring-2 focus-within:ring-primary"
                >
                  <label htmlFor="event-search" className="sr-only">
                    {t("evb.searchEvents")}
                  </label>
                  <input
                    id="event-search"
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={t("evb.searchPlaceholder")}
                    className="bg-transparent border-none outline-none text-sm font-bold text-slate-800 w-full placeholder:text-slate-500 h-11"
                    disabled={isPending}
                  />
                  <Button
                    type="submit"
                    disabled={isPending}
                    size="icon"
                    aria-label={t("common.search")}
                    className="rounded-full hover:bg-primary-dark h-10 w-10 shrink-0 shadow-md transition-transform active:scale-95"
                  >
                    {isPending ? (
                      <span className="h-3 w-3 border-2 border-white border-t-transparent animate-spin rounded-full" aria-hidden="true" />
                    ) : (
                      <Search size={18} aria-hidden="true" />
                    )}
                  </Button>
                </form>

                <div className="hidden md:block h-8 w-[1px] bg-slate-100 mx-1" aria-hidden="true" />

                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto px-2">
                  <div className="flex items-center gap-2">
                    <label htmlFor="event-sort" className="text-xs font-black uppercase text-secondary-dark tracking-tight ml-2">
                      {t("evb.sort")}
                    </label>
                    <div className="relative">
                      <select
                        id="event-sort"
                        value={sortValue}
                        onChange={(e) => handleSortChange(e.target.value)}
                        disabled={isPending}
                        className={selectClass}
                      >
                        {EVENT_SORT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {t(option.label)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="event-limit" className="text-xs font-black uppercase text-secondary-dark tracking-tight">
                      {t("evb.show")}
                    </label>
                    <div className="relative">
                      <select
                        id="event-limit"
                        value={currentLimit}
                        onChange={(e) => handleLimitChange(e.target.value)}
                        disabled={isPending}
                        className={selectClass}
                      >
                        {EVENT_LIMIT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {t("evb.perPage", { n: option.value })}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSearchInput("");
                    startTransition(() => {
                      updateParams({
                        ...Object.fromEntries(EVENT_FILTER_KEYS.map((key) => [key, undefined])),
                        searchTerm: undefined,
                        sortBy: undefined,
                        sortOrder: undefined,
                        limit: "9",
                        page: "1",
                      });
                    });
                  }}
                  disabled={isPending}
                  className={cn(
                    "w-full md:w-auto rounded-full h-12 px-8 font-black text-xs uppercase tracking-[0.15em] transition-all duration-300 border border-slate-200 hover:bg-red-50 hover:text-red-600 hover:border-red-100",
                    "bg-white text-slate-600 md:mr-2"
                  )}
                >
                  {t("evb.clearAll")}
                </Button>
              </div>
            </div>
          </div>
        </div>

        <div aria-hidden="true" className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[300px] w-[600px] bg-primary/20 blur-[120px] rounded-full pointer-events-none" />
      </div>
    </section>
  );
}
