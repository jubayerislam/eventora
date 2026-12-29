import { z } from "zod";
import { emailSchema } from "../../utils/validation.js";

export const subscribeValidationSchema = z.object({
    email: emailSchema,
});
