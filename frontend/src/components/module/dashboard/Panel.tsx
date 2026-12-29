"use client";

import * as React from "react";
import { ErrorState } from "@/components/DashboardCommonFile/listUI";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";

/** A card that owns its loading / error state, so one failed request doesn't blank the page. */
export const Panel = ({
  title,
  action,
  query,
  className,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  query: { isError: boolean; isPending: boolean; refetch: () => unknown };
  className?: string;
  children: React.ReactNode;
}) => {
  const t = useT();
  return (
    <section className={cn("min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6", className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {query.isError ? (
        <ErrorState message={t("adash.loadError")} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <div className="h-56 animate-pulse rounded-xl bg-slate-100" role="status" aria-label={t("adash.loading")} />
      ) : (
        children
      )}
    </section>
  );
};
