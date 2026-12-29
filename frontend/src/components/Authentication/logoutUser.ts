"use server";

import { logoutAction } from "@/lib/auth/actions";

/**
 * Revoke the API session and clear auth cookies.
 * Prefer the `useLogout()` hook in client components — it also clears the
 * React Query cache and redirects.
 */
export async function logoutUser() {
  await logoutAction();
}
