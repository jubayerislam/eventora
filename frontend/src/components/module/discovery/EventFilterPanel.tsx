"use client";

/**
 * A4: filters for the public /event page. Every filter lives in the URL (shareable links). Desktop: left sidebar;
 * mobile: bottom sheet. Chips / checkboxes apply at once, typed values on Enter or when the field loses focus.
 */
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Check, LayoutGrid, MapPin, SlidersHorizontal, Star, Tags, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useServerManagedDataTable } from "@/hooks/useServerManagedDataTable";
import { getCategories, getPopularTags } from "@/components/services/discovery.service";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";

/** URL keys owned by the filter panel */
export const EVENT_FILTER_KEYS = [
  "category",
  "tags",
  "minPrice",
  "maxPrice",
  "location",
  "minRating",
  "dateFrom",
  "dateTo",
  "available",
] as const;

const PRICE_PRESETS = [
  { label: "Under ৳1,000", min: "", max: "1000" },
  { label: "৳1,000–3,000", min: "1000", max: "3000" },
  { label: "৳3,000–6,000", min: "3000", max: "6000" },
  { label: "৳6,000+", min: "6000", max: "" },
];

const LOCATION_PRESETS = ["Inani", "Himchari", "Laboni", "Kolatoli", "Marine Drive", "St. Martin"];

const splitList = (value: string | null) => (value ? value.split(",").filter(Boolean) : []);

/** Dhaka "today" as YYYY-MM-DD (min value for the date inputs) */
const todayInDhaka = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );

/** Number of filter groups in use (price and dates count once) */
export const countActiveFilters = (params: { get: (key: string) => string | null }) =>
  [
    params.get("category"),
    params.get("tags"),
    params.get("minPrice") || params.get("maxPrice"),
    params.get("location"),
    params.get("minRating"),
    params.get("dateFrom") || params.get("dateTo"),
    params.get("available"),
  ].filter(Boolean).length;

const sectionTitle = "text-xs font-black uppercase tracking-[0.15em] text-slate-500 flex items-center gap-2";
const chip = (active: boolean) =>
  cn(
    "rounded-full border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
    active
      ? "border-primary bg-primary text-white"
      : "border-slate-200 bg-white text-slate-700 hover:border-primary hover:text-primary",
  );

function FilterFields({ idPrefix }: { idPrefix: string }) {
  const searchParams = useSearchParams();
  const { updateParams } = useServerManagedDataTable({ searchParams, defaultPage: 1, defaultLimit: 9 });
  const t = useT();

  const { data: categoriesData } = useQuery({ queryKey: ["categories"], queryFn: getCategories, staleTime: 1000 * 60 * 10 });
  const { data: tagsData } = useQuery({ queryKey: ["categories", "tags"], queryFn: getPopularTags, staleTime: 1000 * 60 * 10 });
  const categories = categoriesData?.data ?? [];
  const popularTags = (tagsData?.data ?? []).slice(0, 16);

  const selectedCategories = splitList(searchParams.get("category"));
  const selectedTags = splitList(searchParams.get("tags"));
  const minRating = searchParams.get("minRating") ?? "";
  const available = searchParams.get("available") === "true";

  // typed values: local until committed (the parent re-mounts this component when the URL changes)
  const [minPrice, setMinPrice] = useState(searchParams.get("minPrice") ?? "");
  const [maxPrice, setMaxPrice] = useState(searchParams.get("maxPrice") ?? "");
  const [location, setLocation] = useState(searchParams.get("location") ?? "");
  const dateFrom = searchParams.get("dateFrom") ?? "";
  const dateTo = searchParams.get("dateTo") ?? "";

  const toggleInList = (key: "category" | "tags", list: string[], value: string) => {
    const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
    updateParams({ [key]: next.length ? next.join(",") : undefined });
  };

  const commitPrice = () => {
    const clean = (v: string) => (v.trim() !== "" && Number(v) >= 0 ? String(Number(v)) : undefined);
    updateParams({ minPrice: clean(minPrice), maxPrice: clean(maxPrice) });
  };

  const commitLocation = (value = location) => updateParams({ location: value.trim() || undefined });

  return (
    <div className="space-y-7">
      {/* Category */}
      <fieldset className="space-y-3">
        <legend className={sectionTitle}>
          <LayoutGrid size={14} aria-hidden="true" /> {t("flt.category")}
        </legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const active = selectedCategories.includes(c.slug);
            return (
              <button key={c.id} type="button" aria-pressed={active} className={chip(active)} onClick={() => toggleInList("category", selectedCategories, c.slug)}>
                {c.name}
                <span className={cn("ml-1.5 text-[10px]", active ? "text-white/80" : "text-slate-400")}>{c.event_count}</span>
              </button>
            );
          })}
          {categories.length === 0 && <p className="text-xs text-slate-400">{t("flt.noCategories")}</p>}
        </div>
      </fieldset>

      {/* Dates */}
      <fieldset className="space-y-3">
        <legend className={sectionTitle}>
          <CalendarDays size={14} aria-hidden="true" /> {t("flt.dates")}
        </legend>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-date-from`} className="text-[11px] font-bold text-slate-500">{t("flt.from")}</Label>
            <Input
              id={`${idPrefix}-date-from`}
              type="date"
              min={todayInDhaka()}
              value={dateFrom}
              onChange={(e) => updateParams({ dateFrom: e.target.value || undefined })}
              className="h-10 rounded-xl bg-slate-50 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-date-to`} className="text-[11px] font-bold text-slate-500">{t("flt.to")}</Label>
            <Input
              id={`${idPrefix}-date-to`}
              type="date"
              min={dateFrom || todayInDhaka()}
              value={dateTo}
              onChange={(e) => updateParams({ dateTo: e.target.value || undefined })}
              className="h-10 rounded-xl bg-slate-50 text-xs"
            />
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 hover:border-primary">
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => updateParams({ available: e.target.checked ? "true" : undefined })}
            className="h-4 w-4 accent-primary"
          />
          {t("flt.freeSeats")}
        </label>
      </fieldset>

      {/* Price */}
      <fieldset className="space-y-3">
        <legend className={sectionTitle}>
          <Wallet size={14} aria-hidden="true" /> {t("flt.price")}
        </legend>
        <form
          className="grid grid-cols-2 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            commitPrice();
          }}
        >
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-min-price`} className="text-[11px] font-bold text-slate-500">{t("flt.min")}</Label>
            <Input id={`${idPrefix}-min-price`} type="number" min={0} inputMode="numeric" placeholder="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} onBlur={commitPrice} className="h-10 rounded-xl bg-slate-50" />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-max-price`} className="text-[11px] font-bold text-slate-500">{t("flt.max")}</Label>
            <Input id={`${idPrefix}-max-price`} type="number" min={0} inputMode="numeric" placeholder={t("flt.any")} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} onBlur={commitPrice} className="h-10 rounded-xl bg-slate-50" />
          </div>
          <button type="submit" className="sr-only">{t("flt.applyPrice")}</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {PRICE_PRESETS.map((p) => {
            const active = (searchParams.get("minPrice") ?? "") === p.min && (searchParams.get("maxPrice") ?? "") === p.max;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={active}
                className={chip(active)}
                onClick={() => updateParams(active ? { minPrice: undefined, maxPrice: undefined } : { minPrice: p.min || undefined, maxPrice: p.max || undefined })}
              >
                {p.max === "1000" ? t("flt.under1000") : p.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Location */}
      <fieldset className="space-y-3">
        <legend className={sectionTitle}>
          <MapPin size={14} aria-hidden="true" /> {t("flt.location")}
        </legend>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitLocation();
          }}
        >
          <Label htmlFor={`${idPrefix}-location`} className="sr-only">{t("flt.location")}</Label>
          <Input
            id={`${idPrefix}-location`}
            placeholder={t("flt.locationPlaceholder")}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            onBlur={() => commitLocation()}
            className="h-10 rounded-xl bg-slate-50"
          />
        </form>
        <div className="flex flex-wrap gap-2">
          {LOCATION_PRESETS.map((place) => {
            const active = (searchParams.get("location") ?? "").toLowerCase() === place.toLowerCase();
            return (
              <button key={place} type="button" aria-pressed={active} className={chip(active)} onClick={() => commitLocation(active ? "" : place)}>
                {place}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Rating */}
      <fieldset className="space-y-3">
        <legend className={sectionTitle}>
          <Star size={14} aria-hidden="true" /> {t("flt.rating")}
        </legend>
        <div className="flex flex-wrap gap-2">
          {["4.5", "4", "3"].map((r) => {
            const active = minRating === r;
            return (
              <button key={r} type="button" aria-pressed={active} className={chip(active)} onClick={() => updateParams({ minRating: active ? undefined : r })}>
                <Star size={11} className={cn("mr-1 inline -mt-0.5", active ? "fill-white" : "fill-secondary text-secondary")} aria-hidden="true" />
                {r}+
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Tags */}
      {popularTags.length > 0 && (
        <fieldset className="space-y-3">
          <legend className={sectionTitle}>
            <Tags size={14} aria-hidden="true" /> {t("flt.popularTags")}
          </legend>
          <div className="flex flex-wrap gap-2">
            {popularTags.map(({ tag }) => {
              const active = selectedTags.includes(tag);
              return (
                <button key={tag} type="button" aria-pressed={active} className={chip(active)} onClick={() => toggleInList("tags", selectedTags, tag)}>
                  #{tag}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}

function ClearFiltersButton({ className }: { className?: string }) {
  const searchParams = useSearchParams();
  const { updateParams } = useServerManagedDataTable({ searchParams, defaultPage: 1, defaultLimit: 9 });
  const active = countActiveFilters(searchParams);
  const t = useT();
  if (active === 0) return null;
  return (
    <button
      type="button"
      onClick={() => updateParams(Object.fromEntries(EVENT_FILTER_KEYS.map((k) => [k, undefined])))}
      className={cn("inline-flex items-center gap-1 text-xs font-black uppercase tracking-widest text-rose-600 hover:text-rose-700", className)}
    >
      <X size={12} aria-hidden="true" /> {t("flt.clear")}
    </button>
  );
}

/** Desktop sidebar */
export function EventFilterSidebar() {
  const searchParams = useSearchParams();
  const t = useT();
  return (
    <aside aria-labelledby="event-filters-heading" className="hidden lg:block">
      <div className="sticky top-24 rounded-panel border border-slate-100 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center justify-between">
          <h2 id="event-filters-heading" className="text-sm font-black uppercase tracking-[0.2em] text-slate-900 flex items-center gap-2">
            <SlidersHorizontal size={16} className="text-primary" aria-hidden="true" /> {t("flt.filters")}
          </h2>
          <ClearFiltersButton />
        </div>
        <FilterFields key={searchParams.toString()} idPrefix="side" />
      </div>
    </aside>
  );
}

/** Mobile: button + bottom sheet */
export function EventFilterSheetButton({ total }: { total?: number }) {
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const active = countActiveFilters(searchParams);
  const t = useT();
  return (
    <>
      <Button type="button" variant="outline" className="lg:hidden rounded-full h-10 px-4 font-bold" onClick={() => setOpen(true)}>
        <SlidersHorizontal className="mr-2 h-4 w-4" aria-hidden="true" /> {t("flt.filters")}
        {active > 0 && (
          <span className="ml-2 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[10px] font-black text-white">{active}</span>
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-[2rem] px-6 pb-28">
          <SheetHeader className="mb-6 text-left">
            <SheetTitle className="flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-primary" aria-hidden="true" /> {t("flt.filters")}
            </SheetTitle>
            <SheetDescription>{t("flt.sheetDesc")}</SheetDescription>
          </SheetHeader>
          <FilterFields key={searchParams.toString()} idPrefix="sheet" />
          <div className="fixed inset-x-0 bottom-0 flex items-center justify-between gap-3 border-t border-slate-100 bg-white px-6 py-4">
            <ClearFiltersButton />
            <Button type="button" className="ml-auto rounded-full px-6 font-black" onClick={() => setOpen(false)}>
              <Check className="mr-2 h-4 w-4" aria-hidden="true" />
              {typeof total === "number" ? (total === 1 ? t("flt.showOne") : t("flt.showN", { n: total })) : t("flt.showResults")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
