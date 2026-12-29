"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorStateProps {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
  homeHref?: string;
  homeLabel?: string;
  compact?: boolean;
}

/** Shared UI for route-level error boundaries (error.tsx files). */
export default function ErrorState({
  error,
  reset,
  title = "Something went wrong",
  homeHref = "/",
  homeLabel = "Go to home",
  compact = false,
}: ErrorStateProps) {
  useEffect(() => {
    // Surface the error for monitoring; the message is not shown to users.
    console.error(error);
  }, [error]);

  return (
    <div
      role="alert"
      className={
        compact
          ? "flex w-full items-center justify-center p-6"
          : "flex min-h-[60vh] w-full items-center justify-center px-6 py-16"
      }
    >
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertTriangle aria-hidden="true" size={24} />
        </div>
        <h1 className="text-xl font-bold text-neutral-900">{title}</h1>
        <p className="mt-2 text-sm text-neutral-600">
          We couldn&apos;t load this page. Please try again — if the problem continues, come back
          in a few minutes.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-xs text-neutral-400">Reference: {error.digest}</p>
        )}
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <RotateCcw aria-hidden="true" size={16} />
            Try again
          </button>
          <Link
            href={homeHref}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-neutral-200 px-5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {homeLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
