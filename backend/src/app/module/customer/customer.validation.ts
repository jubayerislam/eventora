import { z } from "zod";
import { nameSchema, phoneSchema } from "../../utils/validation.js";

/** E-mail is intentionally not editable (it is the login identity and must stay in sync with the user row). */
export const updateCustomerValidationSchema = z.object({
    name: nameSchema.optional(),
    phone_number: phoneSchema.optional(),
    address: z.string().trim().max(255, "Address is too long").optional(),
});
