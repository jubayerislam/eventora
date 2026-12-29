"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { toApiError } from "@/lib/api/errors";
import { extractAuthTokens, setAuthCookies } from "@/lib/token.utils";
import type { ApiResult } from "@/types/api.types";
import type { IChangePasswordResponse } from "@/types/auth.types";
import { changePasswordZodSchema, IChangePasswordPayload } from "@/zod/auth.validation";

/**
 * Shared by the admin / owner / customer change-password pages.
 * The API rotates the session on success; we store the new tokens (from
 * Set-Cookie, falling back to the body) so the user stays signed in.
 */
export async function changePasswordAction(
  payload: IChangePasswordPayload,
): Promise<ApiResult<IChangePasswordResponse>> {
  const parsed = changePasswordZodSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || "Invalid input" };
  }

  try {
    const response = await httpClient.postRaw<Record<string, unknown>>(
      "/auth/change-password",
      parsed.data,
    );
    const tokens = extractAuthTokens(response.headers["set-cookie"], response.data?.data);
    await setAuthCookies(tokens);

    const user = (response.data?.data?.user ?? undefined) as IChangePasswordResponse["user"];
    return {
      success: true,
      message: response.data?.message || "Password changed",
      // No fresh session returned → the old one may be revoked: sign in again.
      data: { user, reauthRequired: !tokens.accessToken },
    };
  } catch (error) {
    return toApiError(error, "Failed to change password");
  }
}
