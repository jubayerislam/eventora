import { z } from "zod";
import { nameSchema } from "./auth.validation";

export const bdPhoneSchema = z
  .string()
  .trim()
  .regex(/^(?:\+?88)?01[3-9]\d{8}$/, {
    message: "Please provide a valid Bangladeshi phone number",
  });

export const updateProfileSchema = z.object({
  name: nameSchema.optional(),
  phone_number: bdPhoneSchema.optional(),
  address: z
    .string()
    .trim()
    .min(10, { message: "Please provide a more detailed personal address" })
    .max(255, { message: "Address cannot exceed 255 characters" })
    .optional(),
});

export type UpdateProfileFormValues = z.infer<typeof updateProfileSchema>;
