'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import Autoplay from 'embla-carousel-autoplay';
import { toast } from 'sonner';
import {
  MapPin,

  Ticket,
  ChevronLeft,
  Share2,
  Star,
  ShieldCheck,
  Mail,
  Building2,
  BadgeCheck,
  Info,
  ArrowRight,
  Pause,
  Play,
  CalendarDays,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from '@/components/ui/carousel';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { getEventsById } from '@/app/(withCommonLayout)/event/_actions';
import CreateReview from '../review/CreateReview';
import SlotPicker from './SlotPicker';
import EventLocationMap from '@/components/module/discovery/EventLocationMap';
import SimilarEvents from '@/components/module/discovery/SimilarEvents';
import { LEVEL_STYLE, useEventSafety } from '@/components/module/weather/weatherUi';
import type { IEventSlot } from '@/types/slot.types';
import { formatSlotDate, formatSlotRange, formatSlotShort } from '@/lib/slotTime';
import { useT } from '@/i18n/I18nProvider';

const formatBDT = (value: number) => value.toLocaleString('en-US');

export default function EventDetails({ id }: { id: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['event', id],
    queryFn: () => getEventsById(id),
  });

  const event = (data as { success?: boolean; data?: import('@/types/event.types').IEvent } | undefined)?.data;
  const [mainApi, setMainApi] = React.useState<CarouselApi>();
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [guestCount, setGuestCount] = React.useState([1]);
  const [selectedSlot, setSelectedSlot] = React.useState<IEventSlot | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(true);
  const t = useT();
  // B2: sea-safety notice for the upcoming dates (hidden when unavailable)
  const { safety } = useEventSafety(event?.id);

  // stopOnInteraction: any manual swipe/click pauses autoplay (WCAG 2.2.2).
  // Lazy useState: created once and safe to read during render (unlike ref.current).
  const [plugin] = React.useState(() =>
    Autoplay({ delay: 5000, stopOnInteraction: true, stopOnMouseEnter: true }),
  );

  const images = event?.images?.length ? event.images : ['/placeholder.svg'];
  const reviews = event?.reviews ?? [];
  // Total seats left over all upcoming dates; the slider is limited by the chosen slot
  const remainingSeats = Math.max(0, event?.upcoming_remaining_seats ?? event?.remaining_seats ?? 0);
  const soldOut = remainingSeats <= 0;
  const slotSeats = Math.max(0, selectedSlot?.remaining_seats ?? 0);
  const guests = Math.min(guestCount[0] ?? 1, Math.max(slotSeats, 1));
  const totalPrice = (event?.per_person_price || 0) * guests;
  const rating = Number(event?.average_rating) || 0;

  React.useEffect(() => {
    if (!mainApi) return;
    const onSelect = () => setSelectedIndex(mainApi.selectedScrollSnap());
    const syncPlaying = () => setIsPlaying(!!plugin.isPlaying?.());
    mainApi.on('select', onSelect);
    mainApi.on('autoplay:stop' as never, syncPlaying);
    mainApi.on('autoplay:play' as never, syncPlaying);

    // Initial sync runs in a frame callback rather than synchronously in the effect body.
    const frame = requestAnimationFrame(() => {
      onSelect();
      // Respect reduced-motion: never autoplay.
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        plugin.stop();
        setIsPlaying(false);
      }
    });

    return () => {
      cancelAnimationFrame(frame);
      mainApi.off('select', onSelect);
      mainApi.off('autoplay:stop' as never, syncPlaying);
      mainApi.off('autoplay:play' as never, syncPlaying);
    };
  }, [mainApi, plugin]);

  const toggleAutoplay = () => {
    if (isPlaying) {
      plugin.stop();
      setIsPlaying(false);
    } else {
      plugin.play();
      setIsPlaying(true);
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    const title = event?.title ?? 'Eventora event';
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(t('evd.linkCopied'));
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return;
      toast.error(t('evd.shareFailed'));
    }
  };

  if (isLoading)
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4" role="status">
        <div className="h-12 w-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" aria-hidden="true" />
        <span className="text-xs font-bold tracking-[0.3em] text-slate-500 uppercase">{t('evd.loading')}</span>
      </div>
    );

  if (!event)
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6">
        <div className="text-center space-y-4">
          <h1 className="text-2xl font-black text-slate-900">{t('evd.notFound')}</h1>
          <p className="text-slate-600 font-medium">{t('evd.notFoundText')}</p>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/event">{t('evd.browseAll')}</Link>
          </Button>
        </div>
      </div>
    );

  return (
    <div className="min-h-[100dvh] bg-slate-50 selection:bg-primary/20">
      {/* STICKY SUB-NAV — offset below the fixed site header */}
      <nav aria-label="Event" className="sticky top-16 md:top-[74px] z-30 w-full bg-white/80 backdrop-blur-xl border-b border-slate-100">
        <div className="max-w-7xl mx-auto h-16 px-4 md:px-8 flex justify-between items-center">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="font-bold text-xs uppercase tracking-wider text-slate-600 hover:text-primary gap-2 bg-slate-50/50 rounded-full pr-4"
          >
            <Link href="/event">
              <ChevronLeft size={16} aria-hidden="true" /> {t('evd.back')}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleShare}
            aria-label={t('evd.share')}
            className="h-9 w-9 rounded-full border-slate-200 hover:bg-white hover:shadow-sm"
          >
            <Share2 size={15} aria-hidden="true" />
          </Button>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* LEFT COLUMN */}
          <div className="lg:col-span-8 space-y-12">
            {/* GALLERY */}
            <section aria-roledescription="carousel" aria-label={t('evd.photos', { title: event.title })} className="relative group rounded-panel md:rounded-[2.5rem] overflow-hidden shadow-2xl shadow-slate-200">
              <Carousel setApi={setMainApi} plugins={images.length > 1 ? [plugin] : []} className="w-full">
                <CarouselContent>
                  {images.map((src, index) => (
                    <CarouselItem key={`${src}-${index}`} aria-roledescription="slide" aria-label={`${index + 1} of ${images.length}`}>
                      <div className="relative aspect-[16/9] md:aspect-[21/9] overflow-hidden bg-slate-100">
                        <Image
                          src={src}
                          alt={index === 0 ? event.title : `${event.title} — photo ${index + 1}`}
                          fill
                          sizes="(min-width: 1024px) 66vw, 100vw"
                          className="object-cover"
                          priority={index === 0}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" aria-hidden="true" />
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
              </Carousel>

              {images.length > 1 && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-2 bg-black/30 backdrop-blur-md rounded-full border border-white/20">
                  <button
                    type="button"
                    onClick={toggleAutoplay}
                    aria-label={isPlaying ? t('evd.pause') : t('evd.play')}
                    className="h-6 w-6 flex items-center justify-center rounded-full text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {isPlaying ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
                  </button>
                  {images.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => mainApi?.scrollTo(i)}
                      aria-label={t('evd.showPhoto', { n: i + 1 })}
                      aria-current={selectedIndex === i ? 'true' : undefined}
                      className={cn(
                        'h-2 transition-all duration-300 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
                        selectedIndex === i ? 'w-6 bg-white' : 'w-2 bg-white/50 hover:bg-white/70'
                      )}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* HEADER & QUICK INFO */}
            <section className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-800 rounded-lg border border-amber-100 text-xs font-bold">
                  {rating > 0 ? (
                    <>
                      <Star size={14} className="fill-amber-400 text-amber-400" aria-hidden="true" />
                      <span>
                        <span className="sr-only">{t('ev.rated')} </span>
                        {rating.toFixed(1)}
                      </span>
                      <span className="text-amber-800/70 font-medium ml-1">
                        ({reviews.length} {reviews.length === 1 ? t('evd.review') : t('evd.reviews')})
                      </span>
                    </>
                  ) : (
                    <span>{t('evd.newNoReviews')}</span>
                  )}
                </div>
                {soldOut && <Badge variant="destructive" className="rounded-lg">{t('ev.soldOut')}</Badge>}
                {event.category && (
                  <Link
                    href={`/event?category=${encodeURIComponent(event.category.slug)}`}
                    className="px-3 py-1 rounded-lg bg-primary/10 text-primary text-xs font-black uppercase tracking-wider hover:bg-primary hover:text-white transition-colors"
                  >
                    {event.category.name}
                  </Link>
                )}
                {(event.tags ?? []).map((tag) => (
                  <Link
                    key={tag}
                    href={`/event?tags=${encodeURIComponent(tag)}`}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>

              <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight leading-[1.1]">{event.title}</h1>

              <dl className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {[
                  { icon: MapPin, text: event.location || '—', color: 'bg-sky-50 text-sky-700', label: t('evd.location') },
                  {
                    icon: CalendarDays,
                    text: event.next_slot_at ? formatSlotShort(event.next_slot_at) : t('ev.noUpcoming'),
                    color: 'bg-emerald-50 text-emerald-700',
                    label: t('evd.nextDate'),
                  },
                  {
                    icon: Ticket,
                    text: soldOut ? t('ev.soldOut') : t('evd.seatsDates', { seats: remainingSeats, dates: event.upcoming_slots ?? 0 }),
                    color: soldOut ? 'bg-red-50 text-red-700' : 'bg-rose-50 text-rose-700',
                    label: t('evd.availability'),
                  },
                ].map((pill) => (
                  <div key={pill.label} className="flex flex-col p-4 bg-white rounded-2xl border border-slate-100 shadow-sm">
                    <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center mb-3', pill.color)} aria-hidden="true">
                      <pill.icon size={16} />
                    </div>
                    <dt className="text-xs font-bold text-slate-500 uppercase tracking-widest">{pill.label}</dt>
                    <dd className="text-sm font-bold text-slate-900 truncate">{pill.text}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* DESCRIPTION */}
            {event.description && (
              <section className="bg-white p-8 rounded-panel border border-slate-100 shadow-sm space-y-4" aria-labelledby="about-event-heading">
                <h2 id="about-event-heading" className="text-xs font-bold text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2">
                  <Info size={14} className="text-primary" aria-hidden="true" /> {t('evd.about')}
                </h2>
                <p className="text-base text-slate-700 leading-relaxed font-medium whitespace-pre-line">{event.description}</p>
              </section>
            )}

            {/* C10: MAP */}
            {event.latitude != null && event.longitude != null && (
              <EventLocationMap
                latitude={event.latitude}
                longitude={event.longitude}
                title={event.title}
                location={event.location}
              />
            )}

            {/* OWNER CARD */}
            {event.owner && (
              <section className="overflow-hidden rounded-panel bg-slate-900 shadow-xl" aria-labelledby="organizer-heading">
                <div className="px-8 pt-8">
                  <span className="text-xs font-bold text-primary-light uppercase tracking-[0.3em]">{t('evd.verifiedOrganizer')}</span>
                </div>
                <div className="p-8 flex flex-col md:flex-row gap-8 items-center">
                  <div className="h-24 w-24 rounded-panel relative border-4 border-white/5 overflow-hidden flex-shrink-0 shadow-2xl bg-slate-800">
                    <Image
                      src={event.owner.profile_picture || '/default-avatar.svg'}
                      alt=""
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 space-y-4 text-center md:text-left">
                    <div>
                      <div className="flex items-center justify-center md:justify-start gap-2 mb-1">
                        <h2 id="organizer-heading" className="text-2xl font-bold text-white tracking-tight">
                          {event.owner.business_name || event.owner.name}
                        </h2>
                        <BadgeCheck className="text-primary-light" size={24} aria-label={t('evd.verified')} />
                      </div>
                      {event.owner.description && <p className="text-sm text-slate-300 italic">&ldquo;{event.owner.description}&rdquo;</p>}
                    </div>

                    <div className="flex flex-wrap justify-center md:justify-start gap-6 text-xs text-slate-300 font-bold">
                      {event.owner.email && (
                        <span className="flex items-center gap-2">
                          <Mail size={14} className="text-primary-light" aria-hidden="true" /> {event.owner.email}
                        </span>
                      )}
                      {event.owner.business_address && (
                        <span className="flex items-center gap-2">
                          <Building2 size={14} className="text-primary-light" aria-hidden="true" /> {event.owner.business_address}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* REVIEWS */}
            <section className="space-y-8" aria-labelledby="reviews-heading">
              <div className="flex items-center justify-between px-2">
                <h2 id="reviews-heading" className="text-2xl font-black text-slate-900 tracking-tight">
                  {t('evd.guestReviews')}
                </h2>
                <Badge variant="outline" className="rounded-full px-4">
                  {t('evd.total', { n: reviews.length })}
                </Badge>
              </div>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {reviews.length > 0 ? (
                  reviews.slice(0, 4).map((review) => (
                    <li key={review.id} className="bg-white p-6 rounded-card border border-slate-100 shadow-sm space-y-4 hover:border-primary/20 transition-colors">
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-500 uppercase" aria-hidden="true">
                            {review.customer?.name?.charAt(0) ?? '?'}
                          </div>
                          <div>
                            <p className="font-bold text-sm text-slate-900">{review.customer?.name ?? t('reviews.guest')}</p>
                            <p className="text-xs text-slate-500 font-bold">{t('evd.verifiedGuest')}</p>
                          </div>
                        </div>
                        <div className="flex gap-0.5" role="img" aria-label={t('reviews.rated', { rating: review.rating })}>
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star key={i} size={10} aria-hidden="true" className={cn(i < review.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200')} />
                          ))}
                        </div>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed italic">&ldquo;{review.comment}&rdquo;</p>
                    </li>
                  ))
                ) : (
                  <li className="col-span-full py-10 text-center bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                    <p className="text-sm text-slate-500 font-medium italic">{t('evd.noReviews')}</p>
                  </li>
                )}
              </ul>
              <CreateReview eventId={event.id} title={event.title} />
            </section>
          </div>

          {/* RIGHT COLUMN: STICKY BOOKING CARD */}
          <div className="lg:col-span-4">
            <aside className="lg:sticky lg:top-44 space-y-6" aria-labelledby="reserve-heading">
              <div className="bg-white border-2 border-slate-100 rounded-[2.5rem] p-8 shadow-2xl shadow-slate-200 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16" aria-hidden="true" />

                <div className="relative space-y-8">
                  <div className="space-y-2">
                    <h2 id="reserve-heading" className="text-2xl font-black text-slate-900 tracking-tight">
                      {t('evd.reserve')}
                    </h2>
                    <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">{t('evd.paySecure')}</p>
                  </div>

                  <div className="space-y-6">
                    <div className="flex justify-between items-center">
                      <div className="flex flex-col">
                        <span className="text-4xl font-black text-slate-900 leading-none">৳{formatBDT(event.per_person_price)}</span>
                        <span className="text-xs font-bold text-slate-500 uppercase mt-1">{t('evd.perPerson')}</span>
                      </div>
                      {soldOut ? (
                        <Badge variant="destructive" className="h-fit rounded-lg">{t('ev.soldOut')}</Badge>
                      ) : (
                        <Badge className="h-fit bg-emerald-50 text-emerald-700 border-emerald-100 rounded-lg hover:bg-emerald-50">
                          {selectedSlot ? t('evd.leftOnDate', { n: slotSeats }) : t('ev.seatsOpen', { n: remainingSeats })}
                        </Badge>
                      )}
                    </div>

                    {safety && (safety.worst_level === 'CAUTION' || safety.worst_level === 'UNSAFE') && (() => {
                      const level = safety.worst_level;
                      const style = LEVEL_STYLE[level];
                      const Icon = style.icon;
                      return (
                        <div role="status" className={cn('flex gap-3 rounded-2xl border p-4 text-sm', style.card, style.text)}>
                          <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                          <div>
                            <p className="font-bold">
                              {safety.signal_in_force
                                ? t('evd.signal', { n: safety.signal_level ?? '' })
                                : level === 'UNSAFE'
                                  ? t('evd.roughForecast')
                                  : t('evd.mayBeRough')}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed">
                              {safety.risky_slots === 1 ? t('evd.riskyOne') : t('evd.riskyMany', { n: safety.risky_slots })}
                            </p>
                            <p className="mt-0.5 text-xs" lang="bn">⚠️ এই দিনগুলোতে সমুদ্র উত্তাল থাকতে পারে।</p>
                          </div>
                        </div>
                      );
                    })()}

                    {!soldOut && (
                      <div className="space-y-3">
                        <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">{t('evd.step1')}</p>
                        <SlotPicker
                          eventId={event.id}
                          selectedSlotId={selectedSlot?.id ?? null}
                          onSelect={(slot) => {
                            setSelectedSlot(slot);
                            setGuestCount([1]);
                          }}
                        />
                      </div>
                    )}

                    {!soldOut && selectedSlot && (
                      <div className="space-y-4 bg-slate-50 p-6 rounded-2xl border border-slate-100">
                        <div className="flex justify-between items-center mb-2">
                          <span id="guest-count-label" className="text-xs font-bold text-slate-900 uppercase">
                            {t('evd.step2')}
                          </span>
                          <span className="text-sm font-black text-primary bg-white px-3 py-1 rounded-lg border border-slate-200 shadow-sm" aria-live="polite">
                            {guests} {guests === 1 ? t('evd.guest') : t('evd.guests')}
                          </span>
                        </div>
                        <Slider
                          value={[guests]}
                          max={Math.max(slotSeats, 1)}
                          min={1}
                          step={1}
                          onValueChange={setGuestCount}
                          aria-labelledby="guest-count-label"
                          disabled={slotSeats <= 1}
                          className="py-4"
                        />
                        <div className="flex justify-between text-xs font-bold text-slate-500 uppercase">
                          <span>{t('evd.min1')}</span>
                          <span>{t('evd.max', { n: slotSeats })}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4 pt-4 border-t border-slate-100">
                    {!soldOut && selectedSlot && (
                      <>
                        <div className="flex justify-between items-start gap-3">
                          <span className="text-sm font-bold text-slate-600 uppercase tracking-tight">{t('evd.when')}</span>
                          <span className="text-right text-sm font-bold text-slate-900">
                            {formatSlotDate(selectedSlot.start_at)}
                            <span className="block text-xs font-medium text-slate-500">
                              {formatSlotRange(selectedSlot.start_at, selectedSlot.end_at)}
                            </span>
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm font-bold text-slate-600 uppercase tracking-tight">{t('evd.subtotal')}</span>
                          <span className="text-lg font-bold text-slate-900">৳{formatBDT(totalPrice)}</span>
                        </div>
                      </>
                    )}

                    {soldOut ? (
                      <Button disabled className="w-full h-14 rounded-2xl font-black text-sm uppercase tracking-widest">
                        {t('ev.soldOut')}
                      </Button>
                    ) : selectedSlot ? (
                      <Button
                        asChild
                        className="w-full h-14 rounded-2xl hover:bg-slate-900 font-black text-sm uppercase tracking-widest transition-all group shadow-xl shadow-primary/20"
                      >
                        <Link href={`/booking?slot_id=${selectedSlot.id}&guests=${guests}`}>
                          {t('nav.bookNow')}
                          <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                        </Link>
                      </Button>
                    ) : (
                      <Button disabled className="w-full h-14 rounded-2xl font-black text-sm uppercase tracking-widest">
                        {t('evd.chooseDate')}
                      </Button>
                    )}

                    <p className="text-xs text-center text-slate-500 font-medium">
                      {soldOut
                        ? event.upcoming_slots
                          ? t('evd.allBooked')
                          : t('evd.noneOpen')
                        : t('evd.notCharged')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-emerald-700 shrink-0 shadow-sm" aria-hidden="true">
                  <ShieldCheck size={20} />
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-emerald-900 uppercase tracking-tight">{t('evd.securePayment')}</p>
                  <p className="text-xs text-emerald-800 leading-snug">{t('evd.securePaymentText')}</p>
                </div>
              </div>
            </aside>
          </div>
        </div>

        {/* B1: people who booked this also booked (outside the 12-column grid: full width) */}
        <div className="mt-16">
          <SimilarEvents eventId={event.id} />
        </div>
      </div>
    </div>
  );
}
