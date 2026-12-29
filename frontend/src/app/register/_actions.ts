"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { toApiError } from "@/lib/api/errors";
import type { ApiResult } from "@/types/api.types";
import type { IRegisterResponse } from "@/types/auth.types";
import { IRegisterPayload, registerZodSchema } from "@/zod/auth.validation";

/**
 * Register a customer. The user must verify their email (OTP) and then sign
 * in, so no session cookies are stored here and no tokens reach the browser.
 */
export async function registerAction(payload: IRegisterPayload): Promise<ApiResult<IRegisterResponse>> {
  const parsed = registerZodSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || "Invalid input" };
  }

  try {
    const response = await httpClient.post<IRegisterResponse>("/auth/register", parsed.data);
    return {
      success: true,
      message: response.message,
      data: {
        user: response.data.user,
        requiresEmailVerification: response.data.requiresEmailVerification ?? !response.data.user?.emailVerified,
      },
    };
  } catch (error) {
    return toApiError(error, "Registration failed");
  }
}
