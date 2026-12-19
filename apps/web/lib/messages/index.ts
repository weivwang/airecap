import { DEFAULT_LOCALE, LOCALES, type Locale } from '@insights/locale';
import { en } from './en';
import { zh, type Messages } from './zh';

export type { Messages };
export { DEFAULT_LOCALE, LOCALES, type Locale };

const ALL: Record<Locale, Messages> = { zh, en };

export function messages(locale: Locale = DEFAULT_LOCALE): Messages {
  return ALL[locale];
}

/** The cookie a reader's own choice of language is kept in. */
export const LOCALE_COOKIE = 'lang';

/**
 * The language for a request: the reader's own choice if they made one, else what their browser
 * asks for. Chinese when the browser lists it anywhere or says nothing at all (link-preview
 * crawlers say nothing, and most of them are Chinese chat apps); English otherwise.
 */
export function pickLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (LOCALES.includes(cookie as Locale)) return cookie as Locale;
  if (!acceptLanguage?.trim()) return DEFAULT_LOCALE;
  return /(^|,)\s*zh\b/i.test(acceptLanguage) ? 'zh' : 'en';
}
