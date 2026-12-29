import type { Metadata } from 'next';
import { DESTINATIONS } from '@/config/destinations';
import DestinationCard from '@/components/module/destination/DestinationCard';
import { getDictionary } from '@/i18n/server';

export const metadata: Metadata = {
  title: 'Destinations',
  description: "Guides to Cox's Bazar Beach, Inani, Himchari, Marine Drive and St. Martin's Island, with live sea conditions and bookable experiences.",
  alternates: { canonical: '/destinations' },
};

export default async function DestinationsPage() {
  const { t, locale } = await getDictionary();
  return (
    <div className="container-max px-6 py-12 md:py-16">
      <h1 className="text-4xl font-black tracking-tight text-slate-900 md:text-6xl">{t('dest.title')}</h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 md:text-lg">{t('dest.lead')}</p>
      <ul className="mt-10 grid gap-5 md:grid-cols-2">
        {DESTINATIONS.map((d, i) => (
          <li key={d.slug} className={i === 0 ? 'md:col-span-2' : undefined}>
            <DestinationCard destination={d} locale={locale} className={i === 0 ? 'min-h-[300px] md:min-h-[420px]' : 'min-h-[300px]'} />
          </li>
        ))}
      </ul>
    </div>
  );
}
