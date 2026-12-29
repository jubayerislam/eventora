export type SlotStatus = "OPEN" | "CANCELLED";

/** A bookable date/time of an event. Times are UTC ISO strings; show them in Asia/Dhaka. */
export interface IEventSlot {
  id: string;
  event_id: string;
  start_at: string;
  end_at: string;
  capacity: number;
  remaining_seats: number;
  booked_seats: number;
  status: SlotStatus;
  createdAt?: string;
  updatedAt?: string;
  /** Owner / admin listing only: PENDING + CONFIRMED bookings on this slot */
  active_bookings?: number;
}

/** GET /slots/:id — public slot details for the booking page */
export interface ISlotDetails extends IEventSlot {
  bookable: boolean;
  event: {
    id: string;
    title: string;
    location: string | null;
    images: string[];
    per_person_price: number;
  };
}

/** One slot in local Cox's Bazar time (Asia/Dhaka). */
export interface ICreateSlotInput {
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm (24h) */
  start_time: string;
  /** HH:mm (24h); earlier than start_time means the next day */
  end_time?: string;
  duration_minutes?: number;
  capacity?: number;
}

export interface IRecurringSlotsInput {
  start_date: string;
  end_date: string;
  /** 0 = Sunday … 6 = Saturday */
  days_of_week: number[];
  times: string[];
  duration_minutes: number;
  capacity?: number;
}

export interface IUpdateSlotInput {
  date?: string;
  start_time?: string;
  end_time?: string;
  duration_minutes?: number;
  capacity?: number;
}

export interface ICreateSlotsResult {
  created: number;
  skipped_duplicates: number;
  skipped_past?: number;
  slots: IEventSlot[];
}

export interface ICancelSlotResult {
  slot_id: string;
  deleted: boolean;
  cancelled: boolean;
  cancelled_bookings: number;
  refund_failed: number;
}
