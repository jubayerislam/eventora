"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import type { ApiResult } from "@/types/api.types";
import type { IForgotPasswordResponse } from "@/types/auth.types";
import { forgotPasswordZodSchema, IForgotPasswordPayload } from "@/zod/auth.validation";

export async function forgotPasswordAction(
  payload: IForgotPasswordPayload,
): Promise<ApiResult<IForgotPasswordResponse>> {
  const parsed = forgotPasswordZodSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || "Invalid input" };
  }

  return safeRequest(
    () => httpClient.post<IForgotPasswordResponse>("/auth/forget-password", parsed.data),
    "Failed to send reset OTP",
  );
}
