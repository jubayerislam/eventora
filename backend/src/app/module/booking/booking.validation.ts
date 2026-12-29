import { z } from "zod";
import { BookingStatus, PaymentMethod } from "../../../generated/prisma/enums.js";

const createBookingValidationSchema = z
    .object({
        slot_id: z.uuid({ message: "Invalid slot ID format" }).optional(),
        /** Backward compatibility: accepted only when the event has exactly one future open slot */
        event_id: z.uuid({ message: "Invalid Event ID format" }).optional(),
        seats: z.coerce
            .number()
            .int({ message: "Seats must be a whole number" })
            .positive({ message: "Seats must be at least 1" })
            .max(100, { message: "You can book at most 100 seats at once" }),
        payment_method: z.enum(PaymentMethod, { message: "Invalid payment method" }).optional(),
    })
    .refine((value) => Boolean(value.slot_id || value.event_id), {
        message: "slot_id required",
        path: ["slot_id"],
    });

const updateBookingStatusValidationSchema = z.object({
    status: z.enum(BookingStatus),
});

export const BookingValidation = {
    createBookingValidationSchema,
    updateBookingStatusValidationSchema,
};
