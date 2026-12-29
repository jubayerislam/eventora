/**
 * Pure helpers for event slots (A1). No database access here, so everything is unit-tested.
 *
 * Times are entered by owners in Cox's Bazar local time (Asia/Dhaka) and stored in UTC.
 * Asia/Dhaka is a fixed UTC+06:00 offset with no daylight saving time (since 2009),
 * so the conversion is plain arithmetic and does not depend on the server's timezone.
 */

export const SLOT_TIMEZONE = "Asia/Dhaka";
export const DHAKA_OFFSET_MINUTES = 6 * 60;
export const MAX_SLOTS_PER_REQUEST = 200;

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const OFFSET_MS = DHAKA_OFFSET_MINUTES * MINUTE_MS;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const isValidLocalDate = (value: string): boolean => {
    const match = DATE_RE.exec(value);
    if (!match) return false;
    const [, y, m, d] = match.map(Number) as [number, number, number, number];
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

export const isValidLocalTime = (value: string): boolean => TIME_RE.test(value);

/** Midnight (00:00 Asia/Dhaka) of a local calendar date, as a UTC Date. */
const localMidnightUtc = (localDate: string): Date => {
    const [y, m, d] = localDate.split("-").map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d) - OFFSET_MS);
};

/** "2026-12-27" + "06:00" (Asia/Dhaka) → UTC Date (2026-12-27T00:00:00Z). */
export const dhakaLocalToUtc = (localDate: string, localTime: string): Date => {
    if (!isValidLocalDate(localDate)) throw new RangeError(`Invalid date "${localDate}" (expected YYYY-MM-DD)`);
    if (!isValidLocalTime(localTime)) throw new RangeError(`Invalid time "${localTime}" (expected HH:mm)`);
    const [hh, mm] = localTime.split(":").map(Number) as [number, number];
    return new Date(localMidnightUtc(localDate).getTime() + (hh * 60 + mm) * MINUTE_MS);
};

/** Day of week (0 = Sunday … 6 = Saturday) of a UTC instant, in Asia/Dhaka. */
export const dhakaWeekday = (instant: Date): number => new Date(instant.getTime() + OFFSET_MS).getUTCDay();

/** Local calendar date "YYYY-MM-DD" (Asia/Dhaka) of a UTC instant. */
export const dhakaDateKey = (instant: Date): string => new Date(instant.getTime() + OFFSET_MS).toISOString().slice(0, 10);

/** Local time "HH:mm" (Asia/Dhaka) of a UTC instant. */
export const dhakaTimeKey = (instant: Date): string => new Date(instant.getTime() + OFFSET_MS).toISOString().slice(11, 16);

export interface IRecurringSlotInput {
    /** First local date, inclusive (YYYY-MM-DD, Asia/Dhaka) */
    start_date: string;
    /** Last local date, inclusive (YYYY-MM-DD, Asia/Dhaka) */
    end_date: string;
    /** 0 = Sunday … 6 = Saturday */
    days_of_week: number[];
    /** Local start times "HH:mm" */
    times: string[];
    duration_minutes: number;
}

export interface IGeneratedSlot {
    start_at: Date;
    end_at: Date;
}

export interface IRecurringSlotResult {
    slots: IGeneratedSlot[];
    /** Candidates skipped because a slot with the same start already exists (or was listed twice) */
    skippedDuplicates: number;
    /** Candidates skipped because they start in the past */
    skippedPast: number;
}

export class SlotGenerationError extends Error {}

/**
 * Expands a recurring schedule into concrete slots.
 * - dates are walked in Asia/Dhaka local time, start/end stored as UTC;
 * - only the given weekdays are used; duplicate times are collapsed;
 * - slots whose start already exists (`existingStarts`, epoch ms) are skipped, as are past slots;
 * - throws SlotGenerationError when more than `max` new slots would be created (nothing is created then).
 */
export const generateRecurringSlots = (
    input: IRecurringSlotInput,
    options: { existingStarts?: Iterable<number>; now?: Date; max?: number } = {},
): IRecurringSlotResult => {
    const max = options.max ?? MAX_SLOTS_PER_REQUEST;
    const now = (options.now ?? new Date()).getTime();

    if (!isValidLocalDate(input.start_date) || !isValidLocalDate(input.end_date)) {
        throw new SlotGenerationError("start_date and end_date must be valid dates (YYYY-MM-DD)");
    }
    if (input.end_date < input.start_date) {
        throw new SlotGenerationError("end_date must be on or after start_date");
    }
    if (!Number.isInteger(input.duration_minutes) || input.duration_minutes <= 0) {
        throw new SlotGenerationError("duration_minutes must be a positive whole number");
    }
    const days = new Set(input.days_of_week);
    if (days.size === 0 || [...days].some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
        throw new SlotGenerationError("days_of_week must contain values between 0 (Sunday) and 6 (Saturday)");
    }
    const times = [...new Set(input.times)].sort();
    if (times.length === 0 || times.some((t) => !isValidLocalTime(t))) {
        throw new SlotGenerationError("times must contain HH:mm values");
    }

    const seen = new Set<number>(options.existingStarts ?? []);
    const slots: IGeneratedSlot[] = [];
    let skippedDuplicates = 0;
    let skippedPast = 0;

    const durationMs = input.duration_minutes * MINUTE_MS;
    const lastMidnight = localMidnightUtc(input.end_date).getTime();

    for (let midnight = localMidnightUtc(input.start_date).getTime(); midnight <= lastMidnight; midnight += DAY_MS) {
        // local midnight + offset = the local calendar day expressed in UTC fields
        const weekday = new Date(midnight + OFFSET_MS).getUTCDay();
        if (!days.has(weekday)) continue;

        for (const time of times) {
            const [hh, mm] = time.split(":").map(Number) as [number, number];
            const start = midnight + (hh * 60 + mm) * MINUTE_MS;

            if (start <= now) {
                skippedPast++;
                continue;
            }
            if (seen.has(start)) {
                skippedDuplicates++;
                continue;
            }
            seen.add(start);

            if (slots.length >= max) {
                throw new SlotGenerationError(
                    `This schedule creates more than ${max} slots. Please choose a shorter date range or fewer times.`,
                );
            }
            slots.push({ start_at: new Date(start), end_at: new Date(start + durationMs) });
        }
    }

    return { slots, skippedDuplicates, skippedPast };
};

// ---------------------------------------------------------------------------
// Seat accounting
// ---------------------------------------------------------------------------

export type SlotStatusValue = "OPEN" | "CANCELLED";

export interface ISlotSeatState {
    capacity: number;
    remaining_seats: number;
    status: SlotStatusValue;
    start_at: Date;
}

export const bookedSeatsOf = (slot: Pick<ISlotSeatState, "capacity" | "remaining_seats">): number =>
    Math.max(0, slot.capacity - slot.remaining_seats);

/**
 * Why a slot cannot take `seats` more seats right now (null = bookable).
 * Mirrors the guarded `updateMany` WHERE clause used in the booking transaction (see `slotSeatGuard`).
 */
export const slotUnavailableReason = (
    slot: ISlotSeatState,
    seats: number,
    now: Date = new Date(),
): null | "cancelled" | "started" | "sold_out" | "not_enough_seats" => {
    if (slot.status !== "OPEN") return "cancelled";
    if (slot.start_at.getTime() <= now.getTime()) return "started";
    if (slot.remaining_seats <= 0) return "sold_out";
    if (slot.remaining_seats < seats) return "not_enough_seats";
    return null;
};

/**
 * The atomic seat guard: a booking may only decrement `remaining_seats` when the slot is OPEN,
 * has not started yet and still has enough seats. Used as `updateMany({ where })` inside the transaction,
 * so two concurrent requests can never overbook (the second one matches 0 rows).
 */
export const slotSeatGuard = (slotId: string, seats: number, now: Date = new Date()) => ({
    id: slotId,
    status: "OPEN" as const,
    start_at: { gt: now },
    remaining_seats: { gte: seats },
});

/**
 * New capacity / remaining seats for a capacity change. Booked seats are preserved;
 * capacity can never go below them.
 */
export const planCapacityChange = (
    slot: Pick<ISlotSeatState, "capacity" | "remaining_seats">,
    nextCapacity: number,
): { ok: true; capacity: number; remaining_seats: number } | { ok: false; booked: number } => {
    const booked = bookedSeatsOf(slot);
    if (!Number.isInteger(nextCapacity) || nextCapacity < booked) return { ok: false, booked };
    return { ok: true, capacity: nextCapacity, remaining_seats: nextCapacity - booked };
};

const labelFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: SLOT_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
});

/** "27 Dec 2026, 6:00 am" in Asia/Dhaka — for e-mails and the Stripe line item. */
export const formatSlotLabel = (instant: Date): string => labelFormatter.format(instant);
