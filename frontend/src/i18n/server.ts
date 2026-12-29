import 'server-only';
import { cookies } from 'next/headers';
import { createT, LOCALE_COOKIE, toLocale, type Locale, type TFunction } from './index';

/** Current locale from the `lang` cookie (server components only). */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  return toLocale(store.get(LOCALE_COOKIE)?.value);
}

/** Server-side dictionary: `const { t } = await getDictionary();` */
export async function getDictionary(locale?: Locale): Promise<{ locale: Locale; t: TFunction }> {
  const current = locale ?? (await getLocale());
  return { locale: current, t: createT(current) };
}
