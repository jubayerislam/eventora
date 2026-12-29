import { BookingStatus, PaymentMethod, PaymentStatus } from "../../../generated/prisma/enums.js";

export interface ICreateBooking {
    /** The time slot to book (required unless the event has exactly one future open slot) */
    slot_id?: string | undefined;
    /** Backward compatibility only */
    event_id?: string | undefined;
    seats: number;
    /** BKASH / NAGAD / ROCKET → QR checkout (A2); STRIPE (default) → Stripe Checkout */
    payment_method?: PaymentMethod | undefined;
}

export interface IBookingFilters {
    searchTerm?: string | undefined;
    status?: BookingStatus | undefined;
    payment_status?: PaymentStatus | undefined;
}
