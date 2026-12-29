import Image from 'next/image';
import { BadgeCheck, CreditCard, MapPin } from 'lucide-react';
import type { DictKey } from '@/i18n';
import { getDictionary } from '@/i18n/server';
import { cn } from '@/lib/utils';
import WaveDivider from '@/components/Common/WaveDivider';
import type { ICategory } from '@/types/discovery.types';
import HeroSearch from './HeroSearch';

const highlights: { icon: typeof BadgeCheck; title: DictKey }[] = [
  { icon: BadgeCheck, title: 'hero.verifiedTitle' },
  { icon: CreditCard, title: 'hero.paymentTitle' },
  { icon: MapPin, title: 'hero.localTitle' },
];

export default async function Hero({ categories }: { categories: ICategory[] }) {
  const { t, locale } = await getDictionary();
  return (
    <section className="relative isolate overflow-hidden bg-slate-900">
      <Image src="/images/places/hero.webp" alt={t('hero.imageAlt')} fill priority sizes="100vw" className="-z-10 object-cover object-[70%_70%]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-900/85 via-slate-900/50 to-slate-900/5" aria-hidden="true" />

      <div className="container-max px-6 flex flex-col justify-center gap-7 pb-24 pt-12 md:min-h-[640px] md:gap-9 md:pb-36 md:pt-16">
        <div className="max-w-3xl space-y-5">
          <h1 className={cn(
              'text-balance text-4xl font-black text-white sm:text-5xl',
              // Bangla has marks above and below the line, so it needs more room
              locale === 'bn' ? 'leading-[1.35] sm:leading-[1.35] lg:text-6xl lg:leading-[1.35]' : 'leading-[1.08] tracking-tight sm:leading-[1.08] lg:text-7xl lg:leading-[1.08]',
            )}>
            {t('hero.title1')} <span className="italic text-primary-light">{t('hero.titleAccent')}</span> {t('hero.title2')}
          </h1>
          <p className="max-w-xl text-base font-medium leading-relaxed text-slate-100 md:text-lg">{t('hero.lead')}</p>
        </div>

        <div className="max-w-4xl">
          <HeroSearch categories={categories.map((c) => ({ slug: c.slug, label: (locale === 'bn' && c.name_bn) || c.name }))} />
        </div>

        <ul className="flex flex-wrap gap-x-7 gap-y-2">
          {highlights.map(({ icon: Icon, title }) => (
            <li key={title} className="flex items-center gap-2 text-sm font-bold text-white">
              <Icon className="h-5 w-5 text-primary-light" aria-hidden="true" /> {t(title)}
            </li>
          ))}
        </ul>
      </div>
      <WaveDivider />
    </section>
  );
}
