/**
 * Slot date/time helpers. Slots are stored in UTC and always shown in Cox's Bazar time
 * (Asia/Dhaka, fixed UTC+06:00, no daylight saving) so server and browser render the same text.
 */
export const SLOT_TIME_ZONE = "Asia/Dhaka";
const OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const toDate = (value: string | number | Date) => (value instanceof Date ? value : new Date(value));

/** "2026-12-27" — the Asia/Dhaka calendar day of an instant. */
export const dhakaDateKey = (value: string | number | Date) =>
  new Date(toDate(value).getTime() + OFFSET_MS).toISOString().slice(0, 10);

/** "06:00" — the Asia/Dhaka 24h time of an instant. */
export const dhakaTimeKey = (value: string | number | Date) =>
  new Date(toDate(value).getTime() + OFFSET_MS).toISOString().slice(11, 16);

/** Today's Asia/Dhaka date key. */
export const todayDhakaKey = () => dhakaDateKey(new Date());

/** Adds whole days to a YYYY-MM-DD key. */
export const addDaysToKey = (key: string, days: number) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
};

/** 0 = Sunday … 6 = Saturday for a YYYY-MM-DD key. */
export const weekdayOfKey = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay();

const fmt = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: SLOT_TIME_ZONE, ...options });

const timeFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: SLOT_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const dayMonthFmt = fmt({ day: "numeric", month: "short" });
const longDateFmt = fmt({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
const fullDateFmt = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" });

/** "6:00 AM" */
export const formatSlotTime = (value: string | number | Date) => timeFmt.format(toDate(value));

/** "27 Dec" */
export const formatSlotDayMonth = (value: string | number | Date) => dayMonthFmt.format(toDate(value));

/** "Sun, 27 Dec 2026" */
export const formatSlotDate = (value: string | number | Date) => longDateFmt.format(toDate(value));

/** "Sunday, 27 December 2026" */
export const formatSlotDateLong = (value: string | number | Date) => fullDateFmt.format(toDate(value));

/** "27 Dec, 6:00 AM" (compact, for cards) */
export const formatSlotShort = (value: string | number | Date) =>
  `${formatSlotDayMonth(value)}, ${formatSlotTime(value)}`;

/** "6:00 AM – 7:30 AM" */
export const formatSlotRange = (start: string | number | Date, end: string | number | Date) => {
  const sameDay = dhakaDateKey(start) === dhakaDateKey(end);
  return sameDay
    ? `${formatSlotTime(start)} – ${formatSlotTime(end)}`
    : `${formatSlotTime(start)} – ${formatSlotShort(end)}`;
};

/** Duration as "1 h 30 min" */
export const formatDuration = (start: string | number | Date, end: string | number | Date) => {
  const minutes = Math.max(0, Math.round((toDate(end).getTime() - toDate(start).getTime()) / 60000));
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  const mins = minutes % 60;
  return [days ? `${days} d` : "", hours ? `${hours} h` : "", mins ? `${mins} min` : ""].filter(Boolean).join(" ") || "0 min";
};

/** "December 2026" for a "YYYY-MM" month key. */
export const formatMonthKey = (monthKey: string) => monthFmt.format(new Date(`${monthKey}-01T00:00:00Z`));

/** Shift a "YYYY-MM" month key by n months. */
export const addMonths = (monthKey: string, n: number) => {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + n, 1));
  return date.toISOString().slice(0, 7);
};

/**
 * Calendar grid (weeks starting Sunday) for a "YYYY-MM" month: date keys, `null` for the padding cells.
 */
export const monthGrid = (monthKey: string): (string | null)[] => {
  const first = `${monthKey}-01`;
  const lead = weekdayOfKey(first);
  const [y, m] = monthKey.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${monthKey}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};

export const WEEKDAYS = [
  { value: 0, short: "Sun", label: "Sunday" },
  { value: 1, short: "Mon", label: "Monday" },
  { value: 2, short: "Tue", label: "Tuesday" },
  { value: 3, short: "Wed", label: "Wednesday" },
  { value: 4, short: "Thu", label: "Thursday" },
  { value: 5, short: "Fri", label: "Friday" },
  { value: 6, short: "Sat", label: "Saturday" },
] as const;
