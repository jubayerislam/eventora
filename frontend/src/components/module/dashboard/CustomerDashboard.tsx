"use client";

import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Clock, Compass, MapPin, Ticket, Users } from "lucide-react";

import { Amount, EmptyState, ListPageHeader, SlotWhen, StatusPill } from "@/components/DashboardCommonFile/listUI";
import { reasonLabel } from "@/components/module/discovery/reasons";
import EventCard from "@/components/module/event/EventCard";
import { StatTile } from "@/components/module/payment/paymentUi";
import { getCustomerDashboard } from "@/components/services/dashboard.service";
import { getForYou } from "@/components/services/discovery.service";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { formatDate } from "@/lib/format";
import type { ICustomerTrip } from "@/types/dashboard.types";
import { RevenueColumns, taka } from "./dashboardCharts";
import { Panel } from "./Panel";

const BOOKINGS = "/customer-dashboard/booking";
const DAY = 86_400_000;
const dhakaDay = (d: Date) => Date.parse(d.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }));
/** Calendar days from today to the trip, in Cox's Bazar time. */
const daysUntil = (iso: string) => Math.max(0, Math.round((dhakaDay(new Date(iso)) - dhakaDay(new Date())) / DAY));

const NextTrip = ({ trip }: { trip: ICustomerTrip }) => {
  const t = useT();
  const days = daysUntil(trip.slot.start_at);
  const image = trip.event.images[0];
  return (
    <article className="flex flex-col gap-5 sm:flex-row">
      <div className="relative h-44 w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:h-auto sm:min-h-48 sm:w-64">
        {image && <Image src={image} alt="" fill sizes="(min-width: 640px) 256px, 100vw" className="object-cover" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
          {days === 0 ? t("cdash.today") : days === 1 ? t("cdash.tomorrow") : t("cdash.inDays", { n: days })}
        </span>
        <h3 className="text-xl font-semibold text-slate-900">{trip.event.title}</h3>
        <ul className="space-y-2 text-sm text-slate-600">
          <li className="flex items-start gap-2">
            <CalendarDays size={16} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
            <SlotWhen start={trip.slot.start_at} end={trip.slot.end_at} />
          </li>
          <li className="flex items-center gap-2">
            <MapPin size={16} className="shrink-0 text-slate-400" aria-hidden="true" /> {trip.event.location}
          </li>
          <li className="flex items-center gap-2">
            <Users size={16} className="shrink-0 text-slate-400" aria-hidden="true" /> {t("cdash.seats", { n: trip.seats })}
          </li>
        </ul>
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {trip.ticket_issued_at && (
            <Button asChild className="rounded-xl">
              <Link href={`${BOOKINGS}/${trip.id}/ticket`}>
                <Ticket size={16} aria-hidden="true" /> {t("cdash.viewTicket")}
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" className="rounded-xl">
            <Link href={`${BOOKINGS}/${trip.id}`}>{t("cdash.viewBooking")}</Link>
          </Button>
        </div>
      </div>
    </article>
  );
};

/** Customer → Dashboard: next trip, totals, spending and suggestions, all from the customer's own bookings. */
export default function CustomerDashboard({ name }: { name: string }) {
  const t = useT();
  const query = useQuery({ queryKey: ["customer-dashboard"], queryFn: getCustomerDashboard });
  const forYou = useQuery({ queryKey: ["recommendations", "dashboard"], queryFn: () => getForYou(3), staleTime: 5 * 60_000 });

  const d = query.data?.data;
  const [next, ...later] = d?.nextTrips ?? [];
  const suggestions = forYou.data?.data?.data ?? [];
  const placeholder = query.isError ? "—" : "…";

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader title={name ? t("cdash.hello", { name }) : t("dash.dashboard")} description={t("cdash.description")} />

      {d?.awaitingPayment.map((b) => (
        <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="flex min-w-0 items-center gap-2 text-sm text-amber-900">
            <Clock size={16} className="shrink-0" aria-hidden="true" />
            <span>
              <strong>{t("cdash.finishPaying")}:</strong> {b.event.title}, {taka(b.total_amount)}
            </span>
          </p>
          <Button asChild size="sm" className="rounded-xl">
            <Link href={`${BOOKINGS}/${b.id}`}>{t("cdash.payNow")}</Link>
          </Button>
        </div>
      ))}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t("cdash.upcoming")} value={d ? d.upcomingTrips : placeholder} />
        <StatTile label={t("cdash.completed")} value={d ? d.completedTrips : placeholder} />
        <StatTile label={t("cdash.totalBookings")} value={d ? d.totalBookings : placeholder} />
        <StatTile label={t("cdash.totalSpent")} value={d ? taka(d.totalSpent) : placeholder} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title={t("cdash.nextTrip")} query={query} className="lg:col-span-3">
          {next ? (
            <NextTrip trip={next} />
          ) : (
            <EmptyState
              icon={Compass}
              title={t("cdash.noTrip")}
              description={t("cdash.noTripHint")}
              action={
                <Button asChild className="rounded-xl">
                  <Link href="/event">{t("side.Browse experiences")}</Link>
                </Button>
              }
            />
          )}
        </Panel>
        <Panel title={t("cdash.moreTrips")} query={query} className="lg:col-span-2">
          {later.length === 0 ? (
            <p className="text-sm text-slate-500">{t("cdash.noMoreTrips")}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {later.map((b) => (
                <li key={b.id}>
                  <Link href={`${BOOKINGS}/${b.id}`} className="flex items-center justify-between gap-4 rounded-lg py-3 hover:bg-slate-50">
                    <span className="min-w-0 text-sm font-medium text-slate-900">{b.event.title}</span>
                    <SlotWhen start={b.slot.start_at} className="shrink-0 text-right" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          title={t("adash.recentBookings")}
          query={query}
          className="lg:col-span-3"
          action={<Link href={BOOKINGS} className="text-sm font-medium text-primary hover:underline">{t("adash.viewAll")}</Link>}
        >
          {d?.recentBookings.length === 0 ? (
            <EmptyState icon={Ticket} title={t("adash.noBookings")} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {d?.recentBookings.map((b) => (
                <li key={b.id}>
                  <Link href={`${BOOKINGS}/${b.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg py-3 hover:bg-slate-50">
                    <span className="min-w-0 flex-1 basis-44">
                      <span className="block truncate text-sm font-medium text-slate-900">{b.event.title}</span>
                      <span className="block text-xs text-slate-500">{formatDate(b.createdAt)}</span>
                    </span>
                    <StatusPill status={b.status} />
                    <Amount value={b.total_amount} className="text-sm md:w-24 md:text-right" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t("cdash.spending")} query={query} className="lg:col-span-2">
          {d?.spendingData.some((m) => m.revenue > 0) ? (
            <RevenueColumns label={t("cdash.spending")} data={d.spendingData} />
          ) : (
            <p className="text-sm text-slate-500">{t("cdash.noSpending")}</p>
          )}
        </Panel>
      </div>

      {suggestions.length > 0 && (
        <section aria-labelledby="suggestions-heading" className="space-y-4">
          <h2 id="suggestions-heading" className="text-base font-semibold text-slate-900">{t("cdash.recommended")}</h2>
          <ul className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {suggestions.map((event) => (
              <li key={event.id}>
                <EventCard event={event} badge={reasonLabel(event.recommendation.reasons)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
