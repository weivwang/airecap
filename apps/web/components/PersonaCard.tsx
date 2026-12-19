import type { Persona } from '@insights/persona';
import { CITY_GROUND } from '@/lib/city';
import { PERSONA_LINE, twoLines } from '@/lib/typeset';
import { build } from './build';
import { CardFrame, LABEL_FONT, type CardProps } from './CardFrame';
import { skyline } from './Skyline';
import { useT } from './I18n';

/** The building: one floor per axis, ten windows a floor. */
const LEFT = 40;
const WIDTH = 420;
const TOP = 322;
const FLOOR = 50;
const PANES = 10;
const PANE = { width: 17, height: 24, gap: 6 };
const FIRST = 250 - (PANES * PANE.width + (PANES - 1) * PANE.gap) / 2;
/** The rooftop sign: the centre of the first letter and the step to the next. */
const SIGN = { size: 78, step: 74, base: TOP - 22 };
const LAMP = '#ffd97a';
const DARK = '#262a5a';
const DIM = '#a5a4c2';


/**
 * The year as a type: the four-letter code as a rooftop sign, and under it one floor per axis
 * whose windows are lit from the side the year leans to, further the more it leans.
 */
export function PersonaCard({ persona, ...card }: CardProps & { persona: Persona }) {
  const t = useT();
  return (
    <CardFrame
      {...card}
      title={t.card.persona.title(persona.title)}
      sky={
        <>
          <g transform="translate(0 365) scale(1 1.7)">{skyline()}</g>
          <path d="M62 322v-49m-8 13h16m-16 8h16" stroke="#68669c" strokeWidth={3} />
          <circle cx={62} cy={272} r={9} fill="#ff7258" opacity=".16" />
          <circle cx={62} cy={272} r={3} fill="#ff7258" />
          <path d="M100 302H400M100 317H400M110 302l35 15 35-15 35 15 35-15 35 15 35-15 35 15 35-15" stroke="#585584" strokeWidth={2} fill="none" />
          {[...persona.code].map((letter, i) => {
            const x = 250 + (i - (persona.code.length - 1) / 2) * SIGN.step;
            const text = { x, y: SIGN.base, textAnchor: 'middle' as const, fontFamily: LABEL_FONT, fontSize: SIGN.size, fontWeight: 800 };
            return (
              <g key={i} {...build('neon', i * 230)}>
                {/* A wide faint outline stands in for the glow: the image export has no blur. */}
                <text {...text} fill="none" stroke={LAMP} strokeWidth={22} strokeLinejoin="round" opacity={0.05}>{letter}</text>
                <text {...text} fill="none" stroke={LAMP} strokeWidth={9} strokeLinejoin="round" opacity={0.1}>{letter}</text>
                <text {...text} fill={LAMP}>{letter}</text>
              </g>
            );
          })}
          <rect x={LEFT + 70} y={SIGN.base + 6} width={2} height={TOP - SIGN.base - 6} fill="#3a3e78" />
          <rect x={LEFT + WIDTH - 72} y={SIGN.base + 6} width={2} height={TOP - SIGN.base - 6} fill="#3a3e78" />
          <rect x={LEFT} y={TOP} width={WIDTH} height={CITY_GROUND - TOP} fill="#14163a" />
          <rect x={LEFT} y={TOP} width={WIDTH} height={3} fill="#3a3e78" />
          {persona.axes.map((axis, floor) => {
            const y = TOP + 20 + floor * FLOOR;
            // Half the windows is a coin toss; all ten is as far as it goes.
            const lit = Math.round(axis.lean * PANES);
            const label = (side: 0 | 1) => {
              const { letter, name } = axis.poles[side];
              const won = axis.won === side;
              // A name that already opens with its letter (Night) does not need it spelled out again.
              const spelled = name.startsWith(letter) ? [] : [<tspan key="l" fontWeight={800} fill={won ? LAMP : DIM}>{letter}</tspan>];
              return (
                <text
                  x={side ? LEFT + WIDTH - 16 : LEFT + 16}
                  y={y + 17}
                  textAnchor={side ? 'end' : 'start'}
                  fontFamily={LABEL_FONT}
                  fontSize={14}
                  fontWeight={won ? 700 : 500}
                  fill={won ? '#fff' : DIM}
                >
                  {side ? [name, ' ', ...spelled] : [...spelled, ' ', name]}
                </text>
              );
            };
            return (
              <g key={floor}>
                <path d={`M40 ${y - 8}H460`} stroke="#33355b" strokeWidth={2} />
                {label(0)}
                {Array.from({ length: PANES }, (_, i) => {
                  const pane = { x: FIRST + i * (PANE.width + PANE.gap), y, width: PANE.width, height: PANE.height, rx: 1.5 };
                  // Lights come on from the winning side, one pane after the other.
                  const order = axis.won ? PANES - 1 - i : i;
                  return (
                    <g key={i}>
                      <rect {...pane} fill={DARK} />
                      {order < lit && <rect {...pane} fill={LAMP} {...build('fade', 1000 + floor * 170 + order * 45)} />}
                    </g>
                  );
                })}
                <path d={`M${FIRST} ${y + 8}h224`} stroke="#14163a" opacity=".55" strokeWidth={2} />
                {label(1)}
              </g>
            );
          })}
        </>
      }
    >
      <p className="verdict">
        {twoLines(persona.line, PERSONA_LINE.size, PERSONA_LINE.room).map((part) => (
          <span key={part}>{part}</span>
        ))}
      </p>
      <p>{t.card.persona.nemesis(persona.nemesis.code, persona.nemesis.title)}</p>
    </CardFrame>
  );
}
