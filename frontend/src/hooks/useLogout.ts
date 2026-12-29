"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { logoutAction } from "@/lib/auth/actions";
import { clearOfflineUserData } from "@/lib/pwa";
import { CURRENT_USER_QUERY_KEY } from "./useCurrentUser";

/**
 * Logs the user out everywhere: revokes the API session, deletes the auth
 * cookies, clears all cached (user-specific) queries and navigates to /login.
 *
 * Usage: `const { logout, isLoggingOut } = useLogout();  <button onClick={() => logout()}>`
 */
export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const logout = useCallback(
    async ({ redirectTo = "/login", silent = false }: { redirectTo?: string; silent?: boolean } = {}) => {
      setIsLoggingOut(true);
      try {
        await logoutAction();
      } catch {
        // Cookies are cleared server-side even if the API call failed.
      } finally {
        void clearOfflineUserData(); // C9: drop e-tickets saved for offline use
        queryClient.setQueryData(CURRENT_USER_QUERY_KEY, null);
        queryClient.removeQueries({
          predicate: (query) => query.queryKey[0] !== CURRENT_USER_QUERY_KEY[0],
        });
        setIsLoggingOut(false);
      }
      if (!silent) toast.success("Logged out successfully");
      router.push(redirectTo);
      router.refresh();
    },
    [queryClient, router],
  );

  return { logout, isLoggingOut };
}
