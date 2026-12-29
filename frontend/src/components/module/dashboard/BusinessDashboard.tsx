"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, CalendarDays, Minus, Ticket } from "lucide-react";

import { Amount, EmptyState, ErrorState, ListPageHeader, StatusPill } from "@/components/DashboardCommonFile/listUI";
import { ForecastChart } from "@/components/module/insights/insightsCharts";
import { StatTile } from "@/components/module/payment/paymentUi";
import { getDashboardCharts, getDashboardOverview, getRecentBookings } from "@/components/services/dashboard.service";
import { getForecast, getInsightsSummary } from "@/components/services/insights.service";
import { getMyEarnings } from "@/components/services/ledger.service";
import { ROLE_HOME } from "@/constants/role.type";
import { useT } from "@/i18n/I18nProvider";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CountBars, RevenueColumns, taka } from "./dashboardCharts";
import { Panel } from "./Panel";

const PERIODS = ["7d", "30d"] as const;
const percent = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);
const linkClass = "text-sm font-medium text-primary hover:underline";

const Change = ({ value }: { value: number | null }) => {
  if (value === null) return null;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className={cn("ml-1.5 inline-flex items-center text-xs font-medium", value > 0 ? "text-emerald-700" : value < 0 ? "text-rose-700" : "text-slate-500")}>
      <Icon size={13} aria-hidden="true" />
      {value > 0 ? "+" : ""}
      {value}%
    </span>
  );
};

/** Owner only: what they earned, and what is still to be settled with the platform. */
const EarningsTiles = () => {
  const t = useT();
  const earnings = useQuery({ queryKey: ["earnings", "me"], queryFn: getMyEarnings });
  const e = earnings.data?.data;
  const value = (n?: number) => (n === undefined ? (earnings.isError ? "—" : "…") : taka(n));
  return (
    <section aria-label={t("odash.money")} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900">{t("odash.money")}</h2>
        <Link href="/owner-dashboard/earnings" className={linkClass}>{t("odash.viewEarnings")}</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t("odash.netEarnings")} value={value(e?.totals.net_earnings)} />
        <StatTile label={e ? t("odash.commissionRate", { n: e.commission_percent }) : t("odash.commission")} value={value(e?.totals.commission)} />
        <StatTile label={t("odash.available")} value={value(e?.available_for_payout)} />
        <StatTile label={t("odash.commissionDue")} value={value(e?.commission_due)} tone={e && e.commission_due > 0 ? "amber" : "slate"} />
      </div>
    </section>
  );
};

/**
 * Admin and Owner → Dashboard. The API scopes every number: an admin sees the whole platform,
 * an owner only their own events.
 */
export default function BusinessDashboard({ role }: { role: "ADMIN" | "OWNER" }) {
  const isOwner = role === "OWNER";
  const base = ROLE_HOME[role];
  const t = useT();
  const [period, setPeriod] = React.useState<(typeof PERIODS)[number]>("30d");

  const overview = useQuery({ queryKey: ["dashboard-overview", role], queryFn: getDashboardOverview });
  const charts = useQuery({ queryKey: ["dashboard-charts", role], queryFn: getDashboardCharts });
  const recent = useQuery({ queryKey: ["dashboard-recent-bookings", role], queryFn: () => getRecentBookings(6) });
  const summary = useQuery({ queryKey: ["insights-summary", period], queryFn: () => getInsightsSummary(`period=${period}`) });
  const forecast = useQuery({ queryKey: ["insights-forecast"], queryFn: () => getForecast("history_weeks=12") });

  const o = overview.data?.data;
  const c = charts.data?.data;
  const k = summary.data?.data?.kpis;
  const bookings = recent.data?.data ?? [];
  const waiting = (query: { isError: boolean }) => (query.isError ? "—" : "…");

  const statuses = [...(c?.bookingStatusData ?? [])].sort((a, b) => b.count - a.count);
  const statusTotal = statuses.reduce((sum, s) => sum + s.count, 0);
  const share = (n: number) => {
    const value = (n / statusTotal) * 100;
    return value < 1 ? "<1%" : `${Math.round(value)}%`;
  };

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader title={t("dash.dashboard")} description={t(isOwner ? "odash.description" : "adash.description")} />

      <section aria-label={t("adash.allTime")} className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">{t("adash.allTime")}</h2>
        {overview.isError ? (
          <ErrorState message={t("adash.loadError")} onRetry={() => void overview.refetch()} />
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label={t("adash.revenue")} value={o ? taka(o.totalRevenue) : "…"} />
            <StatTile label={t("adash.bookings")} value={o ? o.totalBookings.toLocaleString("en-US") : "…"} />
            <StatTile label={t("adash.customers")} value={o ? o.totalCustomers.toLocaleString("en-US") : "…"} />
            <StatTile label={t("adash.activeEvents")} value={o ? o.totalEvents.toLocaleString("en-US") : "…"} />
          </div>
        )}
      </section>

      {isOwner && <EarningsTiles />}

      <section aria-label={t("adash.recentPerformance")} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            {t("adash.recentPerformance")} <span className="text-sm font-normal text-slate-500">{t("adash.vsPrevious")}</span>
          </h2>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5" role="group" aria-label={t("adash.period")}>
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                aria-pressed={period === p}
                className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", period === p ? "bg-primary text-white" : "text-slate-600 hover:bg-slate-50")}
              >
                {t(p === "7d" ? "adash.days7" : "adash.days30")}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={t("adash.revenue")} value={k ? <>{taka(k.revenue)}<Change value={k.revenue_change_percent} /></> : waiting(summary)} />
          <StatTile label={t("adash.bookings")} value={k ? <>{k.bookings.toLocaleString("en-US")}<Change value={k.bookings_change_percent} /></> : waiting(summary)} />
          <StatTile label={t("adash.cancellationRate")} value={k ? percent(k.cancellation_rate) : waiting(summary)} />
          <StatTile label={t("adash.avgRating")} value={k ? (k.avg_rating === null ? "—" : `${k.avg_rating} / 5`) : waiting(summary)} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title={t("adash.revenueByMonth")} query={charts} className="lg:col-span-3">
          <RevenueColumns label={t("adash.revenueByMonth")} data={c?.revenueData ?? []} />
        </Panel>
        <Panel title={t("adash.bookingStatus")} query={charts} className="lg:col-span-2">
          {statuses.length === 0 ? (
            <EmptyState icon={Ticket} title={t("adash.noBookings")} />
          ) : (
            <CountBars rows={statuses.map((s) => ({ key: s.status, label: <StatusPill status={s.status} />, value: s.count, note: share(s.count) }))} />
          )}
        </Panel>
        <Panel title={t("adash.weeklyForecast")} query={forecast} className="lg:col-span-3">
          {forecast.data?.data && <ForecastChart data={forecast.data.data} />}
        </Panel>
        <Panel title={t("adash.topEvents")} query={charts} className="lg:col-span-2">
          {c?.topEventsData.length === 0 && <EmptyState icon={CalendarDays} title={t("odash.noEvents")} />}
          <CountBars
            rows={(c?.topEventsData ?? []).map((e) => ({
              key: e.id,
              label: <Link href={`${base}/event/${e.id}`} className="hover:text-primary hover:underline">{e.title}</Link>,
              value: e.bookings,
            }))}
          />
        </Panel>
      </div>

      <Panel title={t("adash.recentBookings")} query={recent} action={<Link href={`${base}/booking`} className={linkClass}>{t("adash.viewAll")}</Link>}>
        {bookings.length === 0 ? (
          <EmptyState icon={Ticket} title={t("adash.noBookings")} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {bookings.map((b) => (
              <li key={b.id}>
                <Link href={`${base}/booking/${b.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg py-3 hover:bg-slate-50 md:px-2">
                  <span className="min-w-0 flex-1 basis-52">
                    <span className="block truncate text-sm font-medium text-slate-900">{b.event?.title ?? "—"}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {b.customer?.name ?? "—"} · {formatDate(b.createdAt)}
                    </span>
                  </span>
                  <StatusPill status={b.status} />
                  <Amount value={b.total_amount} className="text-sm md:w-28 md:text-right" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
