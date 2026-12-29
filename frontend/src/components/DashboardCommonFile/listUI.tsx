"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, ChevronDown, Loader2, RotateCcw, Search, Star } from "lucide-react";
import { Pagination } from "@/components/Common/Pagination";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { lookup } from "@/i18n";
import { T, useLocale, useT } from "@/i18n/I18nProvider";

/* -------------------------------------------------------------------------- */
/*  Shared presentation primitives for dashboard list pages                    */
/* -------------------------------------------------------------------------- */

/** Status pill palette: dot + label, colour-coded but readable without colour. */
const STATUS_STYLE: Record<string, { pill: string; dot: string }> = {
  PENDING: { pill: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" },
  PAYMENT_SUBMITTED: { pill: "bg-sky-50 text-sky-800 ring-sky-600/20", dot: "bg-sky-500" },
  SUBMITTED: { pill: "bg-sky-50 text-sky-800 ring-sky-600/20", dot: "bg-sky-500" },
  REFUND_PENDING: { pill: "bg-orange-50 text-orange-800 ring-orange-600/20", dot: "bg-orange-500" },
  CONFIRMED: { pill: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", dot: "bg-emerald-500" },
  APPROVED: { pill: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", dot: "bg-emerald-500" },
  ACTIVE: { pill: "bg-sky-50 text-sky-800 ring-sky-600/20", dot: "bg-sky-500" },
  COMPLETED: { pill: "bg-indigo-50 text-indigo-800 ring-indigo-600/20", dot: "bg-indigo-500" },
  CANCELLED: { pill: "bg-rose-50 text-rose-800 ring-rose-600/20", dot: "bg-rose-500" },
  REJECTED: { pill: "bg-rose-50 text-rose-800 ring-rose-600/20", dot: "bg-rose-500" },
  PAID: { pill: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", dot: "bg-emerald-500" },
  UNPAID: { pill: "bg-amber-50 text-amber-800 ring-amber-600/20", dot: "bg-amber-500" },
  FAILED: { pill: "bg-rose-50 text-rose-800 ring-rose-600/20", dot: "bg-rose-500" },
  REFUNDED: { pill: "bg-slate-100 text-slate-700 ring-slate-500/20", dot: "bg-slate-400" },
  INACTIVE: { pill: "bg-slate-100 text-slate-700 ring-slate-500/20", dot: "bg-slate-400" },
  CHECKED_IN: { pill: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", dot: "bg-emerald-500" },
  NO_SHOW: { pill: "bg-slate-100 text-slate-700 ring-slate-500/20", dot: "bg-slate-500" },
};
const NEUTRAL_STYLE = { pill: "bg-slate-100 text-slate-700 ring-slate-500/20", dot: "bg-slate-400" };

export const toTitle = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, " ");

/** Friendlier default labels for multi-word statuses. */
const STATUS_LABEL: Record<string, string> = {
  PAYMENT_SUBMITTED: "Verifying payment",
  SUBMITTED: "Awaiting check",
  REFUND_PENDING: "Refund due",
  CHECKED_IN: "Checked in",
  NO_SHOW: "No-show",
};

export const StatusPill = ({ status, label }: { status?: string | null; label?: string }) => {
  const key = (status ?? "").toUpperCase();
  const style = STATUS_STYLE[key] ?? NEUTRAL_STYLE;
  const { locale } = useLocale();
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        style.pill,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} aria-hidden="true" />
      {label ?? (key ? lookup(locale, `status.${key}`, STATUS_LABEL[key] ?? toTitle(key)) : t("status.unknown"))}
    </span>
  );
};

/** Money as "1,000 BDT" — number semibold, currency small & muted. */
export const Amount = ({ value, className }: { value?: number | null; className?: string }) => (
  <span className={cn("whitespace-nowrap tabular-nums", className)}>
    <span className="font-semibold text-slate-900">{(value ?? 0).toLocaleString("en-US")}</span>
    <span className="ml-1 text-xs font-medium text-slate-400">BDT</span>
  </span>
);

export const initials = (name?: string | null) =>
  (name ?? "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

export const InitialsAvatar = ({ name, className }: { name?: string | null; className?: string }) => (
  <span
    className={cn(
      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600",
      className,
    )}
    aria-hidden="true"
  >
    {initials(name)}
  </span>
);

/** Five-star rating visual with an accessible text label. */
export const StarRating = ({ value, size = 14 }: { value: number; size?: number }) => {
  const rounded = Math.round(value);
  const t = useT();
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={t("list.stars", { n: value })}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          size={size}
          aria-hidden="true"
          className={i < rounded ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"}
        />
      ))}
    </span>
  );
};

/* ------------------------------- Page chrome ------------------------------ */

export const ListPageHeader = ({
  title,
  total,
  description,
  action,
}: {
  title: string;
  total?: number;
  description?: string;
  action?: ReactNode;
}) => (
  <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">{title}</h1>
        {total !== undefined && (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-medium tabular-nums text-slate-600">
            {total}
          </span>
        )}
      </div>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
    </div>
    {action}
  </header>
);

export const ListCard = ({ children }: { children: ReactNode }) => (
  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">{children}</section>
);

export interface TabOption {
  value: string;
  label: string;
}

export const StatusTabs = ({
  tabs,
  value,
  onChange,
  label = "Filter by status",
}: {
  tabs: readonly TabOption[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) => (
  <div className="border-b border-slate-200 px-4 md:px-6">
    <nav aria-label={label} className="-mb-px flex gap-6 overflow-x-auto scrollbar-hide">
      {tabs.map((tab) => {
        const active = value === tab.value;
        return (
          <button
            key={tab.value}
            type="button"
            onClick={() => onChange(tab.value)}
            aria-pressed={active}
            className={cn(
              "whitespace-nowrap border-b-2 py-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
              active
                ? "border-primary text-primary"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  </div>
);

export const ListToolbar = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row md:items-center md:px-6">{children}</div>
);

export const SearchField = ({
  id,
  label,
  placeholder,
  value,
  onChange,
  onSubmit,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) => (
  <form
    role="search"
    className="relative flex-1 md:max-w-md"
    onSubmit={(e) => {
      e.preventDefault();
      onSubmit();
    }}
  >
    <label htmlFor={id} className="sr-only">
      {label}
    </label>
    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
    <input
      id={id}
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
    />
  </form>
);

export const SortSelect = ({
  id,
  value,
  options,
  onChange,
  showReset,
  onReset,
}: {
  id: string;
  value: string;
  options: readonly TabOption[];
  onChange: (value: string) => void;
  showReset?: boolean;
  onReset?: () => void;
}) => (
  <div className="flex items-center gap-2 md:ml-auto">
    <label htmlFor={id} className="whitespace-nowrap text-sm text-slate-500">
      <T k="list.sortBy" />
    </label>
    <div className="relative flex-1 md:flex-none">
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-3 pr-9 text-sm font-medium text-slate-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 md:w-52"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
    </div>
    {showReset && onReset && (
      <Button variant="ghost" onClick={onReset} className="h-10 gap-1.5 rounded-xl px-3 text-slate-600">
        <RotateCcw size={14} aria-hidden="true" /> <T k="list.reset" />
      </Button>
    )}
  </div>
);

/** Wraps list content: dims + spinner while refetching with previous data kept. */
export const ListBody = ({
  isLoading,
  isRefreshing,
  children,
}: {
  isLoading: boolean;
  isRefreshing: boolean;
  children: ReactNode;
}) => (
  <div className={cn("relative transition-opacity", isRefreshing && "opacity-60")} aria-busy={isLoading || isRefreshing}>
    {isRefreshing && <Loader2 className="absolute right-4 top-3 z-10 h-4 w-4 animate-spin text-primary" aria-label="Updating" />}
    {children}
  </div>
);

export const ErrorState = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <div role="alert" className="flex flex-col items-center gap-3 px-6 py-16 text-center">
    <AlertCircle className="h-8 w-8 text-rose-500" aria-hidden="true" />
    <p className="text-sm font-medium text-slate-900">{message}</p>
    <Button variant="outline" size="sm" className="rounded-xl" onClick={onRetry}>
      <T k="common.tryAgain" />
    </Button>
  </div>
);

export const EmptyState = ({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) => (
  <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
      <Icon size={22} aria-hidden="true" />
    </div>
    <div>
      <p className="text-sm font-medium text-slate-900">{title}</p>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
    </div>
    {action}
  </div>
);

/* --------------------------------- Tables --------------------------------- */

export const theadClass = "bg-slate-50/80";
export const headRowClass = "border-b border-slate-200 text-xs font-medium uppercase tracking-wide text-slate-500";
export const thFirstClass = "py-3 pl-6 pr-3 font-medium";
export const thClass = "px-3 py-3 font-medium";
export const thLastClass = "py-3 pl-3 pr-6";
export const rowClass = "group transition-colors hover:bg-slate-50/70";
export const viewLinkClass =
  "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

export const TableSkeletonRows = ({ rows = 5, columns }: { rows?: number; columns: number }) => (
  <>
    {Array.from({ length: rows }).map((_, i) => (
      <tr key={i}>
        {Array.from({ length: columns }).map((__, j) => (
          <td key={j} className={cn("py-4", j === 0 ? "pl-6 pr-3" : "px-3")}>
            <div className="h-4 animate-pulse rounded bg-slate-100" />
          </td>
        ))}
      </tr>
    ))}
  </>
);

export const MobileSkeletonItems = ({ rows = 4 }: { rows?: number }) => (
  <>
    {Array.from({ length: rows }).map((_, i) => (
      <li key={i} className="space-y-2 p-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
      </li>
    ))}
  </>
);

export const ListFooter = ({
  page,
  limit,
  rowCount,
  total,
  noun,
  isLoading,
  onPageChange,
}: {
  page: number;
  limit: number;
  rowCount: number;
  total: number;
  noun: string;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
}) => {
  if (total <= 0) return null;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const rangeStart = (page - 1) * limit + 1;
  const rangeEnd = Math.min((page - 1) * limit + rowCount, total);
  return (
    <footer className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row md:px-6">
      <p className="text-sm text-slate-500">
        <T k="list.showing" /> <span className="font-medium text-slate-900">{rowCount ? rangeStart : 0}</span>–
        <span className="font-medium text-slate-900">{rangeEnd}</span> <T k="list.of" />{" "}
        <span className="font-medium text-slate-900">{total}</span> {noun}
      </p>
      {totalPages > 1 && (
        <Pagination currentPage={page} totalPages={totalPages} isLoading={Boolean(isLoading)} onPageChange={onPageChange} />
      )}
    </footer>
  );
};

/** Converts `sortBy`/`sortOrder` URL params into a select value and back. */
export const sortValueFrom = (sorting: { id: string; desc: boolean }[]) =>
  sorting[0] ? `${sorting[0].id}:${sorting[0].desc ? "desc" : "asc"}` : "default";

/* ------------------------------ Slot date/time ----------------------------- */

const slotDateFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const slotTimeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Dhaka",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** Activity date (bold) + start time (muted), always in Asia/Dhaka. */
export const SlotWhen = ({
  start,
  end,
  className,
}: {
  start?: string | Date | null;
  end?: string | Date | null;
  className?: string;
}) => {
  if (!start) return <span className="text-sm text-slate-400">—</span>;
  const startDate = new Date(start);
  return (
    <span className={cn("block whitespace-nowrap leading-tight", className)}>
      <span className="block text-sm font-medium text-slate-900">{slotDateFmt.format(startDate)}</span>
      <span className="block text-xs text-slate-500">
        {slotTimeFmt.format(startDate)}
        {end ? ` – ${slotTimeFmt.format(new Date(end))}` : ""}
      </span>
    </span>
  );
};
