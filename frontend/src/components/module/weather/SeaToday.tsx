'use client';

/** Live sea conditions (same rules and port signal as the B2 safety agent). Hidden when no data is available. */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSun, Sun, Sunset, Thermometer, Waves, Wind, type LucideIcon } from 'lucide-react';
import { getSeaToday } from '@/components/services/weather.service';
import type { DictKey } from '@/i18n';
import { useLocale, useT } from '@/i18n/I18nProvider';
import type { SafetyLevel } from '@/types/weather.types';
import { cn } from '@/lib/utils';

const PLACES: { key: string; label: DictKey }[] = [
  { key: 'coxs-bazar', label: 'nav.coxsBazar' },
  { key: 'inani', label: 'loc.inani' },
  { key: 'himchari', label: 'loc.himchari' },
  { key: 'st-martin', label: 'loc.saintMartin' },
];

const LEVEL: Record<SafetyLevel, { label: DictKey; className: string }> = {
  SAFE: { label: 'sea.safe', className: 'bg-emerald-300 text-emerald-950' },
  CAUTION: { label: 'sea.caution', className: 'bg-amber-300 text-amber-950' },
  UNSAFE: { label: 'sea.unsafe', className: 'bg-red-600 text-white' },
};

/** WMO weather codes → icon + text */
const sky = (code: number | null): { icon: LucideIcon; label: DictKey } | null => {
  if (code === null) return null;
  if (code === 0) return { icon: Sun, label: 'sea.clear' };
  if (code <= 2) return { icon: CloudSun, label: 'sea.partly' };
  if (code === 3) return { icon: Cloud, label: 'sea.cloudy' };
  if (code <= 48) return { icon: CloudFog, label: 'sea.fog' };
  if (code >= 95) return { icon: CloudLightning, label: 'sea.thunder' };
  return { icon: CloudRain, label: 'sea.rain' };
};

/** `place` fixes the location (destination pages); without it visitors can switch between places. */
export default function SeaToday({ place }: { place?: string }) {
  const t = useT();
  const { locale } = useLocale();
  const [picked, setPicked] = useState(PLACES[0].key);
  const key = place ?? picked;
  const { data, isLoading, isError } = useQuery({
    queryKey: ['weather', 'today', key],
    queryFn: () => getSeaToday(key),
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });
  const sea = data?.data;

  // With a place switcher the card stays, so another place can still be chosen
  if (isError && place) return null;

  const intl = locale === 'bn' ? 'bn-BD' : 'en-US';
  const num = (value: number, digits = 0) => value.toLocaleString(intl, { maximumFractionDigits: digits });
  const time = (value: string) => new Date(value).toLocaleTimeString(intl, { timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit' });
  const now = sea ? sky(sea.weather_code) : null;
  const level = sea?.level ? LEVEL[sea.level] : null;

  const stats: { icon: LucideIcon; label: string; value: string }[] = sea
    ? [
        { icon: now?.icon ?? Thermometer, label: now ? t(now.label) : t('sea.temp'), value: sea.temp_c === null ? '–' : `${num(sea.temp_c)}°C` },
        { icon: Waves, label: t('sea.waves'), value: sea.wave_m === null ? '–' : `${num(sea.wave_m, 1)} ${t('sea.m')}` },
        { icon: Wind, label: t('sea.wind'), value: sea.wind_kmh === null ? '–' : `${num(sea.wind_kmh)} ${t('sea.kmh')}` },
        { icon: Sunset, label: t('sea.sunset'), value: sea.sunset ? time(sea.sunset) : '–' },
      ]
    : [];

  return (
    <section aria-labelledby="sea-today-heading" className="overflow-hidden rounded-3xl bg-gradient-to-br from-primary-dark to-slate-900 p-6 text-white md:p-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="sea-today-heading" className="text-2xl font-black tracking-tight md:text-3xl">{t('sea.title')}</h2>
          {level && <span className={cn('rounded-full px-3 py-1 text-xs font-black', level.className)}>{t(level.label)}</span>}
        </div>
        {!place && (
          <div role="group" aria-label={t('sea.choose')} className="-mx-1 flex gap-1 overflow-x-auto p-1 scrollbar-hide">
            {PLACES.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={key === p.key}
                onClick={() => setPicked(p.key)}
                className={cn(
                  'shrink-0 rounded-full px-4 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
                  key === p.key ? 'bg-white text-slate-900' : 'text-white hover:bg-white/15',
                )}
              >
                {t(p.label)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div aria-live="polite" className="mt-6">
        {isLoading ? (
          <div className="h-36 animate-pulse rounded-2xl bg-white/10 md:h-24" role="status" aria-label={t('sea.loading')} />
        ) : !sea ? (
          <p className="flex h-36 items-center text-slate-200 md:h-24">{t('sea.unavailable')}</p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-5 md:grid-cols-4">
              {stats.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-center gap-3">
                  <Icon className="h-8 w-8 shrink-0 text-primary-light" aria-hidden="true" />
                  <div className="flex flex-col-reverse">
                    <dt className="text-sm text-slate-200">{label}</dt>
                    <dd className="text-xl font-black tabular-nums md:text-2xl">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-sm text-slate-200">
              {(sea.level === 'CAUTION' || sea.level === 'UNSAFE') && (
                <span className="font-bold text-white">{(locale === 'bn' ? sea.reasons_bn : sea.reasons)[0]}. </span>
              )}
              {t('sea.source', { time: time(sea.updated_at) })}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
