import "server-only";

import { cookies } from "next/headers";
import {
  AUTH_COOKIE_NAMES,
  AuthTokens,
  authCookieOptions,
  cookieMaxAgeFor,
  tokenEntries,
} from "@/lib/auth/authCookies";

export {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  SESSION_TOKEN_COOKIE,
  AUTH_COOKIE_NAMES,
  extractAuthTokens,
  parseSetCookieHeaders,
  getTokenSecondsRemaining,
} from "@/lib/auth/authCookies";
export type { AuthTokens } from "@/lib/auth/authCookies";

/** Persist tokens as httpOnly cookies on the Next.js domain. */
export const setAuthCookies = async (tokens: AuthTokens) => {
  const cookieStore = await cookies();
  for (const [name, value] of tokenEntries(tokens)) {
    cookieStore.set(name, value, authCookieOptions(cookieMaxAgeFor(name, value, tokens.maxAges)));
  }
};

export const clearAuthCookies = async () => {
  const cookieStore = await cookies();
  for (const name of AUTH_COOKIE_NAMES) {
    cookieStore.delete(name);
  }
};
