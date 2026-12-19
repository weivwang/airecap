'use client';

import { createContext, useContext, useLayoutEffect, useState, type CSSProperties } from 'react';

/**
 * How a part of a card arrives when its slide comes up: lit, raised from the ground, lifted
 * into place, dropped, popped, or flickered on like a neon tube.
 */
type Kind = 'fade' | 'grow' | 'rise' | 'drop' | 'pop' | 'neon';

/**
 * Marks an element as part of its card's build. `at` is when it starts, in ms after the
 * illustration begins. The marks do nothing at rest: only a slide that is playing animates,
 * so a saved image is always the finished card.
 */
export function build(kind: Kind, at = 0): { className: string; style: CSSProperties } {
  return { className: `in ${kind}`, style: { '--d': `${Math.round(at)}ms` } as CSSProperties };
}

/** The run a card is playing: a new number each time its slide comes up, 0 while it rests. */
export const Play = createContext(0);

/** How long a number takes to count up, and how long after the slide comes up it starts. */
const COUNT_MS = 1100;
const COUNT_AFTER_MS = 700;

/** A whole number that counts up from zero while its slide plays. Anything else is shown as is. */
export function Count({ value }: { value: string }) {
  const run = useContext(Play);
  const target = /^\d[\d,]*$/.test(value) ? Number(value.replaceAll(',', '')) : null;
  const [shown, setShown] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!run || target === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setShown(0);
    let frame = 0;
    const from = performance.now() + COUNT_AFTER_MS;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - from) / COUNT_MS));
      // Fast at first, settling on the last digits.
      setShown(Math.round(target * (1 - (1 - p) ** 4)));
      if (p < 1) frame = requestAnimationFrame(tick);
      else setShown(null);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setShown(null);
    };
  }, [run, target]);
  if (shown === null || target === null) return value;
  return value.includes(',') ? shown.toLocaleString('en-US') : String(shown);
}
