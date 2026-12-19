'use client';

import type { Persona } from '@insights/persona';
import { CITY_GROUND, CITY_WIDTH, roofHeight, type Building } from '@/lib/city';
import { amount, usd } from '@/lib/view';
import { build } from './build';
import { CardFrame, LABEL_FONT, WINDOW_LIGHT, type CardProps } from './CardFrame';
import { useT } from './I18n';

const BEACON = '#ff4a3d';
/** The skyline goes up from left to right over this long, in ms. */
const SWEEP = 800;
/** The tallest building's label sits on whichever side has room. */
const LABEL_FLIPS_AT = CITY_WIDTH * 0.45;

function shape(b: Building): string {
  const top = CITY_GROUND - b.height;
  if (!b.house) return `M${b.x} ${CITY_GROUND}V${top}h${b.width}V${CITY_GROUND}z`;
  const eaves = top + roofHeight(b.width, b.height);
  return `M${b.x} ${CITY_GROUND}V${eaves}L${b.x + b.width / 2} ${top}L${b.x + b.width} ${eaves}V${CITY_GROUND}z`;
}

/** The whole year as a skyline: the card people post first. */
export function City({ persona, ...card }: CardProps & { persona: Persona }) {
  const t = useT();
  const { view } = card;
  const { city } = view;
  const peak = city.peak;
  const flip = peak !== null && peak.x > LABEL_FLIPS_AT;
  return (
    <CardFrame
      {...card}
      title={t.card.city.title(city.scale)}
      sky={
        <>
          {city.buildings.map((b) => (
            <path key={b.x} d={shape(b)} fill={b.color} {...build('grow', (b.x / CITY_WIDTH) * SWEEP)} />
          ))}
          <path d={city.windows} fill={WINDOW_LIGHT} opacity={0.8} {...build('fade', SWEEP + 300)} />
          {peak && (
            <g {...build('fade', SWEEP + 700)}>
              <line x1={peak.x} x2={peak.x} y1={peak.y - 15} y2={peak.y} stroke={BEACON} strokeWidth={1.4} />
              <circle cx={peak.x} cy={peak.y - 17} r={8} fill={BEACON} opacity={0.25} />
              <circle cx={peak.x} cy={peak.y - 17} r={3.6} fill={BEACON} />
              <text
                x={peak.x + (flip ? -13 : 13)}
                y={peak.y - 13}
                textAnchor={flip ? 'end' : 'start'}
                fontFamily={LABEL_FONT}
                fontSize={12}
                fontWeight={600}
                fill="#f4f1ea"
              >
                {t.card.city.tallest(t.date(peak.date))}
              </text>
            </g>
          )}
        </>
      }
    >
      <ul>
        {city.legend.map((m) => (
          <li key={m.name}>
            <i style={{ background: m.color }} />
            <span>{m.name}</span>
            <b>{amount(m.amount, view.unit, t)}</b>
          </li>
        ))}
      </ul>
      <p>
        {t.card.city.line(persona.title, view.activeDays, view.unit === 'usd' ? t.card.city.worth(usd(view.cost)) : view.tokensText)}
      </p>
    </CardFrame>
  );
}
