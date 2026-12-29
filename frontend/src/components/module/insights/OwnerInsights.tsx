"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDownRight, ArrowUpRight, Languages, Lightbulb, Loader2, MessageCircleQuestion, Minus, RefreshCw, Send, Settings2, Sparkles, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, ListPageHeader } from "@/components/DashboardCommonFile/listUI";
import { StatTile } from "@/components/module/payment/paymentUi";
import {
  acceptPrice,
  askInsights,
  getForecast,
  getInsightsSummary,
  getPricing,
  ignorePrice,
  refreshPricing,
  updatePricingSettings,
} from "@/components/services/insights.service";
import type { IInsightsAnswer, IPricingOverview, IPriceSuggestion } from "@/types/insights.types";
import { cn } from "@/lib/utils";
import { ForecastChart, WeekdayBars } from "./insightsCharts";

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");
const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${Math.round(n * 100)}%`);
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const QUALITY_LABEL = { insufficient: "Not enough data", weak: "Little history", fair: "Fair", good: "Good" } as const;

const Card = ({ title, icon: Icon, action, children, className }: { title: string; icon?: React.ElementType; action?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cn("rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6", className)}>
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        {Icon && <Icon size={18} className="text-primary" aria-hidden="true" />}
        {title}
      </h2>
      {action}
    </div>
    {children}
  </section>
);

const Change = ({ value }: { value: number | null }) => {
  if (value === null) return null;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className={cn("ml-1 inline-flex items-center text-xs font-medium", value > 0 ? "text-emerald-700" : value < 0 ? "text-rose-700" : "text-slate-500")}>
      <Icon size={13} aria-hidden="true" />
      {value > 0 ? "+" : ""}
      {value}%
    </span>
  );
};

/**
 * Owner dashboard → Insights (B8 summary + Q&A, B5 forecast, B4 price suggestions).
 * Every number comes from the database; the text is a template (or an LLM when configured).
 * Prices change only when the owner presses "Apply".
 */
export default function OwnerInsights() {
  const [period, setPeriod] = React.useState<"7d" | "30d">("7d");
  const [bangla, setBangla] = React.useState(false);

  const summary = useQuery({ queryKey: ["insights-summary", period], queryFn: () => getInsightsSummary(`period=${period}`) });
  const forecast = useQuery({ queryKey: ["insights-forecast"], queryFn: () => getForecast("history_weeks=12") });

  const s = summary.data?.data;
  const f = forecast.data?.data;

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Insights"
        description="Your bookings, demand forecast and price ideas, computed from your own data. Suggestions never change anything until you accept them."
        action={
          <div className="flex gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5" role="group" aria-label="Period">
              {(["7d", "30d"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  aria-pressed={period === p}
                  className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", period === p ? "bg-primary text-white" : "text-slate-600 hover:bg-slate-50")}
                >
                  {p === "7d" ? "7 days" : "30 days"}
                </button>
              ))}
            </div>
            <Button variant="outline" size="sm" className="h-9 gap-1.5 rounded-xl" onClick={() => setBangla((v) => !v)} aria-pressed={bangla}>
              <Languages size={15} aria-hidden="true" /> {bangla ? "English" : "বাংলা"}
            </Button>
          </div>
        }
      />

      {summary.isError ? (
        <ErrorState message="We couldn't load your insights." onRetry={() => summary.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile label={`Bookings (${period === "7d" ? "7" : "30"} days)`} value={s ? <>{s.kpis.bookings}<Change value={s.kpis.bookings_change_percent} /></> : "…"} />
            <StatTile label="Paid revenue" value={s ? <>{taka(s.kpis.revenue)}<Change value={s.kpis.revenue_change_percent} /></> : "…"} />
            <StatTile
              label="Cancellation rate"
              value={s ? pct(s.kpis.cancellation_rate) : "…"}
              tone={s && (s.kpis.cancellation_rate ?? 0) >= 0.15 ? "amber" : "slate"}
            />
            <StatTile label="Upcoming 14 days full" value={s ? pct(s.kpis.upcoming_occupancy) : "…"} tone={s && s.kpis.upcoming_slots > 0 && (s.kpis.upcoming_occupancy ?? 0) < 0.3 ? "amber" : "slate"} />
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card title={bangla ? "সাপ্তাহিক সারাংশ" : "Summary"} icon={Sparkles} className="lg:col-span-3">
              {summary.isLoading || !s ? (
                <div className="space-y-2" role="status" aria-label="Loading">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-4 animate-pulse rounded bg-slate-100" />
                  ))}
                </div>
              ) : (
                <>
                  <ul className="space-y-2 text-sm leading-relaxed text-slate-700">
                    {(bangla ? s.lines_bn : s.lines_en).map((line, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                        {line}
                      </li>
                    ))}
                  </ul>
                  {s.suggestions.length > 0 && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                      <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-amber-900">
                        <Lightbulb size={15} aria-hidden="true" /> {bangla ? "পরামর্শ" : "Suggestions"}
                      </p>
                      <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
                        {s.suggestions.map((x, i) => (
                          <li key={i}>{bangla ? x.bn : x.en}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="mt-3 text-xs text-slate-400">
                    Written by {s.generated_by === "template" ? "a template from your numbers" : s.generated_by} · a weekly copy is e-mailed every Monday
                  </p>
                </>
              )}
            </Card>

            <Card title="Top events" icon={TrendingUp} className="lg:col-span-2">
              {s && s.top_events.length > 0 ? (
                <ol className="space-y-3">
                  {s.top_events.map((e, i) => (
                    <li key={e.event_id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{i + 1}</span>
                        <span className="truncate font-medium text-slate-800">{e.title}</span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums text-slate-600">
                        {e.bookings} · {taka(e.revenue)}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-slate-500">{s ? "No bookings in this period." : "…"}</p>
              )}
              {s?.busiest && (
                <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                  Busiest: <strong>{DAY_NAMES[s.busiest.dow]} {s.busiest.day_part}</strong> slots, {pct(s.busiest.occupancy)} full on average (last 8 weeks).
                </p>
              )}
            </Card>
          </div>
        </>
      )}

      <Card
        title="Demand forecast — next 4 weeks"
        icon={TrendingUp}
        action={f && <span className="text-xs text-slate-500">Data quality: {QUALITY_LABEL[f.model.data_quality]}</span>}
      >
        {forecast.isError ? (
          <ErrorState message="We couldn't load the forecast." onRetry={() => forecast.refetch()} />
        ) : !f ? (
          <div className="h-56 animate-pulse rounded-xl bg-slate-100" role="status" aria-label="Loading" />
        ) : f.model.data_quality === "insufficient" ? (
          <EmptyState icon={TrendingUp} title="Not enough booking history yet" description={f.note} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <p className="mb-1 text-sm text-slate-700">
                About <strong>{Math.round(f.totals.expected)}</strong> bookings expected in the next 4 weeks (range {f.totals.low}–{f.totals.high}).
              </p>
              <ForecastChart data={f} />
              <p className="mt-3 text-xs text-slate-400">{f.note} Method: {f.model.method}.</p>
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold text-slate-800">Slots filled by weekday (last 12 weeks)</h3>
              <WeekdayBars data={f.weekdays} />
              <p className="mt-4 text-xs text-slate-500">
                Upcoming {f.upcoming.days} days: {f.upcoming.slots} slot(s), {pct(f.upcoming.occupancy)} booked so far.
              </p>
            </div>
          </div>
        )}
      </Card>

      <PricingSection bangla={bangla} />
      <AskBox bangla={bangla} />
    </div>
  );
}

/* --------------------------------- Pricing --------------------------------- */

const ACTION_STYLE = {
  RAISE: { label: "Raise", cls: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", Icon: ArrowUpRight },
  LOWER: { label: "Lower", cls: "bg-amber-50 text-amber-800 ring-amber-600/20", Icon: ArrowDownRight },
  HOLD: { label: "Keep", cls: "bg-slate-50 text-slate-700 ring-slate-500/20", Icon: Minus },
} as const;

function PricingSection({ bangla }: { bangla: boolean }) {
  const queryClient = useQueryClient();
  const [limitsFor, setLimitsFor] = React.useState<IPricingOverview["events"][number] | null>(null);
  const pricing = useQuery({ queryKey: ["insights-pricing"], queryFn: () => getPricing() });
  const data = pricing.data?.data;

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["insights-pricing"] }),
      queryClient.invalidateQueries({ queryKey: ["insights-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["events"] }),
    ]);

  const accept = useMutation({
    mutationFn: (id: string) => acceptPrice(id),
    onSuccess: (res) => {
      toast.success(res.message, { description: "New bookings use the new price. Existing bookings are not affected." });
      void invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const ignore = useMutation({
    mutationFn: (id: string) => ignorePrice(id),
    onSuccess: (res) => {
      toast.success(res.message);
      void invalidate();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const refresh = useMutation({
    mutationFn: () => refreshPricing(),
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.setQueryData(["insights-pricing"], res);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const busy = accept.isPending || ignore.isPending;

  return (
    <Card
      title={bangla ? "দামের পরামর্শ" : "Price suggestions"}
      icon={Lightbulb}
      action={
        <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-xl" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
          {refresh.isPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />} Recalculate
        </Button>
      }
    >
      {pricing.isError ? (
        <ErrorState message="We couldn't load the price suggestions." onRetry={() => pricing.refetch()} />
      ) : !data ? (
        <div className="h-32 animate-pulse rounded-xl bg-slate-100" role="status" aria-label="Loading" />
      ) : data.events.length === 0 ? (
        <EmptyState icon={Lightbulb} title="No approved paid events yet" description="Suggestions appear once an event is approved and has a price." />
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-500">{data.note}</p>
          <ul className="grid gap-4 md:grid-cols-2">
            {data.events.map((row) => (
              <SuggestionCard
                key={row.event.id}
                row={row}
                bangla={bangla}
                busy={busy}
                onAccept={(sg) => accept.mutate(sg.id)}
                onIgnore={(sg) => ignore.mutate(sg.id)}
                onLimits={() => setLimitsFor(row)}
              />
            ))}
          </ul>
          {data.recent_decisions.length > 0 && (
            <details className="mt-4 text-sm text-slate-600">
              <summary className="cursor-pointer font-medium text-slate-700">Recent decisions</summary>
              <ul className="mt-2 space-y-1">
                {data.recent_decisions.map((d) => (
                  <li key={d.id}>
                    {d.event?.title}: {taka(d.current_price)} → {taka(d.suggested_price)} — <strong>{d.status === "ACCEPTED" ? "applied" : "ignored"}</strong>
                    {d.decided_at ? ` on ${new Date(d.decided_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Dhaka" })}` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {limitsFor && <LimitsDialog row={limitsFor} onClose={() => setLimitsFor(null)} onSaved={() => void invalidate()} />}
    </Card>
  );
}

function SuggestionCard({
  row,
  bangla,
  busy,
  onAccept,
  onIgnore,
  onLimits,
}: {
  row: IPricingOverview["events"][number];
  bangla: boolean;
  busy: boolean;
  onAccept: (s: IPriceSuggestion) => void;
  onIgnore: (s: IPriceSuggestion) => void;
  onLimits: () => void;
}) {
  const s = row.suggestion;
  const style = ACTION_STYLE[s?.action ?? "HOLD"];
  const open = s?.status === "OPEN" && s.action !== "HOLD";
  return (
    <li className="flex flex-col rounded-2xl border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900">{row.event.title}</p>
          <p className="text-sm text-slate-500">
            Now {taka(row.event.per_person_price)} · limits ±{row.settings.max_change_percent}%
          </p>
        </div>
        <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset", style.cls)}>
          <style.Icon size={12} aria-hidden="true" /> {style.label}
        </span>
      </div>
      {s ? (
        <>
          {s.action !== "HOLD" && (
            <p className="mt-3 text-lg font-semibold tabular-nums text-slate-900">
              {taka(s.current_price)} → {taka(s.suggested_price)}{" "}
              <span className="text-sm font-medium text-slate-500">
                ({s.change_percent > 0 ? "+" : ""}
                {s.change_percent}%, range {taka(s.band_low)}–{taka(s.band_high)})
              </span>
            </p>
          )}
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            {(bangla ? s.reasons_bn : s.reasons).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-400">
            Confidence: {s.confidence}
            {s.status !== "OPEN" ? ` · ${s.status.toLowerCase()}` : ""}
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm text-slate-500">No suggestion yet.</p>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {open && s && (
          <>
            <Button size="sm" className="rounded-xl" disabled={busy} onClick={() => onAccept(s)}>
              Apply {taka(s.suggested_price)}
            </Button>
            <Button size="sm" variant="outline" className="rounded-xl" disabled={busy} onClick={() => onIgnore(s)}>
              Ignore
            </Button>
          </>
        )}
        <Button size="sm" variant="ghost" className="gap-1.5 rounded-xl text-slate-600" onClick={onLimits}>
          <Settings2 size={14} aria-hidden="true" /> Limits
        </Button>
      </div>
    </li>
  );
}

function LimitsDialog({ row, onClose, onSaved }: { row: IPricingOverview["events"][number]; onClose: () => void; onSaved: () => void }) {
  const [percent, setPercent] = React.useState(String(row.settings.max_change_percent));
  const [base, setBase] = React.useState(row.settings.base_price === null ? "" : String(row.settings.base_price));
  const save = useMutation({
    mutationFn: () =>
      updatePricingSettings(row.event.id, {
        max_change_percent: Number(percent),
        base_price: base.trim() === "" ? null : Number(base),
      }),
    onSuccess: () => {
      toast.success("Price limits saved — the suggestion was recalculated");
      onSaved();
      onClose();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const percentNum = Number(percent);
  const invalid = !Number.isInteger(percentNum) || percentNum < 5 || percentNum > 50 || (base.trim() !== "" && !(Number(base) > 0));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Price limits · {row.event.title}</DialogTitle>
          <DialogDescription>Suggestions always stay within the base price ± this percentage.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="max-change">Maximum change (%)</Label>
            <Input id="max-change" type="number" min={5} max={50} value={percent} onChange={(e) => setPercent(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="base-price">Base price (BDT, optional)</Label>
            <Input id="base-price" type="number" min={1} placeholder={`Current price: ${row.event.per_person_price}`} value={base} onChange={(e) => setBase(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={invalid || save.isPending}>
            {save.isPending && <Loader2 size={14} className="mr-1.5 animate-spin" aria-hidden="true" />}Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ----------------------------------- Q&A ----------------------------------- */

const EXAMPLES = ["Which event earned the most last month?", "How many bookings this week?", "Which day is the busiest?", "What is the forecast for the next 4 weeks?", "গত মাসে কোন ইভেন্টে সবচেয়ে বেশি আয়?"];

function AskBox({ bangla }: { bangla: boolean }) {
  const [question, setQuestion] = React.useState("");
  const [answers, setAnswers] = React.useState<IInsightsAnswer[]>([]);
  const ask = useMutation({
    mutationFn: (q: string) => askInsights(q),
    onSuccess: (res) => {
      setAnswers((prev) => [res.data, ...prev].slice(0, 5));
      setQuestion("");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const submit = (q: string) => {
    if (q.trim().length >= 3) ask.mutate(q.trim());
  };

  return (
    <Card title={bangla ? "প্রশ্ন করুন" : "Ask about your business"} icon={MessageCircleQuestion}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
      >
        <Label htmlFor="insights-question" className="sr-only">
          Question
        </Label>
        <Input id="insights-question" value={question} maxLength={300} placeholder="e.g. Which event earned the most last month?" onChange={(e) => setQuestion(e.target.value)} />
        <Button type="submit" className="gap-1.5 rounded-xl" disabled={ask.isPending || question.trim().length < 3}>
          {ask.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />} Ask
        </Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLES.map((q) => (
          <button key={q} type="button" onClick={() => submit(q)} className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50" disabled={ask.isPending}>
            {q}
          </button>
        ))}
      </div>
      {answers.length > 0 && (
        <ul className="mt-4 space-y-3" aria-live="polite">
          {answers.map((a, i) => (
            <li key={`${a.question}-${i}`} className="rounded-xl bg-slate-50 p-3 text-sm">
              <p className="font-medium text-slate-800">{a.question}</p>
              <p className="mt-1 text-slate-700">{bangla ? a.answer_bn : a.answer_en}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-400">Answers come only from your own bookings, slots and reviews.</p>
    </Card>
  );
}
