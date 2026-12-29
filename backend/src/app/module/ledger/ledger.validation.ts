import { z } from "zod";
import { PayoutKind, PayoutMethod, PayoutStatus } from "../../../generated/prisma/enums.js";

const amount = z.coerce.number().positive("Amount must be more than 0").max(10_000_000);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM");

export const listEntriesQuerySchema = z.object({
    month: month.optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const statementQuerySchema = z.object({ month: month.optional() });

export const requestPayoutSchema = z
    .object({
        amount,
        method: z.enum(PayoutMethod),
        account_details: z.string().trim().min(3, "Where should the money go? (number / bank account)").max(300),
        note: z.string().trim().max(300).optional(),
    })
    .strict();

export const commissionPaymentSchema = z
    .object({
        amount,
        method: z.enum(PayoutMethod),
        reference: z.string().trim().min(4, "Enter the TrxID / reference").max(60),
        note: z.string().trim().max(300).optional(),
    })
    .strict();

export const adminCreatePayoutSchema = z
    .object({
        owner_id: z.string().trim().min(1),
        kind: z.enum(PayoutKind).default(PayoutKind.PAYOUT),
        amount,
        method: z.enum(PayoutMethod),
        reference: z.string().trim().min(4, "Enter the TrxID / reference").max(60),
        account_details: z.string().trim().max(300).optional(),
        note: z.string().trim().max(300).optional(),
    })
    .strict();

export const markPayoutPaidSchema = z
    .object({
        reference: z.string().trim().min(4, "Enter the TrxID / reference").max(60).optional(),
        note: z.string().trim().max(300).optional(),
    })
    .strict();

export const rejectPayoutSchema = z.object({ reason: z.string().trim().min(3, "Give a reason").max(300) }).strict();

export const listPayoutsQuerySchema = z.object({
    status: z.enum(PayoutStatus).optional(),
    kind: z.enum(PayoutKind).optional(),
    owner_id: z.string().trim().min(1).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type TListEntriesQuery = z.infer<typeof listEntriesQuerySchema>;
export type TRequestPayout = z.infer<typeof requestPayoutSchema>;
export type TCommissionPayment = z.infer<typeof commissionPaymentSchema>;
export type TAdminCreatePayout = z.infer<typeof adminCreatePayoutSchema>;
export type TMarkPayoutPaid = z.infer<typeof markPayoutPaidSchema>;
export type TListPayoutsQuery = z.infer<typeof listPayoutsQuerySchema>;
