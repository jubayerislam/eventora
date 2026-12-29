"use client";

import ErrorState from "../_components/ErrorState";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      error={error}
      reset={reset}
      title="This section failed to load"
      homeHref="/"
      homeLabel="Back to site"
      compact
    />
  );
}
