/**
 * Money helpers. Prices are stored as Float (major units, BDT). Stripe expects an integer amount in
 * the currency's minor unit (poisha), so every amount sent to Stripe goes through `toMinorUnits`.
 */

/** Rounds a major-unit amount to 2 decimals (avoids 0.1 + 0.2 style float noise). */
export const roundMoney = (amount: number): number => Math.round((amount + Number.EPSILON) * 100) / 100;

/** Total price for `seats` at `unitPrice`, rounded to 2 decimals. */
export const calculateTotal = (unitPrice: number, seats: number): number => roundMoney(unitPrice * seats);

/** Major units → integer minor units for Stripe (`unit_amount`). */
export const toMinorUnits = (amount: number): number => Math.round(roundMoney(amount) * 100);

/** Free bookings skip Stripe entirely. */
export const isFreeAmount = (amount: number): boolean => toMinorUnits(amount) <= 0;
