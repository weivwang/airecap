'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, type ReactNode } from 'react';
import { DEFAULT_LOCALE, LOCALE_COOKIE, messages, type Locale, type Messages } from '@/lib/messages';

const Current = createContext<Messages>(messages(DEFAULT_LOCALE));

/** Hands the page's language to every client component under it. */
export function I18n({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <Current value={messages(locale)}>{children}</Current>;
}

/** The words of the page's language. */
export function useT(): Messages {
  return useContext(Current);
}

/** A year: long enough that the choice is not asked again. */
const KEEP_SECONDS = 365 * 24 * 60 * 60;

/** The one link that changes language, named in the language it leads to. */
export function LanguageLink() {
  const t = useT();
  const router = useRouter();
  return (
    <button
      type="button"
      className="quiet language"
      lang={t.otherLanguage.locale === 'zh' ? 'zh-CN' : 'en'}
      onClick={() => {
        document.cookie = `${LOCALE_COOKIE}=${t.otherLanguage.locale}; path=/; max-age=${KEEP_SECONDS}; samesite=lax`;
        router.refresh();
      }}
    >
      {t.otherLanguage.label}
    </button>
  );
}
