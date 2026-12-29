'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createT, LOCALE_COOKIE, type DictKey, type Locale, type TFunction } from './index';

type I18nContextValue = {
  locale: Locale;
  t: TFunction;
  setLocale: (locale: Locale) => void;
};

const I18nContext = createContext<I18nContextValue>({
  locale: 'en',
  t: createT('en'),
  setLocale: () => {},
});

export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: React.ReactNode }) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback(
    (next: Locale) => {
      document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = next;
      setLocaleState(next);
      // Re-render server components with the new cookie.
      router.refresh();
    },
    [router]
  );

  const value = useMemo(() => ({ locale, t: createT(locale), setLocale }), [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Client-side translations: `const t = useT();` */
export function useT(): TFunction {
  return useContext(I18nContext).t;
}

export function useLocale() {
  const { locale, setLocale } = useContext(I18nContext);
  return { locale, setLocale };
}

/** Inline translation for JSX text where a hook call is awkward: `<T k="common.tryAgain" />`. */
export function T({ k, vars }: { k: DictKey; vars?: Record<string, string | number> }) {
  return <>{useT()(k, vars)}</>;
}
