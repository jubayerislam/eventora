"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Eye, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getAuditLogs } from "@/components/services/audit.service";
import { useServerManagedDataTable } from "@/hooks/useServerManagedDataTable";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import {
  EmptyState,
  ErrorState,
  InitialsAvatar,
  ListBody,
  ListCard,
  ListFooter,
  ListPageHeader,
  ListToolbar,
  MobileSkeletonItems,
  SearchField,
  TableSkeletonRows,
  headRowClass,
  rowClass,
  thClass,
  thFirstClass,
  thLastClass,
  theadClass,
  toTitle,
} from "@/components/DashboardCommonFile/listUI";
import { cn } from "@/lib/utils";
import type { IAuditLog } from "@/types/audit.types";

const DEFAULT_LIMIT = 25;
const ROLES = ["ADMIN", "OWNER"] as const;

const selectClass =
  "h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

const ACTION_TONE: Record<string, string> = {
  PAYMENT_VERIFIED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  PAYMENT_REJECTED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  REFUND_MARKED: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  SLOT_CANCELLED: "bg-orange-50 text-orange-700 ring-orange-600/20",
  OWNER_DELETED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  PAYMENT_SETTINGS_UPDATED: "bg-violet-50 text-violet-700 ring-violet-600/20",
};

const ActionBadge = ({ action }: { action: string }) => (
  <span
    className={cn(
      "inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
      ACTION_TONE[action] ?? "bg-sky-50 text-sky-700 ring-sky-600/20",
    )}
  >
    {toTitle(action)}
  </span>
);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const show = (v: unknown) => (v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v));

/** Field-by-field before → after (changed fields highlighted). */
const ChangeTable = ({ before, after }: { before: unknown; after: unknown }) => {
  const b = isRecord(before) ? before : {};
  const a = isRecord(after) ? after : {};
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)]));
  if (keys.length === 0) return <p className="text-sm text-slate-500">No details recorded.</p>;
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Field</th>
            <th scope="col" className="px-3 py-2 font-medium">Before</th>
            <th scope="col" className="px-3 py-2 font-medium">After</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {keys.map((k) => {
            const changed = k in a && show(b[k]) !== show(a[k]);
            return (
              <tr key={k} className={cn(changed && "bg-amber-50/50")}>
                <td className="px-3 py-2 font-medium text-slate-700">{k}</td>
                <td className="max-w-[200px] break-words px-3 py-2 text-slate-500">{show(b[k])}</td>
                <td className={cn("max-w-[200px] break-words px-3 py-2", changed ? "font-medium text-slate-900" : "text-slate-500")}>
                  {k in a ? show(a[k]) : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const Actor = ({ log }: { log: IAuditLog }) => (
  <div className="flex items-center gap-2.5">
    <InitialsAvatar name={log.actor_name ?? "System"} />
    <div className="min-w-0 max-w-[200px]">
      <p className="truncate text-sm font-medium text-slate-900">{log.actor_name ?? "System"}</p>
      <p className="truncate text-xs text-slate-500">
        {log.actor_role ? toTitle(log.actor_role) : "—"}
        {log.actor_email ? ` · ${log.actor_email}` : ""}
      </p>
    </div>
  </div>
);

const AuditLogListInner = () => {
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get("searchTerm") || "");
  const [active, setActive] = useState<IAuditLog | null>(null);

  const { optimisticPaginationState, isRouteRefreshPending, updateParams, handlePaginationChange } = useServerManagedDataTable({
    searchParams,
    defaultPage: 1,
    defaultLimit: DEFAULT_LIMIT,
  });
  const page = optimisticPaginationState.pageIndex + 1;
  const limit = optimisticPaginationState.pageSize;
  const action = searchParams.get("action") ?? "";
  const entity = searchParams.get("entity") ?? "";
  const role = searchParams.get("actor_role") ?? "";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const searchTerm = searchParams.get("searchTerm")?.trim() ?? "";

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (action) params.set("action", action);
    if (entity) params.set("entity", entity);
    if ((ROLES as readonly string[]).includes(role)) params.set("actor_role", role);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (searchTerm) params.set("searchTerm", searchTerm);
    return params.toString();
  }, [page, limit, action, entity, role, from, to, searchTerm]);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["audit-logs", queryString],
    queryFn: () => getAuditLogs(queryString),
    placeholderData: keepPreviousData,
  });
  const logs: IAuditLog[] = data?.data?.data ?? [];
  const total = data?.data?.meta?.total ?? 0;
  const actions = data?.data?.filters?.actions ?? [];
  const entities = data?.data?.filters?.entities ?? [];
  const hasFilters = Boolean(action || entity || role || from || to || searchTerm);
  const isRefreshing = !isLoading && (isFetching || isRouteRefreshPending);

  const clearAll = () => {
    setSearchInput("");
    updateParams({ action: undefined, entity: undefined, actor_role: undefined, from: undefined, to: undefined, searchTerm: undefined });
  };

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Audit log"
        total={total}
        description="Who changed what: approvals, payment verifications, refunds, settings and slot cancellations."
      />

      <ListCard>
        <ListToolbar>
          <SearchField
            id="audit-search"
            label="Search the audit log"
            placeholder="Search actor, record id or action"
            value={searchInput}
            onChange={setSearchInput}
            onSubmit={() => updateParams({ searchTerm: searchInput.trim() || undefined })}
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="audit-action">Action</label>
            <select id="audit-action" className={selectClass} value={action} onChange={(e) => updateParams({ action: e.target.value || undefined })}>
              <option value="">All actions</option>
              {[...new Set([...actions, ...(action ? [action] : [])])].map((a) => (
                <option key={a} value={a}>{toTitle(a)}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="audit-entity">Record type</label>
            <select id="audit-entity" className={selectClass} value={entity} onChange={(e) => updateParams({ entity: e.target.value || undefined })}>
              <option value="">All records</option>
              {[...new Set([...entities, ...(entity ? [entity] : [])])].map((en) => (
                <option key={en} value={en}>{toTitle(en)}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="audit-role">Actor role</label>
            <select id="audit-role" className={selectClass} value={role} onChange={(e) => updateParams({ actor_role: e.target.value || undefined })}>
              <option value="">Admins & owners</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>{toTitle(r)}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="audit-from">From date</label>
            <input id="audit-from" type="date" className={selectClass} value={from} max={to || undefined} onChange={(e) => updateParams({ from: e.target.value || undefined })} />
            <span className="text-sm text-slate-400" aria-hidden="true">–</span>
            <label className="sr-only" htmlFor="audit-to">To date</label>
            <input id="audit-to" type="date" className={selectClass} value={to} min={from || undefined} onChange={(e) => updateParams({ to: e.target.value || undefined })} />
            {hasFilters && (
              <Button variant="ghost" size="sm" className="rounded-xl text-slate-600" onClick={clearAll}>
                Reset
              </Button>
            )}
          </div>
        </ListToolbar>

        <ListBody isLoading={isLoading} isRefreshing={isRefreshing}>
          {isError ? (
            <ErrorState message={error instanceof Error ? error.message : "We couldn't load the audit log."} onRetry={() => refetch()} />
          ) : (
            <>
              <ul className="divide-y divide-slate-100 md:hidden">
                {isLoading ? (
                  <MobileSkeletonItems />
                ) : (
                  logs.map((log) => (
                    <li key={log.id} className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <ActionBadge action={log.action} />
                        <span className="text-xs text-slate-500">{formatDhakaDate(log.createdAt, { dateStyle: "medium", timeStyle: "short" })}</span>
                      </div>
                      <Actor log={log} />
                      <p className="truncate text-xs text-slate-500">
                        {toTitle(log.entity)} · {log.entity_id ?? "—"}
                      </p>
                      <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setActive(log)}>
                        <Eye className="mr-1.5 h-4 w-4" aria-hidden="true" /> Details
                      </Button>
                    </li>
                  ))
                )}
              </ul>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[960px] text-left">
                  <caption className="sr-only">Audit log</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>When</th>
                      <th scope="col" className={thClass}>Actor</th>
                      <th scope="col" className={thClass}>Action</th>
                      <th scope="col" className={thClass}>Record</th>
                      <th scope="col" className={thClass}>IP</th>
                      <th scope="col" className={thLastClass}><span className="sr-only">Details</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && <TableSkeletonRows columns={6} />}
                    {!isLoading &&
                      logs.map((log) => (
                        <tr key={log.id} className={rowClass}>
                          <td className="whitespace-nowrap py-3 pl-6 pr-3 text-sm text-slate-600">
                            {formatDhakaDate(log.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                          </td>
                          <td className="px-3 py-3"><Actor log={log} /></td>
                          <td className="px-3 py-3"><ActionBadge action={log.action} /></td>
                          <td className="px-3 py-3">
                            <p className="text-sm font-medium text-slate-900">{toTitle(log.entity)}</p>
                            <p className="max-w-[220px] truncate font-mono text-xs text-slate-500" title={log.entity_id ?? undefined}>
                              {log.entity_id ?? "—"}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-500">{log.ip ?? "—"}</td>
                          <td className="py-3 pl-3 pr-6 text-right">
                            <button
                              type="button"
                              onClick={() => setActive(log)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <Eye size={14} aria-hidden="true" /> Details
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {!isLoading && logs.length === 0 && (
                <EmptyState
                  icon={ScrollText}
                  title={hasFilters ? "No entries match your filters" : "No audit entries yet"}
                  description={hasFilters ? "Try a different action, record type or date range." : "Sensitive admin and owner actions will be recorded here."}
                  action={
                    hasFilters && (
                      <Button variant="outline" size="sm" className="rounded-xl" onClick={clearAll}>
                        Clear filters
                      </Button>
                    )
                  }
                />
              )}
            </>
          )}
        </ListBody>

        {!isError && (
          <ListFooter
            page={page}
            limit={data?.data?.meta?.limit ?? limit}
            rowCount={logs.length}
            total={total}
            noun="entries"
            isLoading={isFetching || isRouteRefreshPending}
            onPageChange={(p) => handlePaginationChange({ pageIndex: p - 1, pageSize: limit })}
          />
        )}
      </ListCard>

      <Dialog open={Boolean(active)} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{active ? toTitle(active.action) : "Audit entry"}</DialogTitle>
            <DialogDescription>
              {active &&
                `${active.actor_name ?? "System"} · ${formatDhakaDate(active.createdAt, { dateStyle: "medium", timeStyle: "medium" })}`}
            </DialogDescription>
          </DialogHeader>
          {active && (
            <div className="space-y-4">
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-500">Record</dt>
                  <dd className="break-all font-medium text-slate-900">
                    {toTitle(active.entity)} · <span className="font-mono text-xs">{active.entity_id ?? "—"}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">IP address</dt>
                  <dd className="font-mono text-xs text-slate-700">{active.ip ?? "—"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Device</dt>
                  <dd className="line-clamp-2 text-xs text-slate-600">{active.user_agent ?? "—"}</dd>
                </div>
              </dl>
              <ChangeTable before={active.before} after={active.after} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

/** C6 admin viewer. `useSearchParams` requires a Suspense boundary for prerendering. */
const AuditLogList = () => (
  <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-200/60" />}>
    <AuditLogListInner />
  </Suspense>
);

export default AuditLogList;
