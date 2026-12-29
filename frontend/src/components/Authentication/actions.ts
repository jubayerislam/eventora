"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { safeRequest } from "@/lib/api/safeRequest";
import { toApiError } from "@/lib/api/errors";
import { extractAuthTokens, setAuthCookies } from "@/lib/token.utils";
import { isUserRole } from "@/constants/role.type";
import type { ApiResult } from "@/types/api.types";
import type { ICurrentUser, IVerifyOtpResponse, VerifyUser } from "@/types/auth.types";
import {
  IVerifyOtpPayload,
  resendOtpZodSchema,
  verifyOtpZodSchema,
} from "@/zod/auth.validation";

/**
 * Verify the email OTP. When the API also signs the user in (`signedIn`), the
 * session cookies from its Set-Cookie headers are stored on the Next.js domain.
 */
export async function verifyAction(payload: IVerifyOtpPayload): Promise<ApiResult<IVerifyOtpResponse>> {
  const parsed = verifyOtpZodSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || "Invalid input" };
  }

  try {
    const response = await httpClient.postRaw<{ user: VerifyUser; signedIn?: boolean }>(
      "/auth/verify-email",
      parsed.data,
    );
    const body = response.data;
    const tokens = extractAuthTokens(response.headers["set-cookie"], body?.data);
    const signedIn = Boolean(body?.data?.signedIn && tokens.accessToken);
    if (signedIn) await setAuthCookies(tokens);

    const raw = body?.data?.user;
    const role = String(raw?.role ?? "").toUpperCase();
    const user: ICurrentUser | VerifyUser = signedIn && raw
      ? {
          id: raw.id,
          name: raw.name,
          email: raw.email,
          role: isUserRole(role) ? role : "CUSTOMER",
          image: raw.image ?? null,
        }
      : raw;

    return { success: true, message: body?.message || "Email verified", data: { user, signedIn } };
  } catch (error) {
    return toApiError(error, "OTP verification failed");
  }
}

/** Ask the API to send a new verification code (email only — no password kept client-side). */
export async function resendVerificationOtpAction(email: string): Promise<ApiResult<null>> {
  const parsed = resendOtpZodSchema.safeParse({ email });
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || "Invalid email" };
  }

  const result = await safeRequest(
    () => httpClient.post<null>("/auth/resend-verification", parsed.data),
    "Could not resend the code. Please try again.",
  );
  return result.success
    ? { ...result, message: result.message || "A new code has been sent to your email." }
    : result;
}
