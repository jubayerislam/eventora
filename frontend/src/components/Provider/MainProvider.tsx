"use client";

import React from "react";
import { Toaster } from "sonner";
import QueryProvider from "./QueryProvider";

/**
 * App-wide client providers. No PersistGate / redux-persist: the page HTML is
 * rendered on the server, and auth state is derived from the httpOnly cookie
 * via `useCurrentUser()` (see src/hooks/useCurrentUser.ts).
 */
const Provider = ({ children }: { children: React.ReactNode }) => {
  return (
    <QueryProvider>
      <Toaster position="top-right" richColors />
      {children}
    </QueryProvider>
  );
};

export default Provider;
