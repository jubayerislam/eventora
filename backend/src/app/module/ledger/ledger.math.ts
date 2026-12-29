/**
 * C4 ledger arithmetic (pure, unit tested). Amounts are BDT major units rounded to 2 decimals.
 *
 * balance_delta is the change of the owner's balance with the platform:
 *   > 0 → the platform owes the owner more (payout due), < 0 → the owner owes the platform (commission due).
 *
 * PLATFORM receiver (the platform's QR / Stripe got the money):  SALE  +net        REFUND  -(refund - commission back)
 * OWNER receiver    (the owner's own QR got the money):          SALE  -commission REFUND  +commission back
 * PAYOUT (platform paid the owner)                               -amount
 * COMMISSION_PAYMENT (owner paid the platform)                   +amount
 */
import { PaymentReceiver } from "../../../generated/prisma/enums.js";
import { roundMoney } from "../../utils/money.js";

export interface ILedgerAmounts {
    gross: number;
    commission: number;
    net: number;
    balance_delta: number;
}

export const commissionOf = (gross: number, ratePercent: number): number => {
    const rate = Math.min(Math.max(ratePercent, 0), 100);
    return roundMoney((gross * rate) / 100);
};

/** A confirmed payment of `gross` at `ratePercent` commission. */
export const saleAmounts = (gross: number, ratePercent: number, receiver: PaymentReceiver): ILedgerAmounts => {
    const g = roundMoney(Math.max(gross, 0));
    const commission = commissionOf(g, ratePercent);
    const net = roundMoney(g - commission);
    return {
        gross: g,
        commission,
        net,
        balance_delta: receiver === PaymentReceiver.PLATFORM ? net : roundMoney(-commission),
    };
};

/**
 * Reverses `refund` of a sale (partial refunds reverse the commission proportionally; the refund is capped at
 * the sale's gross). Stored with negative gross / commission / net.
 */
export const refundAmounts = (
    sale: Pick<ILedgerAmounts, "gross" | "commission">,
    refund: number,
    receiver: PaymentReceiver,
): ILedgerAmounts => {
    if (sale.gross <= 0) return { gross: 0, commission: 0, net: 0, balance_delta: 0 };
    const r = roundMoney(Math.min(Math.max(refund, 0), sale.gross));
    const commissionBack = r === sale.gross ? sale.commission : roundMoney((sale.commission * r) / sale.gross);
    const netBack = roundMoney(r - commissionBack);
    return {
        gross: roundMoney(-r),
        commission: roundMoney(-commissionBack),
        net: roundMoney(-netBack),
        balance_delta: receiver === PaymentReceiver.PLATFORM ? roundMoney(-netBack) : commissionBack,
    };
};

export const payoutDelta = (amount: number): number => roundMoney(-Math.abs(amount));
export const commissionPaymentDelta = (amount: number): number => roundMoney(Math.abs(amount));

/** Sum of balance deltas, rounded. */
export const sumBalance = (deltas: number[]): number => roundMoney(deltas.reduce((sum, d) => sum + d, 0));

/** What can still be requested as a payout: the positive balance minus payout requests already waiting. */
export const availableForPayout = (balance: number, pendingPayouts: number): number =>
    roundMoney(Math.max(balance - pendingPayouts, 0));

/** Commission the owner still has to pay: the negative balance minus commission payments waiting for confirmation. */
export const commissionDue = (balance: number, pendingCommissionPayments: number): number =>
    roundMoney(Math.max(-balance - pendingCommissionPayments, 0));
