import { CITY_GROUND } from '@/lib/city';
import { build } from './build';
import { CardFrame, LABEL_FONT, Stats, type CardProps } from './CardFrame';
import { useT } from './I18n';

/** The block of flats: one floor per weekday, one window per hour. */
const LEFT = 34;
const WIDTH = 432;
const FLOOR = 30;
const TOP = CITY_GROUND - 7 * FLOOR - 34;
/** Where the first window starts, after the weekday names. */
const FIRST = LEFT + 30;
const PITCH = (WIDTH - 30 - 8) / 24;
const PANE = { width: PITCH - 5, height: 19 };
const LAMP = '#ffd97a';
const DARK = '#262a5a';
/** Above 1 dims everything but the busiest hours, so the pattern reads at a glance. */
const CONTRAST = 0.6;
/** Nights worked before the card is about the nights. */
const NIGHT_OWL = 10;
const TICKS = [0, 6, 12, 18, 23];

/** The week as one building: a window is lit as brightly as that hour was busy. */
export function Lights(card: CardProps) {
  const t = useT();
  const r = card.view.rhythm;
  if (!r) return null;
  const max = Math.max(1, ...r.heat.flat());
  const hour = t.hour(r.peakHour);
  const nightOwl = r.lateNights >= NIGHT_OWL;
  return (
    <CardFrame
      {...card}
      title={nightOwl ? t.card.lights.nights(r.lateNights) : t.card.lights.brightest(hour)}
      sky={
        <>
          {nightOwl && (
            <>
              <mask id="crescent">
                <rect x={370} y={80} width={90} height={90} fill="#fff" />
                <circle cx={424} cy={112} r={24} fill="#000" />
              </mask>
              <circle cx={412} cy={122} r={27} fill="#f4e9c1" mask="url(#crescent)" {...build('fade')} />
            </>
          )}
          <rect x={LEFT} y={TOP} width={WIDTH} height={CITY_GROUND - TOP} fill="#14163a" />
          <rect x={LEFT} y={TOP} width={WIDTH} height={3} fill="#3a3e78" />
          <rect x={LEFT + 60} y={TOP - 26} width={2} height={26} fill="#3a3e78" />
          <circle cx={LEFT + 61} cy={TOP - 28} r={2.6} fill="#ff4a3d" />
          {r.heat.map((row, d) => (
            <g key={d}>
              <text x={LEFT + 11} y={TOP + 14 + d * FLOOR + 14} fontFamily={LABEL_FONT} fontSize={11} fill="#8f8da6">
                {t.weekdayInitials[d]}
              </text>
              {row.map((v, h) => (
                <g key={h}>
                  <rect x={FIRST + h * PITCH} y={TOP + 14 + d * FLOOR} width={PANE.width} height={PANE.height} rx={1.5} fill={DARK} />
                  {v > 0 && (
                    <rect
                      x={FIRST + h * PITCH}
                      y={TOP + 14 + d * FLOOR}
                      width={PANE.width}
                      height={PANE.height}
                      rx={1.5}
                      fill={LAMP}
                      {...build('fade', 150 + h * 38 + d * 24)}
                      opacity={Math.round((0.08 + 0.92 * (v / max) ** CONTRAST) * 100) / 100}
                    />
                  )}
                </g>
              ))}
            </g>
          ))}
          {TICKS.map((h) => (
            <text
              key={h}
              x={FIRST + h * PITCH + PANE.width / 2}
              y={CITY_GROUND - 7}
              textAnchor="middle"
              fontFamily={LABEL_FONT}
              fontSize={9.5}
              fill="#8f8da6"
            >
              {t.tick(h)}
            </text>
          ))}
        </>
      }
    >
      <Stats
        items={[
          [hour, t.card.lights.peakHour],
          r.peakWeekday && [r.peakWeekday, t.card.lights.busiestDay],
          [t.hours(r.activeHours), t.card.lights.total],
        ]}
      />
    </CardFrame>
  );
}
