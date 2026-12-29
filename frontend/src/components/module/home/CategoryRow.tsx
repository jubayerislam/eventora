import Link from 'next/link';
import { Compass, Landmark, Leaf, Mountain, Sailboat, Sparkles, Users, UtensilsCrossed, Waves, type LucideIcon } from 'lucide-react';
import type { ICategory } from '@/types/discovery.types';
import { getDictionary } from '@/i18n/server';

/** By slug: the icon names stored by admins are free text. */
const ICONS: Record<string, LucideIcon> = {
  'water-sports': Waves,
  'island-tour': Sailboat,
  adventure: Mountain,
  cultural: Landmark,
  family: Users,
  'food-nightlife': UtensilsCrossed,
  'nature-wildlife': Leaf,
  wellness: Sparkles,
};

export default async function CategoryRow({ categories }: { categories: ICategory[] }) {
  const visible = categories.filter((c) => c.event_count > 0);
  if (visible.length < 2) return null;
  const { t, locale } = await getDictionary();
  return (
    <section aria-labelledby="categories-heading" className="bg-white pb-6 pt-8">
      <div className="container-max px-6">
        <h2 id="categories-heading" className="mb-5 text-2xl font-black tracking-tight text-slate-900 md:text-3xl">{t('cat.title')}</h2>
        <ul className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide md:grid md:auto-cols-fr md:grid-flow-col md:gap-4">
          {visible.map((c) => {
            const Icon = ICONS[c.slug] ?? Compass;
            return (
              <li key={c.id} className="shrink-0">
                <Link
                  href={`/event?category=${encodeURIComponent(c.slug)}`}
                  className="group flex h-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 pr-6 transition-colors hover:border-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block whitespace-nowrap text-sm font-black text-slate-900">{(locale === 'bn' && c.name_bn) || c.name}</span>
                    <span className="block whitespace-nowrap text-xs font-medium text-slate-500">
                      {t(c.event_count === 1 ? 'cat.one' : 'cat.many', { n: c.event_count.toLocaleString(locale === 'bn' ? 'bn-BD' : 'en-US') })}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
