"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCurrentUserAction } from "@/lib/auth/actions";
import type { ICurrentUser } from "@/types/auth.types";

export const CURRENT_USER_QUERY_KEY = ["current-user"] as const;

/**
 * The logged-in user (name, email, role, image) or `null` when logged out.
 * Backed by a server action that verifies the httpOnly access-token cookie —
 * no token is ever stored in the browser.
 *
 * Usage: `const { user, isLoading, isLoggedIn } = useCurrentUser();`
 */
export function useCurrentUser() {
  const query = useQuery<ICurrentUser | null>({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: () => getCurrentUserAction(),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
  });

  const user = query.data ?? null;
  return {
    user,
    isLoggedIn: !!user,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

/** Helpers to update the cached user after login / logout. */
export function useCurrentUserCache() {
  const queryClient = useQueryClient();
  return {
    setUser: (user: ICurrentUser | null) =>
      queryClient.setQueryData(CURRENT_USER_QUERY_KEY, user),
    invalidate: () => queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY }),
  };
}
