import { NextRequest, NextResponse } from "next/server";
import { jwtUtils } from "./lib/jwt.utils";
import { ROLE_HOME, Roles, isUserRole } from "./constants/role.type";
import {
  ACCESS_TOKEN_COOKIE,
  AuthTokens,
  REFRESH_TOKEN_COOKIE,
  SESSION_TOKEN_COOKIE,
  authCookieOptions,
  cookieMaxAgeFor,
  extractAuthTokens,
  tokenEntries,
} from "./lib/auth/authCookies";
import type { UserRole } from "./types/auth.types";

const DASHBOARD_PREFIXES: Record<UserRole, string> = {
  ADMIN: "/admin-dashboard",
  OWNER: "/owner-dashboard",
  CUSTOMER: "/customer-dashboard",
  STAFF: "/staff-dashboard",
};

const REFRESH_TIMEOUT_MS = 8_000;

/** Call the API's refresh endpoint with the refresh/session cookies. */
const refreshTokens = async (request: NextRequest): Promise<AuthTokens | null> => {
  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "");
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!apiBase || !refreshToken) return null;

  const sessionToken = request.cookies.get(SESSION_TOKEN_COOKIE)?.value;
  const cookieHeader = [
    `${REFRESH_TOKEN_COOKIE}=${encodeURIComponent(refreshToken)}`,
    sessionToken ? `${SESSION_TOKEN_COOKIE}=${encodeURIComponent(sessionToken)}` : null,
  ]
    .filter(Boolean)
    .join("; ");

  try {
    const response = await fetch(`${apiBase}/auth/refresh-token`, {
      method: "POST",
      headers: { Cookie: cookieHeader, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });
    if (!response.ok) return null;

    const body = (await response.json().catch(() => null)) as { data?: unknown } | null;
    const tokens = extractAuthTokens(response.headers.getSetCookie(), body?.data);
    return tokens.accessToken ? tokens : null;
  } catch {
    return null;
  }
};

const roleFromToken = (token: string | undefined, secret: string): UserRole | null => {
  if (!token) return null;
  const result = jwtUtils.verifyToken(token, secret);
  if (!result.success) return null;
  const role = String(result.data.role ?? "").toUpperCase();
  return isUserRole(role) ? role : null;
};

/** Decide where (if anywhere) a user with `role` must be redirected for `pathname`. */
const getRoleRedirect = (pathname: string, role: UserRole): string | null => {
  if (pathname.startsWith("/booking")) {
    return role === Roles.customer ? null : "/";
  }

  for (const [dashboardRole, prefix] of Object.entries(DASHBOARD_PREFIXES)) {
    if (pathname.startsWith(prefix) && dashboardRole !== role) {
      return ROLE_HOME[role];
    }
  }
  return null;
};

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const jwtSecret = process.env.JWT_ACCESS_SECRET;

  if (!jwtSecret) {
    // Fail loudly instead of silently looping back to /login.
    console.error(
      "[Eventora] JWT_ACCESS_SECRET is not set. It must equal the server's ACCESS_TOKEN_SECRET.",
    );
    return new NextResponse(
      "Server misconfiguration: JWT_ACCESS_SECRET is not set. See .env.example.",
      { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }

  const redirectToLogin = () => {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", `${pathname}${search}`);
    const response = NextResponse.redirect(loginUrl);
    // Drop stale auth cookies so the login page starts clean.
    response.cookies.delete(ACCESS_TOKEN_COOKIE);
    return response;
  };

  let role = roleFromToken(request.cookies.get(ACCESS_TOKEN_COOKIE)?.value, jwtSecret);
  let refreshed: AuthTokens | null = null;

  // Access token missing/expired/invalid → try the refresh token once.
  if (!role && request.cookies.get(REFRESH_TOKEN_COOKIE)?.value) {
    refreshed = await refreshTokens(request);
    role = refreshed ? roleFromToken(refreshed.accessToken, jwtSecret) : null;
  }

  if (!role) return redirectToLogin();

  const redirectPath = getRoleRedirect(pathname, role);
  let response: NextResponse;

  if (redirectPath) {
    response = NextResponse.redirect(new URL(redirectPath, request.url));
  } else if (refreshed) {
    // Forward the fresh tokens to this request's Server Components too.
    for (const [name, value] of tokenEntries(refreshed)) {
      request.cookies.set(name, value);
    }
    response = NextResponse.next({ request: { headers: request.headers } });
  } else {
    response = NextResponse.next();
  }

  if (refreshed) {
    for (const [name, value] of tokenEntries(refreshed)) {
      response.cookies.set(name, value, authCookieOptions(cookieMaxAgeFor(name, value, refreshed.maxAges)));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/admin-dashboard",
    "/admin-dashboard/:path*",
    "/owner-dashboard",
    "/owner-dashboard/:path*",
    "/customer-dashboard",
    "/customer-dashboard/:path*",
    "/staff-dashboard",
    "/staff-dashboard/:path*",
    "/booking",
    "/booking/:path*",
  ],
};
