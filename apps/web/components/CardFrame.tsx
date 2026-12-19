'use client';

import type { ReactNode, Ref } from 'react';
import { CITY_GROUND, CITY_WIDTH } from '@/lib/city';
import type { ReportView } from '@/lib/view';
import { useT } from './I18n';
import { QrCode, type Qr } from './Stamp';

/** What every share card is given. */
export interface CardProps {
  view: ReportView;
  qr: Qr;
  /** Marks made-up numbers as such, on the card itself. */
  sample?: boolean;
  ref?: Ref<HTMLDivElement>;
}

// Colour and font are attributes, not CSS: the image export drops CSS rules on SVG text.
export const LABEL_FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif';
export const WINDOW_LIGHT = '#fff6c9';

/** The headline's size and the width it has, in card units. */
const HEADLINE = 46;
const ROOM = 430;
/** Roughly how wide `line` sets in the headline face, in ems: a Chinese character is a square, Latin is about half. */
const ems = (line: string) =>
  [...line].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e7f ? 1.02 : c === ' ' ? 0.27 : /[A-Z]/.test(c) ? 0.68 : /[.,:;·'×-]/.test(c) ? 0.32 : 0.5), 0);

/**
 * The frame every share card sits in: a night sky to draw on, the headline, and the ground
 * with the QR code. `title` is the headline line by line; a line too long for the card is set
 * smaller. `sky` is SVG in a CITY_WIDTH × CITY_GROUND box; `children` fill the ground.
 */
export function CardFrame({
  view,
  qr,
  sample,
  ref,
  title,
  sky,
  children,
}: CardProps & { title: string[]; sky: ReactNode; children: ReactNode }) {
  const t = useT();
  return (
    <div className="card city" ref={ref}>
      <svg className="sky" viewBox={`0 0 ${CITY_WIDTH} ${CITY_GROUND}`} aria-hidden="true">
        {view.city.stars.map(([x, y, r, o], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={o} />
        ))}
        {sky}
      </svg>
      <p className="city-top">
        <span>{view.year} · {t.card.head}</span>
        {sample && <span>{t.card.sample}</span>}
      </p>
      <h2>
        {title.map((line, i) => (
          <span
            key={i}
            // A book title opens with 《, whose left half is blank: it hangs into the margin.
            className={line.startsWith('《') ? 'hang' : undefined}
            style={ems(line) * HEADLINE > ROOM ? { fontSize: `calc(var(--u) * ${(ROOM / ems(line)).toFixed(1)})` } : undefined}
          >
            {line}
          </span>
        ))}
      </h2>
      <div className="ground">
        <div>{children}</div>
        <div className="city-qr">
          <div>
            <QrCode qr={qr} />
          </div>
          {t.card.qr}
        </div>
      </div>
    </div>
  );
}

/** Three numbers at most, each over what it counts. */
export function Stats({ items }: { items: ([string, string] | false | '' | null | undefined)[] }) {
  return (
    <dl className="stats">
      {items.map(
        (item) =>
          item && (
            <div key={item[1]}>
              <dt>{item[0]}</dt>
              <dd>{item[1]}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
