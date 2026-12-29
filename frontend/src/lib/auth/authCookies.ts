/**
 * Pure helpers for auth cookies. No `next/headers` / `server-only` imports so
 * this module can be used from `proxy.ts` as well as server actions.
 */
import { jwtUtils } from "@/lib/jwt.utils";

export const ACCESS_TOKEN_COOKIE = "accessToken";
export const REFRESH_TOKEN_COOKIE = "refreshToken";
export const SESSION_TOKEN_COOKIE = "better-auth.session_token";

export const AUTH_COOKIE_NAMES = [
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  SESSION_TOKEN_COOKIE,
] as const;

export const ONE_DAY_SECONDS = 60 * 60 * 24;
export const SEVEN_DAYS_SECONDS = ONE_DAY_SECONDS * 7;

export interface AuthTokens {
  accessToken?: string;
  refreshToken?: string;
  sessionToken?: string;
  /** Max-Age (seconds) per cookie name, taken from the API's Set-Cookie attributes. */
  maxAges?: Record<string, number>;
}

export const authCookieOptions = (maxAgeInSeconds: number) => ({
  httpOnly: true,
  // `secure` cookies are not stored by Safari on http://localhost.
  secure: process.env.NODE_ENV === "production",
  // "lax" (not "strict") so the session survives the top-level redirect back
  // from Stripe checkout. Server actions are still CSRF-protected by Next.js
  // Origin checks.
  sameSite: "lax" as const,
  path: "/",
  maxAge: maxAgeInSeconds,
});

/** Seconds until a JWT's `exp`, or 0 if it can't be determined / is expired. */
export const getTokenSecondsRemaining = (token: string): number => {
  if (!token) return 0;
  const payload = jwtUtils.decodedToken(token);
  if (!payload || typeof payload.exp !== "number") return 0;
  const remaining = payload.exp - Math.floor(Date.now() / 1000);
  return remaining > 0 ? remaining : 0;
};

/** Max-age to use for each cookie: API Set-Cookie Max-Age, else JWT exp, else default. */
export const cookieMaxAgeFor = (name: string, token: string, maxAges?: Record<string, number>) => {
  const fromApi = maxAges?.[name];
  if (fromApi && fromApi > 0) return fromApi;
  if (name === SESSION_TOKEN_COOKIE) return ONE_DAY_SECONDS;
  const fallback = name === REFRESH_TOKEN_COOKIE ? SEVEN_DAYS_SECONDS : ONE_DAY_SECONDS;
  return getTokenSecondsRemaining(token) || fallback;
};

/** Parse Max-Age / Expires attributes of `Set-Cookie` headers into name → seconds. */
export const parseSetCookieMaxAges = (
  setCookie: string | string[] | null | undefined,
): Record<string, number> => {
  const result: Record<string, number> = {};
  if (!setCookie) return result;
  for (const header of Array.isArray(setCookie) ? setCookie : [setCookie]) {
    const [pair, ...attrs] = header.split(";");
    const name = pair.slice(0, pair.indexOf("=")).trim();
    if (!name) continue;
    for (const attr of attrs) {
      const [key, ...rest] = attr.split("=");
      const value = rest.join("=").trim();
      const lower = key.trim().toLowerCase();
      if (lower === "max-age" && /^\d+$/.test(value)) {
        result[name] = Number(value);
        break;
      }
      if (lower === "expires") {
        const seconds = Math.floor((new Date(value).getTime() - Date.now()) / 1000);
        if (Number.isFinite(seconds) && seconds > 0) result[name] = seconds;
      }
    }
  }
  return result;
};

/** Parse `Set-Cookie` header values into name → value (empty values skipped). */
export const parseSetCookieHeaders = (
  setCookie: string | string[] | null | undefined,
): Record<string, string> => {
  const result: Record<string, string> = {};
  if (!setCookie) return result;
  const headers = Array.isArray(setCookie) ? setCookie : [setCookie];

  for (const header of headers) {
    const [pair] = header.split(";");
    const index = pair.indexOf("=");
    if (index <= 0) continue;
    const name = pair.slice(0, index).trim();
    const rawValue = pair.slice(index + 1).trim();
    let value = rawValue;
    try {
      value = decodeURIComponent(rawValue);
    } catch {
      // keep the raw value
    }
    if (value) result[name] = value;
  }
  return result;
};

/**
 * Extract auth tokens from an API response. Prefers `Set-Cookie` headers (the
 * server does not have to echo tokens in JSON) and falls back to body fields.
 */
export const extractAuthTokens = (
  setCookie: string | string[] | null | undefined,
  body?: unknown,
): AuthTokens => {
  const fromCookies = parseSetCookieHeaders(setCookie);
  const data = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const pick = (key: string) =>
    typeof data[key] === "string" && data[key] ? (data[key] as string) : undefined;

  return {
    accessToken: fromCookies[ACCESS_TOKEN_COOKIE] ?? pick("accessToken"),
    refreshToken: fromCookies[REFRESH_TOKEN_COOKIE] ?? pick("refreshToken"),
    sessionToken: fromCookies[SESSION_TOKEN_COOKIE] ?? pick("token") ?? pick("sessionToken"),
    maxAges: parseSetCookieMaxAges(setCookie),
  };
};

/** [cookieName, value] pairs for the tokens that are present. */
export const tokenEntries = (tokens: AuthTokens): [string, string][] => {
  const entries: [string, string][] = [];
  if (tokens.accessToken) entries.push([ACCESS_TOKEN_COOKIE, tokens.accessToken]);
  if (tokens.refreshToken) entries.push([REFRESH_TOKEN_COOKIE, tokens.refreshToken]);
  if (tokens.sessionToken) entries.push([SESSION_TOKEN_COOKIE, tokens.sessionToken]);
  return entries;
};
