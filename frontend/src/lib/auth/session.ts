import "server-only";

import { cookies } from "next/headers";
import { jwtUtils } from "@/lib/jwt.utils";
import { getJwtAccessSecret } from "@/lib/env";
import { ACCESS_TOKEN_COOKIE } from "@/lib/token.utils";
import { isUserRole } from "@/constants/role.type";
import type { DecodedToken, ICurrentUser } from "@/types/auth.types";

/** Verify the access-token cookie and return its payload, or null. */
export const getVerifiedTokenPayload = async (): Promise<DecodedToken | null> => {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!accessToken) return null;

  let secret: string;
  try {
    secret = getJwtAccessSecret();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return null;
  }

  const result = jwtUtils.verifyToken(accessToken, secret);
  if (!result.success) return null;

  const payload = result.data as Partial<DecodedToken>;
  const role = String(payload.role ?? "").toUpperCase();
  if (!isUserRole(role) || !payload.email) return null;

  return { ...(payload as DecodedToken), role };
};

/**
 * The logged-in user for UI purposes (name/email/role/image), derived from the
 * verified httpOnly access-token cookie. Returns null when logged out.
 */
export const getCurrentUser = async (): Promise<ICurrentUser | null> => {
  const payload = await getVerifiedTokenPayload();
  if (!payload) return null;

  const image = (payload as unknown as { image?: unknown }).image;
  return {
    id: payload.userId,
    name: payload.name ?? "",
    email: payload.email,
    role: payload.role,
    image: typeof image === "string" && image ? image : null,
  };
};
