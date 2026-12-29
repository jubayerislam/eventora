/** A2 / A6 — bKash / Nagad / Rocket QR payments and refunds. */

export type PaymentMethod = "BKASH" | "NAGAD" | "ROCKET" | "STRIPE";
export type QrMethod = Exclude<PaymentMethod, "STRIPE">;
export type PaymentReceiver = "OWNER" | "PLATFORM";
export type PaymentAccountType = "PERSONAL" | "MERCHANT" | "AGENT";
export type PaymentAccountStatus = "PENDING" | "APPROVED" | "REJECTED";
export type PaymentSubmissionStatus = "SUBMITTED" | "CONFIRMED" | "REJECTED";
export type RefundStatus = "PENDING" | "REFUNDED";
export type CancellationPolicy = "FLEXIBLE" | "MODERATE" | "STRICT";

export interface IPaymentSettings {
  id: string;
  enabled_methods: PaymentMethod[];
  allowed_account_types: PaymentAccountType[];
  receiver_mode: PaymentReceiver;
  hold_minutes: number;
  verify_hours: number;
  screenshot_required: boolean;
  instructions: string | null;
  default_cancellation_policy: CancellationPolicy;
  updatedAt: string;
  pending_owner_accounts?: number;
  platform_accounts?: number;
}

export type IUpdatePaymentSettings = Partial<
  Pick<
    IPaymentSettings,
    | "enabled_methods"
    | "allowed_account_types"
    | "receiver_mode"
    | "hold_minutes"
    | "verify_hours"
    | "screenshot_required"
    | "instructions"
    | "default_cancellation_policy"
  >
>;

export interface IPaymentAccount {
  id: string;
  owner_id: string | null;
  method: QrMethod;
  account_type: PaymentAccountType;
  number: string;
  holder_name: string;
  qr_image_url: string | null;
  status: PaymentAccountStatus;
  reject_reason: string | null;
  reviewed_at: string | null;
  is_active: boolean;
  createdAt: string;
  updatedAt: string;
  owner: { id: string; name: string; email: string; business_name: string | null; isApproved: boolean } | null;
}

export interface IPaged<T> {
  meta: { page: number; limit: number; total: number };
  data: T[];
}

export interface ICancellationTier {
  label: string;
  percent: number;
}

export interface IEventPaymentOptions {
  qr_methods: { method: QrMethod; label: string; account_type: PaymentAccountType }[];
  stripe_enabled: boolean;
  hold_minutes: number;
  screenshot_required: boolean;
  receiver_mode: PaymentReceiver;
  cancellation_policy: CancellationPolicy;
  cancellation_tiers: ICancellationTier[];
}

export interface IPaymentSubmission {
  id: string;
  method: QrMethod;
  trx_id: string;
  sender_number: string;
  amount_claimed: number;
  screenshot_url: string | null;
  status: PaymentSubmissionStatus;
  reject_reason: string | null;
  verified_at: string | null;
  createdAt: string;
}

export interface IPaymentInstructions {
  booking: {
    id: string;
    status: string;
    payment_status: string;
    seats: number;
    total_amount: number;
    expires_at: string | null;
    payment_reference: string | null;
    event: { id: string; title: string; location: string | null; image: string | null };
    slot: { id: string; start_at: string; end_at: string };
  };
  amount: number;
  currency: string;
  reference: string;
  expires_at: string | null;
  server_time: string;
  receiver_mode: PaymentReceiver;
  screenshot_required: boolean;
  instructions: string | null;
  stripe_enabled: boolean;
  preferred_method: PaymentMethod | null;
  methods: {
    method: QrMethod;
    label: string;
    account: { id: string; method: QrMethod; account_type: PaymentAccountType; number: string; holder_name: string; qr_image_url: string | null };
    steps: string[];
  }[];
  submissions: IPaymentSubmission[];
  cancellation_policy: CancellationPolicy;
  cancellation_tiers: ICancellationTier[];
}

export interface ISubmissionListItem extends IPaymentSubmission {
  can_verify: boolean;
  overdue: boolean;
  account: { id: string; method: QrMethod; account_type: PaymentAccountType; number: string; holder_name: string } | null;
  booking: {
    id: string;
    status: string;
    payment_status: string;
    payment_reference: string | null;
    total_amount: number;
    seats: number;
    createdAt: string;
    customer: { id: string; name: string; email: string; phone_number: string | null };
    event: { id: string; title: string; owner: { id: string; name: string; business_name: string | null } };
    slot: { id: string; start_at: string; end_at: string };
    payment: { id: string; method: PaymentMethod | null; receiver: PaymentReceiver | null; status: string } | null;
  };
}

export interface ISubmissionList extends IPaged<ISubmissionListItem> {
  verify_hours: number;
}

export interface IRefundListItem {
  id: string;
  status: string;
  payment_status: string;
  payment_reference: string | null;
  total_amount: number;
  seats: number;
  cancelled_at: string | null;
  cancelled_by_role: "ADMIN" | "OWNER" | "CUSTOMER" | null;
  refund_amount: number | null;
  refund_percent: number | null;
  refund_status: RefundStatus | null;
  refund_to_number: string | null;
  refund_trx_id: string | null;
  refund_note: string | null;
  refunded_at: string | null;
  can_mark_refunded: boolean;
  customer: { id: string; name: string; email: string; phone_number: string | null };
  event: { id: string; title: string; owner: { id: string; name: string; business_name: string | null } };
  slot: { id: string; start_at: string; end_at: string };
  payment: { id: string; method: PaymentMethod | null; receiver: PaymentReceiver | null; amount: number; status: string } | null;
  payment_submissions: { trx_id: string; sender_number: string; method: QrMethod }[];
}

export interface IRefundList extends IPaged<IRefundListItem> {
  summary: { pending_count: number; pending_amount: number };
}

export interface IRefundPreview {
  booking_id: string;
  status: string;
  can_cancel: boolean;
  reason: string | null;
  paid_amount: number;
  refund_amount: number;
  refund_percent: number;
  tier: "EARLY" | "MIDDLE" | "LATE" | "STARTED" | "NOT_CUSTOMER";
  hours_before_start: number;
  policy: CancellationPolicy;
  tiers: ICancellationTier[];
  method: PaymentMethod | null;
  automatic: boolean;
}

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  BKASH: "bKash",
  NAGAD: "Nagad",
  ROCKET: "Rocket",
  STRIPE: "Card",
};

export const ACCOUNT_TYPE_LABEL: Record<PaymentAccountType, string> = {
  PERSONAL: "Personal",
  MERCHANT: "Merchant",
  AGENT: "Agent",
};

export const POLICY_LABEL: Record<CancellationPolicy, string> = {
  FLEXIBLE: "Flexible",
  MODERATE: "Moderate",
  STRICT: "Strict",
};
