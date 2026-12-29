import { z } from "zod";

export const MAX_SEATS_PER_BOOKING = 50;

export const createBookingZodSchema = z.object({
  slot_id: z.uuid("Please choose a valid date and time"),
  seats: z
    .number("Seats must be a number")
    .int("Seats must be a whole number")
    .min(1, "At least 1 seat is required")
    .max(MAX_SEATS_PER_BOOKING, `You can book at most ${MAX_SEATS_PER_BOOKING} seats at once`),
  payment_method: z.enum(["BKASH", "NAGAD", "ROCKET", "STRIPE"]).optional(),
});

export type ICreateBookingPayload = z.infer<typeof createBookingZodSchema>;
