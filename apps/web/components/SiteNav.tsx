'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LanguageLink, useT } from './I18n';

/** The bar across the top of every page: the site's name, and the three places a visitor can go from anywhere. */
export function SiteNav() {
  const t = useT();
  const path = usePathname();
  const at = (href: string) => (path === href ? 'page' : undefined);
  return (
    <header className="nav">
      <div>
        <Link className="brand" href="/" aria-current={at('/')}>{t.site}</Link>
        <nav>
          <Link href="/demo" aria-current={at('/demo')}>{t.home.sampleNav}</Link>
          <Link href="/board" aria-current={at('/board')}>{t.home.board}</Link>
          <LanguageLink />
        </nav>
      </div>
    </header>
  );
}
