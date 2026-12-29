import en from './en';
import bn from './bn';

export type Locale = 'en' | 'bn';
export type Dict = typeof en;
export type DictKey = keyof Dict;
export type TFunction = (key: DictKey, vars?: Record<string, string | number>) => string;

export const LOCALES: Locale[] = ['en', 'bn'];
export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE = 'lang';

const dictionaries: Record<Locale, Record<DictKey, string>> = { en, bn };

export const isLocale = (value: unknown): value is Locale => value === 'en' || value === 'bn';

export const toLocale = (value: unknown): Locale => (isLocale(value) ? value : DEFAULT_LOCALE);

/** Build a `t(key, vars)` function. `{name}` placeholders are replaced from `vars`. */
export function createT(locale: Locale): TFunction {
  const dict = dictionaries[locale] ?? dictionaries.en;
  return (key, vars) => {
    let text: string = dict[key] ?? dictionaries.en[key] ?? String(key);
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.split(`{${name}}`).join(String(value));
      }
    }
    return text;
  };
}

/** Look up a key that is only known at runtime (e.g. built from a URL); falls back to `fallback`. */
export function lookup(locale: Locale, key: string, fallback: string): string {
  const dict = dictionaries[locale] as Record<string, string>;
  return dict[key] ?? fallback;
}
