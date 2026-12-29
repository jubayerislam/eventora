import { z } from "zod";
import { emailSchema, nameSchema, passwordSchema } from "./auth.validation";
import { bdPhoneSchema } from "./user.validation";

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, { message }).optional();

export const createOwnerSchema = z.object({
  password: passwordSchema,

  owner: z.object({
    name: nameSchema,
    email: emailSchema,
    profile_picture: z.url({ message: "Profile picture must be a valid URL" }).optional(),
    phone_number: bdPhoneSchema.optional(),
    address: optionalText(255, "Address is too long"),
    business_name: z
      .string()
      .trim()
      .min(2, { message: "Business name is required" })
      .max(150, { message: "Business name is too long" }),
    description: optionalText(500, "Description is too long"),
    business_address: optionalText(255, "Business address is too long"),
    bank_account: z
      .string()
      .trim()
      .min(6, { message: "Bank account must be valid" })
      .max(34, { message: "Bank account is too long" }),
  }),
});

// ── Update owner profile (all optional; only send what changed) ─────────────
export const updateOwnerProfileSchema = z.object({
  name: nameSchema.optional(),
  phone_number: bdPhoneSchema.optional(),
  address: z
    .string()
    .trim()
    .min(10, { message: "Please provide a more detailed personal address" })
    .max(255, { message: "Address is too long" })
    .optional(),
  business_name: z
    .string()
    .trim()
    .min(3, { message: "Business name must be at least 3 characters" })
    .max(150, { message: "Business name is too long" })
    .optional(),
  description: optionalText(500, "Description cannot exceed 500 characters"),
  business_address: z
    .string()
    .trim()
    .min(10, { message: "Please provide a complete business location" })
    .max(255, { message: "Business address is too long" })
    .optional(),
  bank_account: z
    .string()
    .trim()
    .min(8, { message: "Invalid bank account number length" })
    .max(34, { message: "Bank account is too long" })
    .regex(/^\d+$/, { message: "Bank account should only contain numbers" })
    .optional(),
});

export type CreateOwnerFormValues = z.infer<typeof createOwnerSchema>;
export type UpdateOwnerProfileFormValues = z.infer<typeof updateOwnerProfileSchema>;
