import { DESTINATIONS } from '@/config/destinations';
import DestinationCard from '@/components/module/destination/DestinationCard';
import { getDictionary } from '@/i18n/server';
import { cn } from '@/lib/utils';

/** Five cards: two wide on the first row, three on the second. */
export default async function Locations() {
  const { t, locale } = await getDictionary();
  return (
    <section className="bg-white py-14" aria-labelledby="locations-heading">
      <div className="container-max px-6">
        <div className="mb-8 flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <h2 id="locations-heading" className="text-3xl font-black tracking-tight text-slate-900 md:text-5xl">
            {t('loc.title1')} <span className="italic text-primary">{t('loc.titleAccent')}</span>
          </h2>
          <p className="text-sm font-medium text-slate-600 md:max-w-xs md:text-base">{t('loc.lead')}</p>
        </div>
        <ul className="grid gap-4 md:grid-cols-6">
          {DESTINATIONS.map((d, i) => (
            <li key={d.slug} className={cn(i < 2 ? 'md:col-span-3' : 'md:col-span-2')}>
              <DestinationCard destination={d} locale={locale} className={i < 2 ? 'md:min-h-[340px]' : 'md:min-h-[280px]'} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
