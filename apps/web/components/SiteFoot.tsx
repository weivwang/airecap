'use client';

import Link from 'next/link';
import { useT } from './I18n';

/** The line at the foot of every page: whose site this is, and what it does with your data. */
export function SiteFoot({ year }: { year: number }) {
  const t = useT();
  return (
    <footer className="foot">
      <div>
        <span>{t.legal.rights(year)}</span>
        <Link href="/privacy">{t.legal.privacy}</Link>
      </div>
    </footer>
  );
}
