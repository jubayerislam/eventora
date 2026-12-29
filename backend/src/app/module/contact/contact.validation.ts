import { z } from "zod";
import { emailSchema } from "../../utils/validation.js";

export const contactValidationSchema = z.object({
    name: z.string("Name is required").trim().min(2, "Name must be at least 2 characters").max(100, "Name is too long"),
    email: emailSchema,
    phone: z
        .string()
        .trim()
        .max(30, "Phone number is too long")
        .regex(/^[+\d][\d\s()-]{5,29}$/, "Invalid phone number")
        .optional()
        .or(z.literal("").transform(() => undefined)),
    subject: z.string("Subject is required").trim().min(2, "Subject must be at least 2 characters").max(150, "Subject is too long"),
    message: z
        .string("Message is required")
        .trim()
        .min(10, "Message must be at least 10 characters")
        .max(2000, "Message must be at most 2000 characters"),
});

export type IContactMessage = z.infer<typeof contactValidationSchema>;
