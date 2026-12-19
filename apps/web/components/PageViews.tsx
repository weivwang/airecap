'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import type { Event } from '@/lib/event-names';
import { holdsKey } from '@/lib/mine';
import { track } from '@/lib/track';

/** The date this browser was last counted as a visitor, so a day counts it once. Never sent. */
const SEEN = 'xiaopiao:seen';

function page(path: string): string {
  if (path === '/') return 'home';
  const [, first, id] = path.split('/');
  if (first === 'r' && id) return holdsKey(id) ? 'report_owner' : 'report_visitor';
  return first === 'demo' || first === 'board' || first === 'pk' || first === 'privacy' ? first : 'other';
}

/** Where today's first page was reached from: a card's QR code, another site's host, or neither. */
function source(): string {
  if (new URLSearchParams(window.location.search).get('s') === 'qr') return 'qr';
  try {
    const host = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, '');
    if (host && host !== window.location.hostname.replace(/^www\./, '')) return host;
  } catch {
    // No referrer.
  }
  return 'direct';
}

function firstToday(): boolean {
  const now = new Date();
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  try {
    if (window.localStorage.getItem(SEEN) === today) return false;
    window.localStorage.setItem(SEEN, today);
  } catch {
    // A private window that refuses storage is counted on each page.
  }
  return true;
}

/** Counts each page opened, and once a day the visitor and where they came from. Draws nothing. */
export function PageViews() {
  const path = usePathname();
  useEffect(() => {
    // Whoever runs the site looking at its counts is not a visitor.
    if (path.startsWith('/stats')) return;
    const events: Event[] = [['view', page(path)]];
    if (firstToday()) {
      const lang = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en';
      const device = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent) ? 'phone' : 'desktop';
      events.push(['visitor', `${lang}-${device}`], ['source', source()]);
    }
    track(...events);
  }, [path]);
  return null;
}
