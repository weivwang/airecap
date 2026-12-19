'use client';

import { CITY_GROUND, roofHeight, type Building } from '@/lib/city';
import { ems } from '@/lib/typeset';
import { build, Count } from './build';
import { CardFrame, LABEL_FONT, Stats, WINDOW_LIGHT, type CardProps } from './CardFrame';
import { useT } from './I18n';

/** The two numbers under the headline: where each starts, how big it may be and the room it has. */
const COLUMNS = [34, 272];
const NUMBER = { size: 84, room: 206, base: 296 };
/** Digits in the bold face run wider than the estimate, which is tuned for the headline. */
const BOLD = 1.22;
const LAMP = '#ffd97a';
/** The unit after a number, as a share of the number's size. */
const UNIT = 0.4;
/** The year's skyline, pressed down to a backdrop behind the numbers. */
const BACKDROP = 0.62;

function shape(b: Building): string {
  const top = CITY_GROUND - b.height;
  if (!b.house) return `M${b.x} ${CITY_GROUND}V${top}h${b.width}V${CITY_GROUND}z`;
  const eaves = top + roofHeight(b.width, b.height);
  return `M${b.x} ${CITY_GROUND}V${eaves}L${b.x + b.width / 2} ${top}L${b.x + b.width} ${eaves}V${CITY_GROUND}z`;
}

/** The year's tokens in the headline, and lit up under it what that many tokens come to: a length of type, and electricity. */
export function Totals(card: CardProps) {
  const t = useT();
  const { view } = card;
  const numbers: { about?: string; n: string; unit: string; label: string }[] = [t.card.totals.line(view.lineKm), t.card.totals.power(view.power.kwh, view.power.evKm)];
  // A dollar amount carries its own sign; a bare token count needs the word.
  const inUnit = (amount: string) => (view.unit === 'usd' ? amount : `${amount} ${t.tokenWord}`);
  // Both in one size, the largest the longer one fits in.
  const size = Math.min(NUMBER.size, ...numbers.map(({ about = '', n, unit }) => Math.floor(NUMBER.room / ((ems(n) + ems(about + unit) * UNIT + (about ? 0.34 : 0.12)) * BOLD))));
  return (
    <CardFrame
      {...card}
      title={t.card.totals.title(view.tokensText)}
      sky={
        <>
          <g {...build('fade')}>
          <g transform={`translate(0 ${CITY_GROUND}) scale(1 ${BACKDROP}) translate(0 ${-CITY_GROUND})`}>
            {view.city.buildings.map((b) => (
              <path key={b.x} d={shape(b)} fill="#272b66" />
            ))}
            <path d={view.city.windows} fill={WINDOW_LIGHT} opacity={0.5} />
          </g>
          </g>
          {numbers.map(({ about, n, unit, label }, i) => (
            <g key={label} {...build('rise', 150 + i * 180)}>
              <text
                x={COLUMNS[i]}
                y={NUMBER.base}
                fontFamily={LABEL_FONT}
                fontSize={size}
                fontWeight={800}
                fill={LAMP}
              >
                {about && <tspan fontSize={size * UNIT} fontWeight={700}>{about}</tspan>}
                <tspan dx={about ? size * 0.08 : 0}><Count value={n} /></tspan>
                <tspan fontSize={size * UNIT} fontWeight={700} dx={size * 0.1}>{unit}</tspan>
              </text>
              <text x={COLUMNS[i]! + 3} y={NUMBER.base + 28} fontFamily={LABEL_FONT} fontSize={15} fontWeight={600} fill="#c9c7d6">
                {label}
              </text>
            </g>
          ))}
        </>
      }
    >
      <Stats
        items={[
          [view.sessions, t.card.totals.sessions],
          t.card.signs.active(view.activeDays),
          view.busiestDay && [inUnit(view.busiestDay.amount), t.report.busiestDay],
        ]}
      />
    </CardFrame>
  );
}
