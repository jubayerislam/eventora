/**
 * A6 — cancellation & refund policy engine. Pure functions only (no database access), unit-tested in
 * __tests__/refundPolicy.test.ts.
 *
 * | Policy   | ≥ 48 h before start | 24–48 h before | < 24 h before |
 * |----------|---------------------|----------------|---------------|
 * | FLEXIBLE | 100 %               | 100 %          | 50 %          |
 * | MODERATE | 100 %               | 50 %           | 0 %           |
 * | STRICT   | 50 %                | 0 %            | 0 %           |
 *
 * Cancelled by the owner / admin / the system (slot cancelled, weather) → always 100 %.
 * A customer cancelling after the activity started gets 0 %.
 */
import { CancellationPolicy, Role } from "../../generated/prisma/enums.js";
import { roundMoney } from "./money.js";

const HOUR_MS = 60 * 60 * 1000;

export type RefundTier = "EARLY" | "MIDDLE" | "LATE" | "STARTED" | "NOT_CUSTOMER";

/** Who cancels. SYSTEM = automatic (slot cancelled by the organiser, weather alert, ...). */
export type CancelActor = Role | "SYSTEM";

/** Percent refunded per tier: [≥ 48 h, 24–48 h, < 24 h]. */
export const REFUND_POLICY_TIERS: Record<CancellationPolicy, readonly [number, number, number]> = {
    [CancellationPolicy.FLEXIBLE]: [100, 100, 50],
    [CancellationPolicy.MODERATE]: [100, 50, 0],
    [CancellationPolicy.STRICT]: [50, 0, 0],
};

/** Tier boundaries in hours before the slot start. */
export const REFUND_TIER_HOURS = { early: 48, middle: 24 } as const;

export interface IRefundInput {
    /** What the customer actually paid (0 for unpaid bookings) */
    paidAmount: number;
    policy: CancellationPolicy;
    slotStartAt: Date;
    cancelledBy: CancelActor;
    now?: Date;
}

export interface IRefundResult {
    percent: number;
    amount: number;
    tier: RefundTier;
    /** Hours left until the activity starts (negative once started), 1 decimal */
    hoursBeforeStart: number;
    policy: CancellationPolicy;
}

export const calculateRefund = (input: IRefundInput): IRefundResult => {
    const now = input.now ?? new Date();
    const hoursLeft = (input.slotStartAt.getTime() - now.getTime()) / HOUR_MS;
    const paid = Math.max(0, roundMoney(input.paidAmount || 0));

    let tier: RefundTier;
    let percent: number;

    if (input.cancelledBy !== Role.CUSTOMER) {
        tier = "NOT_CUSTOMER";
        percent = 100;
    } else if (hoursLeft <= 0) {
        tier = "STARTED";
        percent = 0;
    } else {
        const [early, middle, late] = REFUND_POLICY_TIERS[input.policy];
        if (hoursLeft >= REFUND_TIER_HOURS.early) {
            tier = "EARLY";
            percent = early;
        } else if (hoursLeft >= REFUND_TIER_HOURS.middle) {
            tier = "MIDDLE";
            percent = middle;
        } else {
            tier = "LATE";
            percent = late;
        }
    }

    return {
        percent,
        amount: roundMoney((paid * percent) / 100),
        tier,
        hoursBeforeStart: Math.round(hoursLeft * 10) / 10,
        policy: input.policy,
    };
};

/** Human-readable rules for a policy (checkout / cancel dialog / event page). */
export const describePolicy = (policy: CancellationPolicy) => {
    const [early, middle, late] = REFUND_POLICY_TIERS[policy];
    return [
        { label: `${REFUND_TIER_HOURS.early}+ hours before start`, percent: early },
        { label: `${REFUND_TIER_HOURS.middle}–${REFUND_TIER_HOURS.early} hours before start`, percent: middle },
        { label: `Less than ${REFUND_TIER_HOURS.middle} hours before start`, percent: late },
    ];
};
