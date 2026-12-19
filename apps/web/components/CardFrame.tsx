import type { ReactNode, Ref } from 'react';
import { CITY_GROUND, CITY_WIDTH } from '@/lib/city';
import type { ReportView } from '@/lib/view';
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

/**
 * The frame every share card sits in: a night sky to draw on, the headline, and the ground
 * with the QR code. `sky` is SVG in a CITY_WIDTH × CITY_GROUND box; `children` fill the ground.
 */
export function CardFrame({
  view,
  qr,
  sample,
  ref,
  title,
  sky,
  children,
}: CardProps & { title: ReactNode; sky: ReactNode; children: ReactNode }) {
  return (
    <div className="card city" ref={ref}>
      <svg className="sky" viewBox={`0 0 ${CITY_WIDTH} ${CITY_GROUND}`} aria-hidden="true">
        {view.city.stars.map(([x, y, r, o], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={o} />
        ))}
        {sky}
      </svg>
      <p className="city-top">
        <span>{view.year} · AI 使用年度总结</span>
        {sample && <span>示例</span>}
      </p>
      <h2>{title}</h2>
      <div className="ground">
        <div>{children}</div>
        <div className="city-qr">
          <div>
            <QrCode qr={qr} />
          </div>
          也来盖一座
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
