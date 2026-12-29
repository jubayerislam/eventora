'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, CalendarX2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getEvents } from '@/app/(withCommonLayout)/event/_actions';
import { IEvent } from '@/types/event.types';
import EventCard from '@/components/module/event/EventCard';
import { useT } from '@/i18n/I18nProvider';

const cardWidth = 'min-w-[90%] md:min-w-[48%] lg:min-w-[32%]';

function EventCardSkeleton() {
  return (
    <div className={`${cardWidth} snap-start`} aria-hidden="true">
      <div className="bg-white rounded-panel border border-slate-100 p-3">
        <div className="aspect-[16/10] rounded-card bg-slate-200 animate-pulse" />
        <div className="px-3 py-5 space-y-3">
          <div className="h-3 w-24 rounded bg-slate-200 animate-pulse" />
          <div className="h-6 w-3/4 rounded bg-slate-200 animate-pulse" />
          <div className="h-3 w-1/2 rounded bg-slate-200 animate-pulse" />
          <div className="h-10 w-full rounded-full bg-slate-100 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export default function EventSlider() {
  const sliderRef = useRef<HTMLUListElement>(null);
  const t = useT();

  const { data: eventsResponse, isLoading, isError, refetch, isFetching } = useQuery({
    queryFn: () => getEvents('limit=8'),
    queryKey: ['events', 'popular'],
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 20,
  });

  // Tolerate both `{ success, data: { data: [] } }` and an error-shaped `{ success: false }` response.
  const response = eventsResponse as { success?: boolean; data?: { data?: unknown } } | undefined;
  const failed = isError || response?.success === false;
  const events: IEvent[] = Array.isArray(response?.data?.data) ? (response!.data!.data as IEvent[]) : [];

  const scroll = (direction: 'left' | 'right') => {
    if (sliderRef.current) {
      const { scrollLeft, clientWidth } = sliderRef.current;
      const move = direction === 'left' ? -clientWidth : clientWidth;
      sliderRef.current.scrollTo({ left: scrollLeft + move, behavior: 'smooth' });
    }
  };

  const showSliderControls = !isLoading && !failed && events.length > 1;

  return (
    <section className="py-12 bg-slate-50 overflow-hidden" aria-labelledby="popular-events-heading">
      <div className="container-max px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-secondary-dark font-black text-xs uppercase tracking-[0.3em]">
              <span className="h-2 w-2 rounded-full bg-secondary motion-safe:animate-pulse" aria-hidden="true" />
              {t('ev.exploreBrand')}
            </div>
            <h2 id="popular-events-heading" className="text-3xl md:text-5xl font-black text-slate-900 tracking-tight">
              {t('ev.popular1')} <span className="text-primary italic">{t('ev.popular2')}</span>
            </h2>
          </div>

          {showSliderControls && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => scroll('left')}
                aria-label={t('ev.scrollLeft')}
                aria-controls="popular-events-slider"
                className="h-12 w-12 rounded-full border border-slate-200 flex items-center justify-center hover:bg-slate-900 hover:text-white transition-all bg-white shadow-xl active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scroll('right')}
                aria-label={t('ev.scrollRight')}
                aria-controls="popular-events-slider"
                className="h-12 w-12 rounded-full border border-slate-200 flex items-center justify-center hover:bg-slate-900 hover:text-white transition-all bg-white shadow-xl active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="flex gap-6 overflow-hidden" role="status" aria-label={t('ev.loading')}>
            <EventCardSkeleton />
            <EventCardSkeleton />
            <EventCardSkeleton />
          </div>
        ) : failed ? (
          <div className="rounded-panel border border-dashed border-slate-300 bg-white p-10 text-center" role="alert">
            <p className="text-lg font-bold text-slate-900">{t('ev.loadFailed')}</p>
            <p className="mt-1 text-sm text-slate-500">{t('ev.checkConnection')}</p>
            <Button variant="outline" className="mt-6 rounded-full" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={isFetching ? 'animate-spin' : ''} aria-hidden="true" /> {t('common.tryAgain')}
            </Button>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-panel border border-dashed border-slate-300 bg-white p-10 text-center">
            <CalendarX2 className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
            <p className="mt-4 text-lg font-bold text-slate-900">{t('ev.noneYet')}</p>
            <p className="mt-1 text-sm text-slate-500">{t('ev.noneYetText')}</p>
          </div>
        ) : (
          <ul
            id="popular-events-slider"
            ref={sliderRef}
            className="flex gap-6 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-4 pt-2"
          >
            {events.map((event) => (
              <li key={event.id} className={`${cardWidth} snap-start`}>
                <EventCard event={event} />
              </li>
            ))}
          </ul>
        )}

        <div className="mt-8 text-center">
          <Link
            href="/event"
            className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:text-primary-dark rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t('ev.viewAll')} <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
