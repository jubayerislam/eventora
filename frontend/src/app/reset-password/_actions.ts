"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import { clearAuthCookies } from "@/lib/token.utils";
import type { ApiResult } from "@/types/api.types";
import type { IResetPasswordResponse } from "@/types/auth.types";
import { IResetPasswordPayload, resetPasswordZodSchema } from "@/zod/auth.validation";

export async function resetPasswordAction(
  payload: IResetPasswordPayload,
): Promise<ApiResult<IResetPasswordResponse>> {
  const parsed = resetPasswordZodSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || "Invalid input" };
  }

  const result = await safeRequest(
    () => httpClient.post<IResetPasswordResponse>("/auth/reset-password", parsed.data),
    "Failed to reset password",
  );

  // Any existing session on this browser is no longer valid.
  if (result.success) await clearAuthCookies();
  return result;
}
