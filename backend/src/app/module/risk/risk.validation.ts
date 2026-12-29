import { z } from "zod";

export const RISK_RULES = ["DUPLICATE_TRX", "REPEATED_REJECTIONS", "BOOKING_SPAM", "MANY_CANCELLATIONS", "SHARED_SENDER_NUMBER", "SHARED_IP"] as const;
export const RISK_SEVERITIES = ["LOW", "MEDIUM", "HIGH"] as const;

export const listFlagsQuerySchema = z
    .object({
        status: z.enum(["OPEN", "REVIEWED", "DISMISSED", "ALL"]).optional(),
        rule: z.enum(RISK_RULES).optional(),
        severity: z.enum(RISK_SEVERITIES).optional(),
        page: z.coerce.number().int().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
    })
    .strict();

export const reviewFlagSchema = z
    .object({
        action: z.enum(["REVIEWED", "DISMISSED", "REOPEN"], { message: "Action must be REVIEWED, DISMISSED or REOPEN" }),
        note: z.string().trim().max(500, "Note is too long").optional(),
    })
    .strict();

export type TListFlagsQuery = z.infer<typeof listFlagsQuerySchema>;
