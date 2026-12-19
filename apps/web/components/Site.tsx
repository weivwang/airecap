import { CITY_GROUND, seeded } from '@/lib/city';
import { build } from './build';
import { CardFrame, Stats, WINDOW_LIGHT, type CardProps } from './CardFrame';
import { useT } from './I18n';

/** Cranes drawn; a bigger crew still gets its real number in the headline. */
const MAX_CRANES = 8;
/** Fewer agents at once than this is ordinary work, not a building site. */
export const MIN_CREW = 2;
const STEEL = '#f2c14e';
const LEFT = 52;
const RIGHT = 448;

/** The busiest moment as a building site: one tower crane per agent working at once. */
export function Site(card: CardProps) {
  const t = useT();
  const r = card.view.rhythm;
  if (!r || r.parallel < MIN_CREW) return null;
  const count = Math.min(r.parallel, MAX_CRANES);
  const random = seeded(r.parallel * 131 + card.view.activeDays);
  const pitch = (RIGHT - LEFT) / count;
  const cranes = Array.from({ length: count }, (_, i) => {
    const x = LEFT + pitch * (i + 0.5);
    // Neighbours stand a storey or more apart, so one jib passes over the next instead of lying on it.
    const height = (i % 2 ? 150 : 212) + random() * 42;
    const reach = Math.min(96, pitch * 1.2 + random() * 10, RIGHT + 28 - x);
    return { x, top: CITY_GROUND - height, reach, tail: -Math.min(24, pitch * 0.4), drop: 26 + random() * 46, at: 0.5 + random() * 0.4 };
  });
  return (
    <CardFrame
      {...card}
      title={t.card.site.title(r.parallel)}
      sky={
        <>
          {cranes.map((c, i) => {
            const height = 46 + ((i * 37) % 60);
            const x = c.x - 31;
            const panes = [];
            for (let y = CITY_GROUND - height + 9; y < CITY_GROUND - 8; y += 12) {
              for (let col = 0; col < 4; col++) {
                if (random() < 0.4) panes.push(<rect key={`${y}-${col}`} x={x + 6 + col * 10} y={y} width={5} height={5} fill={WINDOW_LIGHT} opacity={0.7} />);
              }
            }
            return (
              <g key={`b${i}`} {...build('grow', i * 70)}>
                <rect x={x} y={CITY_GROUND - height} width={46} height={height} fill="#14163a" />
                {/* Bare columns: the top floor is not built yet. */}
                {[4, 17, 30, 42].map((dx) => (
                  <rect key={dx} x={x + dx - 1} y={CITY_GROUND - height - 9} width={2} height={9} fill="#3a3e78" />
                ))}
                {panes}
              </g>
            );
          })}
          {cranes.map((c, i) => {
            const hook = c.x + c.reach * c.at;
            return (
              <g key={`c${i}`} stroke={STEEL} strokeLinecap="round" fill="none" {...build('grow', 350 + i * 130)}>
                <line x1={c.x} y1={CITY_GROUND} x2={c.x} y2={c.top - 16} strokeWidth={3} />
                <line x1={c.x + c.tail} y1={c.top} x2={c.x + c.reach} y2={c.top} strokeWidth={2.4} />
                <line x1={c.x} y1={c.top - 16} x2={c.x + c.reach * 0.8} y2={c.top} strokeWidth={1} />
                <line x1={c.x} y1={c.top - 16} x2={c.x + c.tail} y2={c.top} strokeWidth={1} />
                <rect x={c.x + c.tail - 5} y={c.top} width={10} height={8} fill={STEEL} stroke="none" />
                <rect x={c.x - 4} y={c.top + 2} width={8} height={8} fill="#0d0e24" strokeWidth={1.4} />
                <line x1={hook} y1={c.top} x2={hook} y2={c.top + c.drop} strokeWidth={1} />
                <path d={`M${hook - 3} ${c.top + c.drop}h6v4h-6z`} fill={STEEL} stroke="none" />
                <circle cx={c.x} cy={c.top - 18} r={2.6} fill="#ff4a3d" stroke="none" />
              </g>
            );
          })}
        </>
      }
    >
      <Stats
        items={[
          [t.items(card.view.agents), t.card.site.agents],
          r.subagents && [t.items(r.subagents), t.card.site.subagents],
          r.longest && [t.hours(r.longest), t.card.site.longest],
        ]}
      />
    </CardFrame>
  );
}
