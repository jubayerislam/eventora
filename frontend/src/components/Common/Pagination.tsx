import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

type PageItem = number | "ellipsis-start" | "ellipsis-end";

/** Returns a compact page window, e.g. 1 … 4 5 6 … 30 */
export function getPageWindow(currentPage: number, totalPages: number, siblings = 1): PageItem[] {
  const totalSlots = siblings * 2 + 5; // first, last, current, 2 ellipses + siblings
  if (totalPages <= totalSlots) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const left = Math.max(currentPage - siblings, 2);
  const right = Math.min(currentPage + siblings, totalPages - 1);
  const items: PageItem[] = [1];

  if (left > 2) items.push("ellipsis-start");
  else for (let p = 2; p < left; p++) items.push(p);

  for (let p = left; p <= right; p++) items.push(p);

  if (right < totalPages - 1) items.push("ellipsis-end");
  else for (let p = right + 1; p < totalPages; p++) items.push(p);

  items.push(totalPages);
  return items;
}

const navBtn =
  "inline-flex items-center gap-1 rounded-full px-4 h-10 text-xs font-black uppercase tracking-widest text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 transition-colors";

export const Pagination = ({
  currentPage,
  totalPages,
  isLoading,
  onPageChange,
  label = "Pagination",
}: {
  currentPage: number;
  totalPages: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  label?: string;
}) => {
  if (!Number.isFinite(totalPages) || totalPages <= 1) {
    return null;
  }

  const safeCurrent = Math.min(Math.max(1, Number.isFinite(currentPage) ? currentPage : 1), totalPages);
  const items = getPageWindow(safeCurrent, totalPages);

  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-8">
      <button
        type="button"
        onClick={() => onPageChange(safeCurrent - 1)}
        disabled={isLoading || safeCurrent <= 1}
        className={navBtn}
        aria-label="Previous page"
      >
        <ChevronLeft size={14} aria-hidden="true" />
        <span className="hidden sm:inline">Prev</span>
      </button>

      <ul className="flex items-center gap-1 px-2 py-1.5 bg-slate-50 rounded-full border border-slate-100">
        {items.map((item) =>
          typeof item === "number" ? (
            <li key={item}>
              <button
                type="button"
                onClick={() => onPageChange(item)}
                disabled={isLoading}
                aria-label={`Page ${item}`}
                aria-current={item === safeCurrent ? "page" : undefined}
                className={cn(
                  "h-9 min-w-9 px-2 rounded-full text-xs font-black transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait",
                  item === safeCurrent
                    ? "bg-primary text-primary-foreground shadow-lg"
                    : "text-slate-600 hover:bg-white hover:text-primary hover:shadow-sm"
                )}
              >
                {item}
              </button>
            </li>
          ) : (
            <li key={item} aria-hidden="true" className="px-1 text-slate-400 text-xs font-black select-none">
              …
            </li>
          )
        )}
      </ul>

      <button
        type="button"
        onClick={() => onPageChange(safeCurrent + 1)}
        disabled={isLoading || safeCurrent >= totalPages}
        className={navBtn}
        aria-label="Next page"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight size={14} aria-hidden="true" />
      </button>
    </nav>
  );
};
