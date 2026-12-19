import { CITY_GROUND, seeded } from '@/lib/city';
import { build } from './build';
import { CardFrame, LABEL_FONT, WINDOW_LIGHT, type CardProps } from './CardFrame';
import { useT } from './I18n';

const TOWER = 62;
const GAP = 14;
const CENTRE = 250;
/** The tower of a model hardly used is this tall; the favourite adds the rest. */
const MIN_HEIGHT = 56;
const EXTRA_HEIGHT = 214;
/** With one model there is nothing to rank. */
export const MIN_RANKED = 2;

/** The models of the year on a winners' podium: the favourite in the middle, the rest stepping down either side. */
export function Rank(card: CardProps) {
  const t = useT();
  const { ranking } = card.view;
  if (ranking.length < MIN_RANKED) return null;
  const first = ranking[0]!;
  // Second place stands left of the winner, third right, and so on outwards.
  const podium: number[] = [];
  ranking.forEach((_, i) => (i % 2 ? podium.unshift(i) : podium.push(i)));
  const left = CENTRE - (podium.length * TOWER + (podium.length - 1) * GAP) / 2;
  const random = seeded(ranking.length * 53 + card.view.activeDays);
  return (
    <CardFrame
      {...card}
      title={t.card.rank.title(first.model)}
      sky={podium.map((rank, slot) => {
        const m = ranking[rank]!;
        const x = left + slot * (TOWER + GAP);
        const top = CITY_GROUND - MIN_HEIGHT - EXTRA_HEIGHT * Math.sqrt(m.ratio);
        // The winner goes up last.
        const at = (ranking.length - 1 - rank) * 150;
        const panes = [];
        for (let y = top + 10; y < CITY_GROUND - 10; y += 13) {
          for (let col = 0; col < 4; col++) {
            if (random() < 0.62) panes.push(<rect key={`${y}-${col}`} x={x + 10 + col * 12} y={y} width={6} height={6} fill={WINDOW_LIGHT} opacity={0.85} />);
          }
        }
        return (
          <g key={m.model}>
            <rect x={x} y={top} width={TOWER} height={CITY_GROUND - top} fill={m.color} {...build('grow', at)} />
            <g {...build('fade', at + 450)}>{panes}</g>
            <text
              {...build('pop', at + 550)}
              x={x + TOWER / 2}
              y={top - 10}
              textAnchor="middle"
              fontFamily={LABEL_FONT}
              fontSize={rank ? 15 : 22}
              fontWeight={700}
              fill={rank ? '#c9c7d6' : '#fff'}
            >
              {rank + 1}
            </text>
          </g>
        );
      })}
    >
      <ol>
        {ranking.map((m, i) => (
          <li key={m.model}>
            <em>{i + 1}</em>
            <i style={{ background: m.color }} />
            <span>{m.model}</span>
            <b>{m.tokens} {t.tokenWord}</b>
          </li>
        ))}
      </ol>
    </CardFrame>
  );
}
