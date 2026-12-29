import z from "zod";
import { emailSchema, nameSchema, otpSchema, passwordSchema } from "../../utils/validation.js";

export const createCustomerZodSchema = z.object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
});

export const loginZodSchema = z.object({
    email: emailSchema,
    password: z.string("Password is required").min(1, "Password is required").max(64),
});

export const verifyEmailZodSchema = z.object({
    email: emailSchema,
    otp: otpSchema,
});

export const forgetPasswordZodSchema = z.object({
    email: emailSchema,
});

export const resetPasswordZodSchema = z.object({
    email: emailSchema,
    otp: otpSchema,
    newPassword: passwordSchema,
});

export const changePasswordZodSchema = z
    .object({
        currentPassword: z.string("Current password is required").min(1).max(64),
        newPassword: passwordSchema,
    })
    .refine((data) => data.currentPassword !== data.newPassword, {
        message: "New password must be different from the current password",
        path: ["newPassword"],
    });

export const resendVerificationZodSchema = z.object({
    email: emailSchema,
});
