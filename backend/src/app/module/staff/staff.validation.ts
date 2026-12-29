import { z } from "zod";
import { booleanLike } from "../../utils/validation.js";

export const createStaffSchema = z
    .object({
        name: z.string().trim().min(2, "Name is required").max(80),
        email: z.email("Invalid e-mail").trim().toLowerCase(),
        phone_number: z.string().trim().min(6).max(20).optional(),
        /** Optional: without one a temporary password is generated and e-mailed (invite) */
        password: z.string().min(8, "At least 8 characters").max(64).optional(),
    })
    .strict();

export const updateStaffSchema = z
    .object({
        is_active: booleanLike.optional(),
        name: z.string().trim().min(2).max(80).optional(),
        phone_number: z.string().trim().min(6).max(20).nullable().optional(),
    })
    .strict();

export type TCreateStaff = z.infer<typeof createStaffSchema>;
export type TUpdateStaff = z.infer<typeof updateStaffSchema>;
