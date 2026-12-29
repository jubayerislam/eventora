import { ROLE_HOME, isUserRole } from "@/constants/role.type";

const BLOCKED_PREFIXES = ["/login", "/register", "/forgot-password", "/reset-password"];

/**
 * Returns a same-origin relative path or null. Blocks open redirects such as
 * `https://evil.com`, `//evil.com`, `/\evil.com` and control characters.
 */
export const getSafeRedirectPath = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const value = raw.trim();

  if (!value.startsWith("/")) return null;
  if (value.startsWith("//") || value.startsWith("/\\")) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;

  try {
    const base = "http://eventora.local";
    const url = new URL(value, base);
    if (url.origin !== base) return null;
    if (BLOCKED_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
};

/** Where to send a user after login: a safe `redirect` param, else their role's home. */
export const getPostLoginRedirect = (rawRedirect: string | null | undefined, role: unknown) => {
  const safe = getSafeRedirectPath(rawRedirect);
  if (safe) return safe;
  return isUserRole(role) ? ROLE_HOME[role] : "/";
};
