import { z } from "zod";

/** Shared field rules so every endpoint validates the same way. */

export const nameSchema = z
    .string("Name is required")
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(50, "Name must be at most 50 characters");

export const emailSchema = z
    .string("Email is required")
    .trim()
    .toLowerCase()
    .pipe(z.email("Invalid email address"));

export const passwordSchema = z
    .string("Password is required")
    .min(8, "Password must be at least 8 characters")
    .max(64, "Password must be at most 64 characters");

/** Bangladeshi mobile number: 01XXXXXXXXX, optionally prefixed with +88 / 88 */
export const BD_PHONE_REGEX = /^(?:\+?88)?01[3-9]\d{8}$/;

export const phoneSchema = z
    .string()
    .trim()
    .regex(BD_PHONE_REGEX, "Please provide a valid Bangladeshi phone number");

export const otpSchema = z
    .string("OTP is required")
    .trim()
    .regex(/^\d{6}$/, "OTP must be 6 digits");

export const uuidSchema = z.uuid("Invalid id format");

/** Booleans sent through multipart/form-data arrive as strings */
export const booleanLike = z.union([
    z.boolean(),
    z.literal("true").transform(() => true),
    z.literal("false").transform(() => false),
]);
