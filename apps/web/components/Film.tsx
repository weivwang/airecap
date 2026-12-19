'use client';

import Link from 'next/link';
import { Children, useEffect, useState, type CSSProperties, type ReactNode } from 'react';

/** How long a frame stays in the gate, and how long the film takes to pull the next one in. */
const HOLD_MS = 2600;
const PULL_MS = 1100;

/**
 * The sample cards as a strip of film running across the page: one frame in the gate, lit, the
 * next pulled in every few seconds. The strip is laid out three times over so that it never runs
 * out on either side; when the middle copy has gone through, the count snaps back unseen.
 */
export function Film({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  const frames = Children.toArray(children);
  const n = frames.length;
  /** The frame in the gate, counted along the tripled strip: n..2n-1 is the middle copy. */
  const [at, setAt] = useState(n);
  const [gliding, setGliding] = useState(true);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (held || n < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) setAt((i) => i + 1);
    }, HOLD_MS);
    return () => clearInterval(timer);
  }, [held, n]);
  // Past the middle copy: once the pull is over, step back one whole copy without a glide.
  useEffect(() => {
    if (at < 2 * n) return;
    const timer = setTimeout(() => {
      setGliding(false);
      setAt((i) => i - n);
    }, PULL_MS + 50);
    return () => clearTimeout(timer);
  }, [at, n]);
  useEffect(() => {
    if (gliding) return;
    // Two frames, so the browser paints the snapped position before glides come back.
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setGliding(true)));
    return () => cancelAnimationFrame(frame);
  }, [gliding]);

  return (
    <Link
      className="film"
      href={href}
      aria-label={label}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
    >
      <div
        className="reel"
        aria-hidden="true"
        style={{ '--gate': at, transitionDuration: gliding ? `${PULL_MS}ms` : '0ms' } as CSSProperties}
      >
        {[0, 1, 2].flatMap((copy) =>
          frames.map((frame, i) => (
            <div key={`${copy}-${i}`} className={copy * n + i === at ? 'frame lit' : 'frame'}>{frame}</div>
          )),
        )}
      </div>
    </Link>
  );
}
