'use client';

import { Languages } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLocale, useT } from '@/i18n/I18nProvider';

/** Bangla / English switch. Stores the choice in the `lang` cookie. */
export default function LanguageToggle({ className }: { className?: string }) {
  const { locale, setLocale } = useLocale();
  const t = useT();
  const next = locale === 'en' ? 'bn' : 'en';

  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      aria-label={t('lang.switch')}
      title={t('lang.switch')}
      lang={next}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        className
      )}
    >
      {/* Narrow phones have room for the icon or the text, not both */}
      <Languages className="h-4 w-4 min-[350px]:max-[399px]:hidden" aria-hidden="true" />
      <span className="max-[349px]:sr-only">{next === 'bn' ? 'বাংলা' : 'English'}</span>
    </button>
  );
}
