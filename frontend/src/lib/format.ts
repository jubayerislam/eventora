/** Locale/timezone-stable date helpers (avoid SSR/CSR hydration mismatches). */
const TIME_ZONE = "Asia/Dhaka";
const LOCALE = "en-US";

const toDate = (value: string | number | Date | null | undefined) => {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatDate = (
  value: string | number | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "long", day: "numeric" },
  fallback = "N/A",
) => {
  const date = toDate(value);
  return date ? date.toLocaleDateString(LOCALE, { timeZone: TIME_ZONE, ...options }) : fallback;
};

export const formatDateTime = (
  value: string | number | Date | null | undefined,
  fallback = "N/A",
) => {
  const date = toDate(value);
  return date
    ? date.toLocaleString(LOCALE, {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : fallback;
};

/** `****1234` style masking for bank accounts and similar identifiers. */
export const maskAccountNumber = (value: string | null | undefined, visible = 4) => {
  if (!value) return "N/A";
  const clean = value.replace(/\s+/g, "");
  if (clean.length <= visible) return clean;
  return `${"*".repeat(Math.min(clean.length - visible, 8))}${clean.slice(-visible)}`;
};
