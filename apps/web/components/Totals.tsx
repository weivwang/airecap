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
/** The year's skyline, pressed down to a backdrop behind the numbers. */
const BACKDROP = 0.62;

function shape(b: Building): string {
  const top = CITY_GROUND - b.height;
  if (!b.house) return `M${b.x} ${CITY_GROUND}V${top}h${b.width}V${CITY_GROUND}z`;
  const eaves = top + roofHeight(b.width, b.height);
  return `M${b.x} ${CITY_GROUND}V${eaves}L${b.x + b.width / 2} ${top}L${b.x + b.width} ${eaves}V${CITY_GROUND}z`;
}

/** The year in three numbers: tokens in the headline, conversations and active days lit up under it. */
export function Totals(card: CardProps) {
  const t = useT();
  const { view } = card;
  const numbers: [string, string][] = [
    [view.sessions, t.report.sessions],
    [String(view.activeDays), t.report.activeDays],
  ];
  // A dollar amount carries its own sign; a bare token count needs the word.
  const inUnit = (amount: string) => (view.unit === 'usd' ? amount : `${amount} ${t.tokenWord}`);
  // Both in one size, the largest the longer one fits in.
  const size = Math.min(NUMBER.size, ...numbers.map(([value]) => Math.floor(NUMBER.room / (ems(value) * BOLD))));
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
          {numbers.map(([value, label], i) => (
            <g key={label} {...build('rise', 150 + i * 180)}>
              <text
                x={COLUMNS[i]}
                y={NUMBER.base}
                fontFamily={LABEL_FONT}
                fontSize={size}
                fontWeight={800}
                fill={LAMP}
              >
                <Count value={value} />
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
          view.perSession && [inUnit(view.perSession), t.report.perSession],
          view.streak > 0 && [t.days(view.streak), t.report.streak],
          view.busiestDay && [inUnit(view.busiestDay.amount), t.report.busiestDay],
        ]}
      />
    </CardFrame>
  );
}
