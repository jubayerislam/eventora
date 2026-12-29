import { z } from "zod";
import { isValidLocalDate, isValidLocalTime, MAX_SLOTS_PER_REQUEST } from "../../utils/slotSchedule.js";

/** Local (Asia/Dhaka) calendar date, YYYY-MM-DD */
const localDate = z.string().trim().refine(isValidLocalDate, { message: "Date must be a valid YYYY-MM-DD date" });
/** Local (Asia/Dhaka) time, 24h HH:mm */
const localTime = z.string().trim().refine(isValidLocalTime, { message: "Time must be HH:mm (24 hour)" });

const capacity = z.coerce.number().int().positive({ message: "Capacity must be at least 1" }).max(100000);
/** Up to 7 days, so multi-day camps / overnight trips fit in one slot */
const durationMinutes = z.coerce.number().int().min(5, { message: "Duration must be at least 5 minutes" }).max(7 * 24 * 60);
/** ISO-8601 instant with an explicit offset (e.g. 2026-12-27T06:00:00+06:00 or ...Z) */
const isoInstant = z.iso.datetime({ offset: true, message: "Must be an ISO date-time with timezone offset" });

/**
 * One slot, in either form:
 *  - local:   { date: "2026-12-27", start_time: "06:00", end_time?: "08:00" | duration_minutes?: 120, capacity? }
 *  - instant: { start_at: ISO, end_at: ISO, capacity? }
 * Without end_time / duration_minutes the slot is 2 hours long. Capacity defaults to the event's capacity.
 */
const localSlot = z.object({
    date: localDate,
    start_time: localTime,
    end_time: localTime.optional(),
    duration_minutes: durationMinutes.optional(),
    capacity: capacity.optional(),
});

const instantSlot = z.object({
    start_at: isoInstant,
    end_at: isoInstant,
    capacity: capacity.optional(),
});

export const slotInputSchema = z.union([localSlot, instantSlot]);

/** POST /event/:id/slots — a single slot, an array of slots, or { slots: [...] } */
export const createSlotsValidationSchema = z
    .union([
        slotInputSchema.transform((slot) => [slot]),
        z.array(slotInputSchema),
        z.object({ slots: z.array(slotInputSchema) }).transform((value) => value.slots),
    ])
    .refine((slots) => slots.length >= 1, { message: "At least one slot is required" })
    .refine((slots) => slots.length <= MAX_SLOTS_PER_REQUEST, {
        message: `At most ${MAX_SLOTS_PER_REQUEST} slots per request`,
    });

/** POST /event/:id/slots/recurring */
export const createRecurringSlotsValidationSchema = z
    .object({
        start_date: localDate,
        end_date: localDate,
        days_of_week: z
            .array(z.coerce.number().int().min(0).max(6))
            .min(1, { message: "Choose at least one weekday" })
            .max(7),
        times: z.array(localTime).min(1, { message: "Add at least one start time" }).max(24),
        duration_minutes: durationMinutes,
        capacity: capacity.optional(),
    })
    .refine((value) => value.end_date >= value.start_date, {
        message: "end_date must be on or after start_date",
        path: ["end_date"],
    });

/** PATCH /slots/:id — time (either form) and/or capacity */
export const updateSlotValidationSchema = z
    .object({
        date: localDate.optional(),
        start_time: localTime.optional(),
        end_time: localTime.optional(),
        duration_minutes: durationMinutes.optional(),
        start_at: isoInstant.optional(),
        end_at: isoInstant.optional(),
        capacity: capacity.optional(),
    })
    .refine((v) => !(v.date || v.start_time) || Boolean(v.date && v.start_time), {
        message: "date and start_time must be sent together",
        path: ["start_time"],
    })
    .refine((v) => !(v.start_at || v.end_at) || Boolean(v.start_at && v.end_at), {
        message: "start_at and end_at must be sent together",
        path: ["end_at"],
    })
    .refine((v) => !(v.date && v.start_at), { message: "Send either date/start_time or start_at/end_at", path: ["start_at"] })
    .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Nothing to update" });

/** GET /event/:id/slots?from&to — ISO date-times or YYYY-MM-DD (local day start) */
export const listSlotsQuerySchema = z.object({
    from: z.union([localDate, isoInstant]).optional(),
    to: z.union([localDate, isoInstant]).optional(),
});

export type TSlotInput = z.infer<typeof slotInputSchema>;
export type TRecurringSlotsInput = z.infer<typeof createRecurringSlotsValidationSchema>;
export type TUpdateSlotInput = z.infer<typeof updateSlotValidationSchema>;
export type TListSlotsQuery = z.infer<typeof listSlotsQuerySchema>;
