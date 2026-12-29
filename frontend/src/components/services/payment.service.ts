/**
 * Payment (A2 QR payments, A6 refunds) API for React Query — throws client-side with the backend message.
 * Raw, non-throwing versions live in "./payment.actions".
 */
import { unwrap } from "@/lib/api/unwrap";
import type { IUpdatePaymentSettings } from "@/types/payment.types";
import {
  createPaymentAccountAction,
  deletePaymentAccountAction,
  getEventPaymentOptionsAction,
  getPaymentAccountsAction,
  getPaymentInstructionsAction,
  getPaymentSettingsAction,
  getPaymentSubmissionsAction,
  getRefundPreviewAction,
  getRefundsAction,
  initiateCardPaymentAction,
  markRefundedAction,
  reviewPaymentAccountAction,
  submitPaymentAction,
  updatePaymentAccountAction,
  updatePaymentSettingsAction,
  verifyPaymentSubmissionAction,
} from "./payment.actions";

export const getPaymentSettings = () => unwrap(getPaymentSettingsAction());
export const updatePaymentSettings = (payload: IUpdatePaymentSettings) => unwrap(updatePaymentSettingsAction(payload));
export const getEventPaymentOptions = (eventId: string) => unwrap(getEventPaymentOptionsAction(eventId));

export const getPaymentAccounts = (queryString?: string) => unwrap(getPaymentAccountsAction(queryString));
export const createPaymentAccount = (data: FormData) => unwrap(createPaymentAccountAction(data));
export const updatePaymentAccount = (id: string, data: FormData) => unwrap(updatePaymentAccountAction(id, data));
export const deletePaymentAccount = (id: string) => unwrap(deletePaymentAccountAction(id));
export const reviewPaymentAccount = (id: string, payload: { status: "APPROVED" | "REJECTED"; reject_reason?: string }) =>
  unwrap(reviewPaymentAccountAction(id, payload));

export const getPaymentInstructions = (bookingId: string) => unwrap(getPaymentInstructionsAction(bookingId));
export const submitPayment = (bookingId: string, data: FormData) => unwrap(submitPaymentAction(bookingId, data));
export const initiateCardPayment = (bookingId: string) => unwrap(initiateCardPaymentAction(bookingId));
export const getRefundPreview = (bookingId: string) => unwrap(getRefundPreviewAction(bookingId));

export const getPaymentSubmissions = (queryString?: string) => unwrap(getPaymentSubmissionsAction(queryString));
export const verifyPaymentSubmission = (
  id: string,
  payload: { action: "CONFIRM" | "REJECT"; reason?: string; cancel_booking?: boolean },
) => unwrap(verifyPaymentSubmissionAction(id, payload));

export const getRefunds = (queryString?: string) => unwrap(getRefundsAction(queryString));
export const markRefunded = (bookingId: string, payload: { refund_trx_id: string; refund_note?: string }) =>
  unwrap(markRefundedAction(bookingId, payload));
