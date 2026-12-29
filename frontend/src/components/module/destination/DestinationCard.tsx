import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { IDestination } from '@/config/destinations';
import type { Locale } from '@/i18n';
import { cn } from '@/lib/utils';

export default function DestinationCard({ destination, locale, className }: { destination: IDestination; locale: Locale; className?: string }) {
  return (
    <Link
      href={`/destinations/${destination.slug}`}
      className={cn(
        'group relative isolate flex h-full min-h-[240px] items-end overflow-hidden rounded-3xl bg-slate-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/60',
        className,
      )}
    >
      <Image
        src={destination.images[0]}
        alt=""
        fill
        sizes="(min-width: 768px) 50vw, 100vw"
        className="-z-10 object-cover transition-transform duration-700 group-hover:scale-105"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-slate-900/85 via-slate-900/20 to-transparent" aria-hidden="true" />
      <div className="flex w-full items-end justify-between gap-4 p-5 md:p-6">
        <div>
          <h3 className="text-xl font-black leading-tight text-white md:text-2xl">{destination.name[locale]}</h3>
          <p className="mt-1 text-sm font-medium text-slate-100">{destination.tagline[locale]}</p>
        </div>
        <span
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/20 text-white backdrop-blur-sm transition-colors group-hover:bg-secondary"
        >
          <ArrowRight className="h-5 w-5" />
        </span>
      </div>
    </Link>
  );
}
