import { CITY_GROUND } from '@/lib/city';
import { build } from './build';
import { CardFrame, LABEL_FONT, WINDOW_LIGHT, type CardProps } from './CardFrame';
import { useT } from './I18n';

/** Twelve lots along a road, January on the left. */
const LEFT = 34;
const PITCH = 36;
const HOUSE = 30;
const ROAD = 30;
const FLOOR = CITY_GROUND - ROAD;
/** A house in the quietest month is this tall; the busiest month adds the rest. */
const MIN_HEIGHT = 46;
const EXTRA_HEIGHT = 150;
const ROOF = 15;
/** One month is not a street, and has nothing to change from. */
export const MIN_MONTHS = 2;
/** Models named under the street. */
const MAX_LEGEND = 5;

/** The year as a street of twelve houses, each painted in the model that month lived in. */
export function Street(card: CardProps) {
  const t = useT();
  const { months } = card.view;
  const lived = months.filter((m) => m !== null);
  if (lived.length < MIN_MONTHS) return null;
  // A change is a month whose model differs from the last month that had one.
  const moves = lived.filter((m, i) => i > 0 && m.model !== lived[i - 1]!.model).length;
  const stays = new Map<string, { color: string; months: number }>();
  for (const m of lived) stays.set(m.model, { color: m.color, months: (stays.get(m.model)?.months ?? 0) + 1 });
  const legend = [...stays].sort((a, b) => b[1].months - a[1].months).slice(0, MAX_LEGEND);
  return (
    <CardFrame
      {...card}
      title={moves ? t.card.street.changed(moves) : t.card.street.same}
      sky={
        <>
          <rect x={0} y={FLOOR} width={500} height={ROAD} fill="#0d0e24" />
          {months.map((m, i) => {
            const x = LEFT + i * PITCH;
            const label = (
              <text
                x={x + HOUSE / 2}
                y={CITY_GROUND - 10}
                textAnchor="middle"
                fontFamily={LABEL_FONT}
                fontSize={10}
                fill={m ? '#c9c7d6' : '#4d4c66'}
              >
                {t.month(i + 1)}
              </text>
            );
            if (!m) return <g key={i}>{label}</g>;
            const eaves = FLOOR - MIN_HEIGHT - EXTRA_HEIGHT * m.share;
            const panes = [];
            for (let y = eaves + 8; y < FLOOR - 16; y += 13) {
              panes.push(<rect key={`a${y}`} x={x + 6} y={y} width={6} height={6} fill={WINDOW_LIGHT} opacity={0.85} />);
              panes.push(<rect key={`b${y}`} x={x + 18} y={y} width={6} height={6} fill={WINDOW_LIGHT} opacity={0.85} />);
            }
            return (
              <g key={i}>
                <g {...build('grow', i * 75)}>
                  <path d={`M${x} ${FLOOR}V${eaves}L${x + HOUSE / 2} ${eaves - ROOF}L${x + HOUSE} ${eaves}V${FLOOR}z`} fill={m.color} />
                  {panes}
                  <rect x={x + 11} y={FLOOR - 12} width={8} height={12} fill="#0d0e24" opacity={0.55} />
                </g>
                {label}
              </g>
            );
          })}
        </>
      }
    >
      <ol>
        {legend.map(([model, stay]) => (
          <li key={model}>
            <i style={{ background: stay.color }} />
            <span>{model}</span>
            <b>{t.card.street.stay(stay.months)}</b>
          </li>
        ))}
      </ol>
    </CardFrame>
  );
}
