import { z } from "zod";

const id = z.string().trim().min(1).max(64);

/** Admins may pick one owner (?owner_id=); owners always get their own data. */
export const scopeQuerySchema = z.object({ owner_id: id.optional(), event_id: id.optional() }).strict();

export const forecastQuerySchema = scopeQuerySchema.extend({
    history_weeks: z.coerce.number().int().min(4, "At least 4 weeks").max(52, "At most 52 weeks").optional(),
});

export const summaryQuerySchema = z.object({ owner_id: id.optional(), period: z.enum(["7d", "30d"]).optional() }).strict();

export const askSchema = z
    .object({
        question: z.string().trim().min(3, "Please type a question").max(300, "Question is too long"),
        owner_id: id.optional(),
    })
    .strict();

export const decisionSchema = z.object({ note: z.string().trim().max(300, "Note is too long").optional() }).strict();

export const pricingSettingsSchema = z
    .object({
        max_change_percent: z.number().int("Whole number").min(5, "At least 5%").max(50, "At most 50%").optional(),
        base_price: z.number().positive("Base price must be positive").max(10_000_000).nullable().optional(),
    })
    .strict()
    .refine((v) => v.max_change_percent !== undefined || v.base_price !== undefined, "Nothing to update");

export type TScopeQuery = z.infer<typeof scopeQuerySchema>;
export type TForecastQuery = z.infer<typeof forecastQuerySchema>;
export type TSummaryQuery = z.infer<typeof summaryQuerySchema>;
