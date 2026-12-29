"use server";

import { httpClient } from "@/lib/axios/httpClient";
import { toApiError } from "@/lib/api/errors";
import { extractAuthTokens, setAuthCookies } from "@/lib/token.utils";
import { isUserRole } from "@/constants/role.type";
import type { ApiResult } from "@/types/api.types";
import type { ILoginApiResponse, ILoginResponse } from "@/types/auth.types";
import { ILoginPayload, loginZodSchema } from "@/zod/auth.validation";

/**
 * Log in against the API and store the tokens as httpOnly cookies on the
 * Next.js domain. Tokens are read from the API's Set-Cookie headers (falling
 * back to JSON body fields) and are NEVER returned to the browser.
 */
export async function loginAction(payload: ILoginPayload): Promise<ApiResult<ILoginResponse>> {
  const parsed = loginZodSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, message: parsed.error.issues[0]?.message || "Invalid input" };
  }

  try {
    const response = await httpClient.postRaw<ILoginApiResponse>("/auth/login", parsed.data);
    const body = response.data;
    const tokens = extractAuthTokens(response.headers["set-cookie"], body?.data);

    if (!tokens.accessToken) {
      return { success: false, message: "Login failed: no session was returned by the server." };
    }

    await setAuthCookies(tokens);

    const user = body.data.user;
    const role = String(user?.role ?? "").toUpperCase();
    return {
      success: true,
      message: body.message || "Logged in",
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: isUserRole(role) ? role : "CUSTOMER",
          image: user.image ?? null,
        },
      },
    };
  } catch (error) {
    return toApiError(error, "Login failed");
  }
}
