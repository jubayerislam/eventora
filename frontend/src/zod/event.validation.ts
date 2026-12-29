import { z } from "zod";

export const eventStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);

/** Treat empty / whitespace-only strings as "not provided". */
const optionalTrimmedString = (minLength: number, maxLength: number, message: string) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim().length === 0 ? undefined : value),
    z
      .string()
      .trim()
      .min(minLength, { message })
      .max(maxLength, { message: `Must not exceed ${maxLength} characters` })
      .optional(),
  );

const titleSchema = z
  .string()
  .trim()
  .min(5, { message: "Title must be at least 5 characters long" })
  .max(100, { message: "Title must not exceed 100 characters" });

const capacitySchema = z
  .number({ message: "Capacity is required" })
  .int({ message: "Capacity must be a whole number" })
  .positive({ message: "Capacity must be a positive integer" })
  .max(10_000, { message: "Capacity is too large" });

const priceSchema = z
  .number({ message: "Price is required" })
  .nonnegative({ message: "Price cannot be negative" })
  .max(10_000_000, { message: "Price is too large" });

export const createEventValidationSchema = z.object({
  title: titleSchema,
  description: z.string().max(5000, { message: "Description is too long" }).optional(),
  location: optionalTrimmedString(5, 200, "Location is required with proper detail"),
  capacity: capacitySchema,
  per_person_price: priceSchema,
});

export type CreateEventFormData = z.infer<typeof createEventValidationSchema>;

/**
 * Owner event update. `status` / `isActive` are intentionally NOT editable
 * here: approval is admin-only and visibility uses the active-status endpoint.
 */
export const updateEventValidationSchema = z.object({
  title: optionalTrimmedString(5, 100, "Title must be at least 5 characters long"),
  description: z.string().max(5000, { message: "Description is too long" }).optional(),
  location: optionalTrimmedString(5, 200, "Location is required with proper detail"),
  capacity: capacitySchema.optional(),
  per_person_price: priceSchema.optional(),
  imagesToDelete: z.array(z.string()).optional(),
});

export type UpdateEventFormData = z.infer<typeof updateEventValidationSchema>;
