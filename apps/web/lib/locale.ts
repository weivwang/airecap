import { cookies, headers } from 'next/headers';
import { LOCALE_COOKIE, messages, pickLocale, type Locale, type Messages } from './messages';

/** The language of the request being served. */
export async function requestLocale(): Promise<Locale> {
  const [jar, head] = await Promise.all([cookies(), headers()]);
  return pickLocale(jar.get(LOCALE_COOKIE)?.value, head.get('accept-language'));
}

export async function requestMessages(): Promise<Messages> {
  return messages(await requestLocale());
}
