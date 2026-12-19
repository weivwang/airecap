'use client';

import Link from 'next/link';
import { SOURCE_URL } from '@/lib/site';
import { useT } from './I18n';

/** The line at the foot of every page: whose site this is, its code, and what it does with your data. */
export function SiteFoot({ year }: { year: number }) {
  const t = useT();
  return (
    <footer className="foot">
      <div>
        <span>{t.legal.rights(year)}</span>
        <nav>
          <a href={SOURCE_URL} target="_blank" rel="noreferrer">{t.legal.source}</a>
          <Link href="/privacy">{t.legal.privacy}</Link>
        </nav>
      </div>
    </footer>
  );
}
