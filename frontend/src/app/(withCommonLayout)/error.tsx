"use client";

import ErrorState from "../_components/ErrorState";

export default function CommonLayoutError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorState error={error} reset={reset} homeHref="/event" homeLabel="Browse events" />;
}
