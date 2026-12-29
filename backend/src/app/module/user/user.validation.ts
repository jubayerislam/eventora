import { z } from "zod";
import { booleanLike, emailSchema, nameSchema, passwordSchema, phoneSchema } from "../../utils/validation.js";

export const createOwnerSchema = z.object({
    password: passwordSchema,

    owner: z.object({
        name: nameSchema,
        email: emailSchema,
        phone_number: phoneSchema.optional(),
        address: z.string().trim().max(255, { message: "Address is too long" }).optional(),
        business_name: z
            .string()
            .trim()
            .min(2, { message: "Business name is required" })
            .max(150, { message: "Business name is too long" }),
        description: z.string().trim().max(500, { message: "Description is too long" }).optional(),
        business_address: z.string().trim().max(255, { message: "Business address is too long" }).optional(),
        bank_account: z
            .string()
            .trim()
            .min(8, { message: "Invalid bank account number length" })
            .max(34, { message: "Invalid bank account number length" })
            .regex(/^\d+$/, { message: "Bank account should only contain numbers" }),
        isApproved: booleanLike.optional(),
    }),
});
