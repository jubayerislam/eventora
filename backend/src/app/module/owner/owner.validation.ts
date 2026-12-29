import { z } from "zod";
import { booleanLike, nameSchema, phoneSchema } from "../../utils/validation.js";

/** E-mail is intentionally not editable here (it is the login identity). */
export const updateOwnerValidationSchema = z.object({
    name: nameSchema.optional(),
    phone_number: phoneSchema.optional(),
    address: z.string().trim().min(10, { message: "Please provide a more detailed personal address" }).max(255).optional(),
    business_name: z.string().trim().min(2, { message: "Business name must be at least 2 characters" }).max(150).optional(),
    description: z.string().trim().max(500, { message: "Description cannot exceed 500 characters" }).optional(),
    business_address: z.string().trim().min(10, { message: "Please provide a complete business location" }).max(255).optional(),
    bank_account: z
        .string()
        .trim()
        .min(8, { message: "Invalid bank account number length" })
        .max(34, { message: "Invalid bank account number length" })
        .regex(/^\d+$/, { message: "Bank account should only contain numbers" })
        .optional(),
});

export const updateOwnerApprovalValidationSchema = z.object({
    isApproved: booleanLike.default(true),
});
