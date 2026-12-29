import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, CalendarHeart, Info, Route } from 'lucide-react';
import { DESTINATIONS, getDestination } from '@/config/destinations';
import WaveDivider from '@/components/Common/WaveDivider';
import DestinationCard from '@/components/module/destination/DestinationCard';
import EventCard from '@/components/module/event/EventCard';
import OsmMap from '@/components/module/map/OsmMap';
import SeaToday from '@/components/module/weather/SeaToday';
import { getPublicEventsAction } from '@/components/services/event.actions';
import { getDictionary } from '@/i18n/server';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = getDestination((await params).slug);
  if (!d) return { title: 'Destination not found' };
  return {
    title: d.name.en,
    description: d.intro.en,
    alternates: { canonical: `/destinations/${d.slug}` },
    openGraph: { title: d.name.en, description: d.tagline.en, images: [d.images[0]] },
  };
}

export default async function DestinationPage({ params }: Props) {
  const d = getDestination((await params).slug);
  if (!d) notFound();
  const { t, locale } = await getDictionary();
  const query = new URLSearchParams({ location: d.eventLocation, limit: '6' });
  const result = await getPublicEventsAction(query.toString());
  const events = result.success ? (result.data?.data ?? []) : [];
  const others = DESTINATIONS.filter((x) => x.slug !== d.slug).slice(0, 4);
  const facts = [
    { icon: CalendarHeart, title: t('dest.bestTime'), text: d.bestTime[locale] },
    { icon: Route, title: t('dest.gettingThere'), text: d.gettingThere[locale] },
    { icon: Info, title: t('dest.goodToKnow'), text: d.goodToKnow[locale] },
  ];
  const heading = 'text-3xl font-black tracking-tight text-slate-900 md:text-4xl';

  return (
    <article>
      <header className="relative isolate flex min-h-[420px] items-end overflow-hidden bg-slate-900 md:min-h-[560px]">
        <Image src={d.images[0]} alt={d.name[locale]} fill priority sizes="100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-900/90 via-slate-900/35 to-slate-900/10" aria-hidden="true" />
        <div className="container-max px-6 w-full pb-20 md:pb-28">
          <nav aria-label="Breadcrumb" className="mb-3 text-sm font-bold text-white">
            <Link href="/destinations" className="underline-offset-4 hover:underline">{t('nav.destinations')}</Link>
            <span aria-hidden="true"> / </span>
            <span aria-current="page">{d.name[locale]}</span>
          </nav>
          <h1 className="text-5xl font-black tracking-tight text-white md:text-7xl">{d.name[locale]}</h1>
          <p className="mt-3 text-lg font-medium text-slate-100 md:text-xl">{d.tagline[locale]}</p>
        </div>
        <WaveDivider />
      </header>

      <div className="container-max px-6 space-y-16 py-10 md:py-14">
        <section className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-start">
          <div className="space-y-8">
            <p className="text-lg leading-relaxed text-slate-700 md:text-xl">{d.intro[locale]}</p>
            <dl className="space-y-5">
              {facts.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex gap-4">
                  <Icon className="mt-0.5 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
                  <div>
                    <dt className="font-black text-slate-900">{title}</dt>
                    <dd className="mt-0.5 leading-relaxed text-slate-600">{text}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <section aria-labelledby="highlights-heading">
              <h2 id="highlights-heading" className="text-2xl font-black tracking-tight text-slate-900">{t('dest.highlights')}</h2>
              <ul className="mt-3 divide-y divide-slate-200">
                {d.highlights.map((h) => (
                  <li key={h.title.en} className="py-3">
                    <h3 className="font-black text-slate-900">{h.title[locale]}</h3>
                    <p className="leading-relaxed text-slate-600">{h.text[locale]}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="relative col-span-2 aspect-[16/9] overflow-hidden rounded-3xl bg-slate-100">
              <Image src={d.images[1]} alt="" fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            </div>
            <div className="relative aspect-square overflow-hidden rounded-3xl bg-slate-100">
              <Image src={d.images[2]} alt="" fill sizes="(min-width: 1024px) 22vw, 50vw" className="object-cover" />
            </div>
            <OsmMap
              pins={[{ id: d.slug, lat: d.lat, lng: d.lng, label: d.name[locale] }]}
              defaultZoom={10}
              className="aspect-square h-auto rounded-3xl"
              ariaLabel={t('dest.map', { name: d.name[locale] })}
            />
          </div>
        </section>

        <SeaToday place={d.weatherPlace} />

        <section aria-labelledby="dest-events-heading">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="dest-events-heading" className={heading}>{t('dest.events', { name: d.name[locale] })}</h2>
            <Link
              href={events.length ? `/event?location=${encodeURIComponent(d.eventLocation)}` : '/event'}
              className="inline-flex items-center gap-2 text-sm font-black text-primary hover:text-primary-dark"
            >
              {t('ev.viewAll')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          {events.length ? (
            <ul className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => (
                <li key={event.id}>
                  <EventCard event={event} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 rounded-3xl bg-slate-50 p-8 text-slate-600">{t(result.success ? 'dest.noEvents' : 'ev.loadFailed')}</p>
          )}
        </section>

        <section aria-labelledby="dest-more-heading">
          <h2 id="dest-more-heading" className={heading}>{t('dest.more')}</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {others.map((x) => (
              <li key={x.slug}>
                <DestinationCard destination={x} locale={locale} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  );
}
