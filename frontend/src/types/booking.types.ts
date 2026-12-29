import type { CancellationPolicy, IPaymentSubmission, PaymentMethod, PaymentReceiver, RefundStatus } from "./payment.types";

export interface ICreateBookingPayload {
  slot_id: string;
  seats: number;
  /** BKASH / NAGAD / ROCKET → QR checkout page; STRIPE (default) → Stripe Checkout */
  payment_method?: PaymentMethod;
}

/** The date/time the booking is for (UTC ISO; display in Asia/Dhaka). */
export interface IBookingSlot {
  id: string;
  start_at: string;
  end_at: string;
  status: "OPEN" | "CANCELLED";
}

export interface IBookingCustomer {
  id: string;
  name: string;
  email: string;
  profile_picture: string | null;
}

export interface IBookingEvent {
  id: string;
  title: string;
  location: string;
  images: string[];
  per_person_price: number;
  status: string;
  cancellation_policy?: CancellationPolicy | null;
}

export type BookingStatus = "PENDING" | "PAYMENT_SUBMITTED" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "PROCESSING";
export type PaymentStatus = "PAID" | "UNPAID" | "FAILED" | "REFUNDED";

export interface IBooking {
  id: string;
  event_id: string;
  slot_id: string;
  customer_id: string;
  seats: number;
  total_amount: number;
  status: BookingStatus;
  payment_status: PaymentStatus;
  expires_at?: string | null;
  /** A2: reference written in the mobile-banking app (CW-XXXXXX) */
  payment_reference?: string | null;
  cancelled_at?: string | null;
  cancelled_by_role?: "ADMIN" | "OWNER" | "CUSTOMER" | null;
  refund_amount?: number | null;
  refund_percent?: number | null;
  refund_status?: RefundStatus | null;
  refund_to_number?: string | null;
  refund_trx_id?: string | null;
  refunded_at?: string | null;
  /** A3: QR e-ticket & check-in */
  ticket_issued_at?: string | null;
  checked_in_at?: string | null;
  no_show_at?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IPayment {
  id: string;
  booking_id: string;
  amount: number;
  transaction_id: string;
  stripe_event_id: string | null;
  status: PaymentStatus;
  method?: PaymentMethod | null;
  receiver?: PaymentReceiver | null;
  payment_gateway_data: unknown;
  createdAt: string;
  updatedAt: string;
}

export interface IBookingListItem extends IBooking {
  customer: IBookingCustomer;
  event: IBookingEvent;
  slot?: IBookingSlot | null;
  payment: IPayment | null;
  payment_submissions?: IPaymentSubmission[];
}

export interface IBookingsListData {
  meta: {
    page: number;
    limit: number;
    total: number;
  };
  data: IBookingListItem[];
}

export interface ICreateBookingResponse {
  booking: IBooking;
  payment: IPayment;
  /** Stripe Checkout URL (card payments). */
  paymentUrl: string | null;
  /** QR checkout page for bKash / Nagad / Rocket bookings. Both null → free event, already confirmed. */
  checkoutUrl?: string | null;
}

export type IBookingDetailsData = IBookingListItem;
