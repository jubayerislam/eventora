"use server";

import axios from "axios";
import { cookies } from "next/headers";
import { getApiBaseUrl } from "@/lib/env";
import { getCurrentUser } from "@/lib/auth/session";
import { AUTH_COOKIE_NAMES, clearAuthCookies } from "@/lib/token.utils";
import type { ICurrentUser } from "@/types/auth.types";

/** Server action used by `useCurrentUser()` on the client. */
export async function getCurrentUserAction(): Promise<ICurrentUser | null> {
  return getCurrentUser();
}

/**
 * Log out: revoke the session on the API (POST /auth/logout) and then delete
 * the auth cookies on the Next.js domain. Cookies are always cleared, even if
 * the API call fails (e.g. the session already expired).
 */
export async function logoutAction(): Promise<{ success: true }> {
  const cookieStore = await cookies();
  const cookieHeader = AUTH_COOKIE_NAMES.map((name) => {
    const value = cookieStore.get(name)?.value;
    return value ? `${name}=${encodeURIComponent(value)}` : null;
  })
    .filter(Boolean)
    .join("; ");

  if (cookieHeader) {
    try {
      await axios.post(
        `${getApiBaseUrl()}/auth/logout`,
        {},
        { headers: { Cookie: cookieHeader }, timeout: 10_000 },
      );
    } catch {
      // Ignore: we still clear local cookies below.
    }
  }

  await clearAuthCookies();
  return { success: true };
}
