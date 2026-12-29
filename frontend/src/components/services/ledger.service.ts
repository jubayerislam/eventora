/** C4 earnings & payouts API for React Query — throws client-side with the backend message. */
import { unwrap } from "@/lib/api/unwrap";
import type { IAdminCreatePayout, ICommissionPayment, IRequestPayout, PayoutKind, PayoutStatus } from "@/types/ledger.types";
import {
  cancelPayoutAction,
  createPaidPayoutAction,
  getMyEarningsAction,
  getMyLedgerAction,
  getOwnerBalancesAction,
  getPayoutsAction,
  getStatementCsvAction,
  markPayoutPaidAction,
  rejectPayoutAction,
  requestPayoutAction,
  submitCommissionPaymentAction,
  syncLedgerAction,
} from "./ledger.actions";

export const getMyEarnings = () => unwrap(getMyEarningsAction());
export const getMyLedger = (params: { month?: string; page?: number; limit?: number }) => unwrap(getMyLedgerAction(params));
export const getStatementCsv = (month?: string, ownerId?: string) => unwrap(getStatementCsvAction(month, ownerId));
export const requestPayout = (payload: IRequestPayout) => unwrap(requestPayoutAction(payload));
export const submitCommissionPayment = (payload: ICommissionPayment) => unwrap(submitCommissionPaymentAction(payload));
export const cancelPayout = (id: string) => unwrap(cancelPayoutAction(id));
export const getPayouts = (params: { status?: PayoutStatus; kind?: PayoutKind; owner_id?: string; page?: number; limit?: number }) =>
  unwrap(getPayoutsAction(params));
export const getOwnerBalances = () => unwrap(getOwnerBalancesAction());
export const markPayoutPaid = (id: string, reference?: string, note?: string) => unwrap(markPayoutPaidAction(id, reference, note));
export const rejectPayout = (id: string, reason: string) => unwrap(rejectPayoutAction(id, reason));
export const createPaidPayout = (payload: IAdminCreatePayout) => unwrap(createPaidPayoutAction(payload));
export const syncLedger = () => unwrap(syncLedgerAction());
