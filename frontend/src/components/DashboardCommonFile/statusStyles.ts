/**
 * Shared status → badge colour tokens for dashboards, so every table uses the
 * same colours for the same state. Colours meet WCAG AA on their tinted backgrounds.
 */
const STATUS_CLASSES: Record<string, string> = {
  // booking
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  PROCESSING: "bg-sky-50 text-sky-800 border-sky-200",
  PAYMENT_SUBMITTED: "bg-sky-50 text-sky-800 border-sky-200",
  CONFIRMED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  COMPLETED: "bg-indigo-50 text-indigo-800 border-indigo-200",
  CANCELLED: "bg-rose-50 text-rose-800 border-rose-200",
  // event / review
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  // payment
  PAID: "bg-emerald-50 text-emerald-800 border-emerald-200",
  UNPAID: "bg-amber-50 text-amber-800 border-amber-200",
  FAILED: "bg-rose-50 text-rose-800 border-rose-200",
  REFUNDED: "bg-slate-100 text-slate-700 border-slate-200",
};

export const statusBadgeClass = (status?: string | null) =>
  `border hover:bg-[unset] ${STATUS_CLASSES[(status ?? "").toUpperCase()] ?? "bg-slate-100 text-slate-700 border-slate-200"}`;

/** Locale/timezone-stable date formatting (avoids SSR/CSR hydration mismatch). */
export const formatDhakaDate = (
  value: string | number | Date | null | undefined,
  opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
) => (value ? new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", ...opts }) : "—");

export const formatBDT = (value: number | null | undefined) => `৳${(value ?? 0).toLocaleString("en-US")}`;
