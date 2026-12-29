"use client";

import * as React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bot, ChevronDown } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  ListBody,
  ListCard,
  ListFooter,
  StatusPill,
  StatusTabs,
  TableSkeletonRows,
  headRowClass,
  rowClass,
  thClass,
  thFirstClass,
  thLastClass,
  theadClass,
} from "@/components/DashboardCommonFile/listUI";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import { getAiLogs } from "@/components/services/weather.service";
import type { IAiLog } from "@/types/weather.types";

const TABS = [
  { value: "ALL", label: "All" },
  { value: "decision", label: "Human decisions" },
  { value: "assess_slot", label: "Assessments" },
  { value: "fetch_forecast", label: "Forecast downloads" },
  { value: "run", label: "Runs" },
] as const;
const LIMIT = 15;

const ACTION_LABEL: Record<string, string> = {
  run: "Run",
  fetch_forecast: "Forecast download",
  assess_slot: "Slot assessment",
  write_message: "Message (LLM)",
  decision: "Human decision",
  set_signal: "Port signal set",
  update_settings: "Settings changed",
};

/** One-line summary of what the agent suggested / the human decided. */
const summarize = (log: IAiLog): string => {
  const out = (log.output ?? {}) as Record<string, unknown>;
  const input = (log.input ?? {}) as Record<string, unknown>;
  if (log.action === "assess_slot") return `${String(input.event ?? "")}: ${String(out.level ?? "")} — ${((out.reasons as string[]) ?? [])[0] ?? ""}`;
  if (log.action === "decision") return `${String(input.decision ?? "")} on a ${String(input.suggested_level ?? "")} suggestion${input.note ? ` · “${String(input.note)}”` : ""}`;
  if (log.action === "fetch_forecast") return log.success ? `${log.ref_id}: ${String(out.hours ?? 0)} forecast hours` : `${log.ref_id}: ${log.error ?? "failed"}`;
  if (log.action === "run") {
    const levels = (out.levels ?? {}) as Record<string, number>;
    return `${String(input.trigger ?? "")}: ${String(out.assessed ?? 0)} slots · ${levels.UNSAFE ?? 0} unsafe · ${levels.CAUTION ?? 0} caution${out.stale ? ` · ${String(out.stale)} stale` : ""}`;
  }
  if (log.action === "set_signal") return `Signal ${String(input.from ?? 0)} → ${String(input.to ?? 0)}${input.note ? ` · ${String(input.note)}` : ""}`;
  return log.error ?? "";
};

/** Admin: "AI activity" — every agent call and every human decision (AiLog). */
export default function AiActivityLog() {
  const [tab, setTab] = React.useState<string>("ALL");
  const [page, setPage] = React.useState(1);
  const [open, setOpen] = React.useState<string | null>(null);

  const qs = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
  if (tab !== "ALL") qs.set("action", tab);
  const queryString = qs.toString();
  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["ai-logs", queryString],
    queryFn: () => getAiLogs(queryString),
    placeholderData: keepPreviousData,
  });
  const rows = data?.data?.data ?? [];
  const total = data?.data?.meta?.total ?? 0;

  return (
    <ListCard>
      <StatusTabs
        tabs={TABS}
        value={tab}
        onChange={(v) => {
          setTab(v);
          setPage(1);
        }}
        label="Filter AI activity"
      />
      <ListBody isLoading={isLoading} isRefreshing={!isLoading && isFetching}>
        {isError ? (
          <ErrorState message="We couldn't load the AI activity." onRetry={() => refetch()} />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left">
                <caption className="sr-only">AI activity</caption>
                <thead className={theadClass}>
                  <tr className={headRowClass}>
                    <th scope="col" className={thFirstClass}>When</th>
                    <th scope="col" className={thClass}>What</th>
                    <th scope="col" className={thClass}>By</th>
                    <th scope="col" className={thClass}>Summary</th>
                    <th scope="col" className={thLastClass}><span className="sr-only">Details</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading && <TableSkeletonRows columns={5} rows={5} />}
                  {!isLoading &&
                    rows.map((log) => (
                      <React.Fragment key={log.id}>
                        <tr className={rowClass}>
                          <td className="whitespace-nowrap py-3 pl-6 pr-3 text-xs text-slate-600">
                            {formatDhakaDate(log.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                          </td>
                          <td className="px-3 py-3">
                            <p className="text-sm font-medium text-slate-900">{ACTION_LABEL[log.action] ?? log.action}</p>
                            {!log.success && <StatusPill status="FAILED" label="Failed" />}
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-600">
                            {log.provider === "human" ? (log.actor?.name ?? "A user") : log.provider}
                            {log.provider !== "human" && log.actor ? <span className="block text-slate-400">run by {log.actor.name}</span> : null}
                            {log.duration_ms !== null && <span className="block text-slate-400">{log.duration_ms} ms</span>}
                          </td>
                          <td className="max-w-md px-3 py-3 text-sm text-slate-700">
                            <span className="line-clamp-2">{summarize(log)}</span>
                          </td>
                          <td className="py-3 pl-3 pr-6 text-right">
                            <button
                              type="button"
                              onClick={() => setOpen(open === log.id ? null : log.id)}
                              aria-expanded={open === log.id}
                              className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              Details <ChevronDown size={14} className={open === log.id ? "rotate-180" : ""} aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                        {open === log.id && (
                          <tr>
                            <td colSpan={5} className="bg-slate-50 px-6 py-3">
                              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all text-xs text-slate-700">
                                {JSON.stringify({ input: log.input, output: log.output, error: log.error }, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                </tbody>
              </table>
            </div>
            {!isLoading && rows.length === 0 && <EmptyState icon={Bot} title="No activity yet" description="Runs, assessments and decisions appear here." />}
          </>
        )}
      </ListBody>
      {!isError && <ListFooter page={page} limit={LIMIT} rowCount={rows.length} total={total} noun="entries" isLoading={isFetching} onPageChange={setPage} />}
    </ListCard>
  );
}
