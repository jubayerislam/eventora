'use client';

/** Home hero search: place + day + activity → the filters of /event. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, Compass, MapPin, Search } from 'lucide-react';
import { DESTINATIONS } from '@/config/destinations';
import { useLocale, useT } from '@/i18n/I18nProvider';
import { todayDhakaKey } from '@/lib/slotTime';

export interface HeroCategory {
  slug: string;
  label: string;
}

const field =
  'flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-2.5 transition-colors hover:bg-slate-50 focus-within:bg-slate-50 focus-within:ring-2 focus-within:ring-primary';
const label = 'block text-[11px] font-black uppercase tracking-widest text-slate-500';
const control = 'w-full min-w-0 cursor-pointer bg-transparent text-sm font-bold text-slate-900 outline-none';

export default function HeroSearch({ categories }: { categories: HeroCategory[] }) {
  const router = useRouter();
  const t = useT();
  const { locale } = useLocale();
  const [location, setLocation] = useState('');
  const [date, setDate] = useState('');
  const [category, setCategory] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (location) params.set('location', location);
    if (category) params.set('category', category);
    if (date) {
      params.set('dateFrom', date);
      params.set('dateTo', date);
    }
    const query = params.toString();
    router.push(query ? `/event?${query}` : '/event');
  };

  return (
    <form
      role="search"
      aria-label={t('hs.label')}
      onSubmit={submit}
      className="flex w-full flex-col gap-1 rounded-3xl bg-white p-2 text-left shadow-2xl shadow-slate-900/30 md:flex-row md:items-center"
    >
      <div className={field}>
        <MapPin className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <label htmlFor="hero-place" className={label}>{t('hs.where')}</label>
          <select id="hero-place" value={location} onChange={(e) => setLocation(e.target.value)} className={control}>
            <option value="">{t('hs.anywhere')}</option>
            {DESTINATIONS.map((d) => (
              <option key={d.slug} value={d.eventLocation}>{d.name[locale]}</option>
            ))}
          </select>
        </div>
      </div>
      <div className={field}>
        <CalendarDays className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <label htmlFor="hero-date" className={label}>{t('hs.when')}</label>
          <input
            id="hero-date"
            type="date"
            min={todayDhakaKey()}
            suppressHydrationWarning
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={control}
          />
        </div>
      </div>
      <div className={field}>
        <Compass className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <label htmlFor="hero-activity" className={label}>{t('hs.what')}</label>
          <select id="hero-activity" value={category} onChange={(e) => setCategory(e.target.value)} className={control}>
            <option value="">{t('hs.anything')}</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>{c.label}</option>
            ))}
          </select>
        </div>
      </div>
      <button
        type="submit"
        className="inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-2xl bg-secondary px-7 text-sm font-black text-white transition-colors hover:bg-secondary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <Search className="h-5 w-5" aria-hidden="true" /> {t('common.search')}
      </button>
    </form>
  );
}
