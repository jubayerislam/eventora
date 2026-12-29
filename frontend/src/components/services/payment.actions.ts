"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type {
  IEventPaymentOptions,
  IPaged,
  IPaymentAccount,
  IPaymentInstructions,
  IPaymentSettings,
  IRefundList,
  IRefundListItem,
  IRefundPreview,
  ISubmissionList,
  IUpdatePaymentSettings,
} from "@/types/payment.types";

const enc = encodeURIComponent;
const multipart = { headers: { "Content-Type": "multipart/form-data" } };

// ---- settings (admin) ----
export async function getPaymentSettingsAction(): Promise<ApiResult<IPaymentSettings>> {
  return safeRequest(() => httpClient.get<IPaymentSettings>("/payment-settings"), "Failed to load payment settings");
}

export async function updatePaymentSettingsAction(payload: IUpdatePaymentSettings): Promise<ApiResult<IPaymentSettings>> {
  return safeRequest(() => httpClient.patch<IPaymentSettings>("/payment-settings", payload), "Failed to save payment settings");
}

/** Public: methods an event accepts (booking page). */
export async function getEventPaymentOptionsAction(eventId: string): Promise<ApiResult<IEventPaymentOptions>> {
  if (!eventId) return { success: false, message: "Event id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.get<IEventPaymentOptions>(`/payment-settings/event/${enc(eventId)}`),
    "Failed to load payment options",
  );
}

// ---- payment accounts (owner: own · admin: platform + reviews) ----
export async function getPaymentAccountsAction(queryString = ""): Promise<ApiResult<IPaged<IPaymentAccount>>> {
  return safeRequest(
    () => httpClient.get<IPaged<IPaymentAccount>>(`/payment-accounts${queryString ? `?${queryString}` : ""}`),
    "Failed to load payment accounts",
  );
}

/** FormData: method, account_type, number, holder_name, qr_image (file) or qr_image_url */
export async function createPaymentAccountAction(data: FormData): Promise<ApiResult<IPaymentAccount>> {
  return safeRequest(() => httpClient.post<IPaymentAccount>("/payment-accounts", data, multipart), "Failed to save the account");
}

export async function updatePaymentAccountAction(id: string, data: FormData): Promise<ApiResult<IPaymentAccount>> {
  return safeRequest(
    () => httpClient.patch<IPaymentAccount>(`/payment-accounts/${enc(id)}`, data, multipart),
    "Failed to update the account",
  );
}

export async function deletePaymentAccountAction(id: string): Promise<ApiResult<{ id: string; deleted: boolean }>> {
  return safeRequest(() => httpClient.delete<{ id: string; deleted: boolean }>(`/payment-accounts/${enc(id)}`), "Failed to remove the account");
}

export async function reviewPaymentAccountAction(
  id: string,
  payload: { status: "APPROVED" | "REJECTED"; reject_reason?: string },
): Promise<ApiResult<IPaymentAccount>> {
  return safeRequest(
    () => httpClient.patch<IPaymentAccount>(`/payment-accounts/${enc(id)}/review`, payload),
    "Failed to review the account",
  );
}

// ---- checkout (customer) ----
export async function getPaymentInstructionsAction(bookingId: string): Promise<ApiResult<IPaymentInstructions>> {
  if (!bookingId) return { success: false, message: "Booking id is required", statusCode: 404 };
  return safeRequest(
    () => httpClient.get<IPaymentInstructions>(`/booking/${enc(bookingId)}/payment-options`),
    "Failed to load payment details",
  );
}

/** FormData: method, trx_id, sender_number, screenshot (optional file) */
export async function submitPaymentAction(bookingId: string, data: FormData): Promise<ApiResult<{ booking_status: string }>> {
  return safeRequest(
    () => httpClient.post<{ booking_status: string }>(`/booking/${enc(bookingId)}/payment-submission`, data, multipart),
    "Failed to submit the payment",
  );
}

/** Stripe checkout for an existing unpaid booking (card payments). */
export async function initiateCardPaymentAction(bookingId: string): Promise<ApiResult<{ paymentUrl: string | null }>> {
  return safeRequest(
    () => httpClient.post<{ paymentUrl: string | null }>(`/booking/initiate-payment/${enc(bookingId)}`, {}),
    "Failed to start card payment",
  );
}

export async function getRefundPreviewAction(bookingId: string): Promise<ApiResult<IRefundPreview>> {
  return safeRequest(() => httpClient.get<IRefundPreview>(`/booking/${enc(bookingId)}/refund-preview`), "Failed to load refund details");
}

// ---- verification (owner / admin) ----
export async function getPaymentSubmissionsAction(queryString = ""): Promise<ApiResult<ISubmissionList>> {
  return safeRequest(
    () => httpClient.get<ISubmissionList>(`/payment-submissions${queryString ? `?${queryString}` : ""}`),
    "Failed to load payments",
  );
}

export async function verifyPaymentSubmissionAction(
  id: string,
  payload: { action: "CONFIRM" | "REJECT"; reason?: string; cancel_booking?: boolean },
): Promise<ApiResult<{ booking: { id: string; status: string; payment_status: string } }>> {
  return safeRequest(
    () => httpClient.patch<{ booking: { id: string; status: string; payment_status: string } }>(`/payment-submissions/${enc(id)}/verify`, payload),
    "Failed to verify the payment",
  );
}

// ---- refunds (owner / admin) ----
export async function getRefundsAction(queryString = ""): Promise<ApiResult<IRefundList>> {
  return safeRequest(() => httpClient.get<IRefundList>(`/refunds${queryString ? `?${queryString}` : ""}`), "Failed to load refunds");
}

export async function markRefundedAction(
  bookingId: string,
  payload: { refund_trx_id: string; refund_note?: string },
): Promise<ApiResult<IRefundListItem>> {
  return safeRequest(() => httpClient.patch<IRefundListItem>(`/refunds/${enc(bookingId)}`, payload), "Failed to mark the refund");
}
