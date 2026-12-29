import { z } from "zod";

/** Password rule shared by every form (server uses the same 8–64 range). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;

export const passwordSchema = z
  .string()
  .min(1, "Password is required")
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters long`)
  .max(PASSWORD_MAX, `Password must be at most ${PASSWORD_MAX} characters long`);

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters long")
  .max(50, "Name must be at most 50 characters long");

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Invalid email address"));

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "OTP must be 6 digits");

export const loginZodSchema = z.object({
  email: emailSchema,
  // Don't enforce the new max on login so older passwords can still sign in.
  password: z.string().min(1, "Password is required"),
});

export const registerZodSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const verifyOtpZodSchema = z.object({
  email: emailSchema,
  otp: otpSchema,
});

export const resendOtpZodSchema = z.object({
  email: emailSchema,
});

export const changePasswordZodSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "New password must be different from current password",
    path: ["newPassword"],
  });

export const forgotPasswordZodSchema = z.object({
  email: emailSchema,
});

export const resetPasswordZodSchema = z.object({
  email: emailSchema,
  otp: otpSchema,
  newPassword: passwordSchema,
});

export type ILoginPayload = z.infer<typeof loginZodSchema>;
export type IRegisterPayload = z.infer<typeof registerZodSchema>;
export type IVerifyOtpPayload = z.infer<typeof verifyOtpZodSchema>;
export type IChangePasswordPayload = z.infer<typeof changePasswordZodSchema>;
export type IForgotPasswordPayload = z.infer<typeof forgotPasswordZodSchema>;
export type IResetPasswordPayload = z.infer<typeof resetPasswordZodSchema>;
