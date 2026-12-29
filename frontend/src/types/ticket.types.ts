import type { BookingStatus, PaymentStatus } from "./booking.types";

/** A3: the customer's QR e-ticket (GET /booking/:id/ticket). */
export interface ITicket {
  id: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  total_amount: number;
  seats: number;
  payment_reference: string | null;
  ticket_issued_at: string;
  checked_in_at: string | null;
  no_show_at: string | null;
  customer_name: string;
  /** Signed token carried in the QR code */
  token: string;
  /** Same token grouped for print / manual entry: CW-XXXX-XXXX-… */
  display_code: string;
  event: {
    id: string;
    title: string;
    location: string | null;
    images: string[];
    owner: { name: string; business_name: string | null; phone_number: string | null };
  };
  slot: { id: string; start_at: string; end_at: string; status: "OPEN" | "CANCELLED" };
}

/** Result of a check-in (scan or manual). */
export interface ICheckInResult {
  booking_id: string;
  reference: string | null;
  customer_name: string;
  seats: number;
  status: BookingStatus;
  event: { id: string; title: string };
  slot: { id: string; start_at: string; end_at: string; status: "OPEN" | "CANCELLED" };
  checked_in_at: string | null;
  checked_in_by_name: string | null;
  no_show_at: string | null;
}

export type SlotPhase = "UPCOMING" | "LIVE" | "ENDED";

export interface ICheckInSlot {
  id: string;
  start_at: string;
  end_at: string;
  status: "OPEN" | "CANCELLED";
  capacity: number;
  event: { id: string; title: string; location: string | null };
  phase: SlotPhase;
  bookings: number;
  guests: number;
  checked_in_bookings: number;
  checked_in_guests: number;
  no_shows: number;
  unpaid_bookings: number;
}

export interface ICheckInDay {
  date: string;
  slots: ICheckInSlot[];
  totals: { slots: number; guests: number; checked_in_guests: number; no_shows: number };
}

export interface IGuestRow {
  id: string;
  reference: string | null;
  customer: { name: string; phone_number: string | null; email: string };
  seats: number;
  status: BookingStatus;
  payment_status: PaymentStatus;
  total_amount: number;
  has_ticket: boolean;
  ticket_issued_at: string | null;
  checked_in_at: string | null;
  checked_in_by_name: string | null;
  no_show_at: string | null;
  can_check_in: boolean;
  check_in_blocker: string | null;
  can_mark_no_show: boolean;
}

export interface IGuestList {
  slot: Omit<ICheckInSlot, "phase" | "bookings" | "guests" | "checked_in_bookings" | "checked_in_guests" | "no_shows" | "unpaid_bookings">;
  bookings: IGuestRow[];
  summary: { bookings: number; guests: number; checked_in_guests: number; no_shows: number };
}

export type AttendanceAction = "CHECK_IN" | "NO_SHOW" | "UNDO";
