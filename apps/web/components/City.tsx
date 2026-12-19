import type { Ref } from 'react';
import { zhDate } from '@insights/format';
import type { Persona } from '@insights/persona';
import { CITY_GROUND, CITY_WIDTH, roofHeight, type Building } from '@/lib/city';
import { amount, usd, type ReportView } from '@/lib/view';
import { QrCode, type Qr } from './Stamp';

/** What a year of this size is called. The small ones are named kindly: nobody posts a card that calls their year a village. */
const PLACE = { village: '楼', town: '小镇', city: '城' } as const;
const BEACON = '#ff4a3d';
// Colour and font are attributes, not CSS: the image export drops CSS rules on SVG text.
const LABEL_FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif';
/** The tallest building's label sits on whichever side has room. */
const LABEL_FLIPS_AT = CITY_WIDTH * 0.45;

function shape(b: Building): string {
  const top = CITY_GROUND - b.height;
  if (!b.house) return `M${b.x} ${CITY_GROUND}V${top}h${b.width}V${CITY_GROUND}z`;
  const eaves = top + roofHeight(b.width, b.height);
  return `M${b.x} ${CITY_GROUND}V${eaves}L${b.x + b.width / 2} ${top}L${b.x + b.width} ${eaves}V${CITY_GROUND}z`;
}

/** The one thing people save and post: the year drawn as a skyline. */
export function City({
  view,
  persona,
  qr,
  sample,
  ref,
}: {
  view: ReportView;
  persona: Persona;
  qr: Qr;
  /** Marks made-up numbers as such, on the card itself. */
  sample?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  const { city } = view;
  const peak = city.peak;
  const flip = peak !== null && peak.x > LABEL_FLIPS_AT;
  return (
    <div className="card city" ref={ref}>
      <svg className="sky" viewBox={`0 0 ${CITY_WIDTH} ${CITY_GROUND}`} aria-hidden="true">
        {city.stars.map(([x, y, r, o], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={o} />
        ))}
        {city.buildings.map((b) => (
          <path key={b.x} d={shape(b)} fill={b.color} />
        ))}
        <path d={city.windows} fill="#fff6c9" opacity={0.8} />
        {peak && (
          <>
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
              {zhDate(peak.date)} · 最高的一栋
            </text>
          </>
        )}
      </svg>
      <p className="city-top">
        <span>{view.year} · AI 编程</span>
        {sample && <span>示例</span>}
      </p>
      <h2>这是我今年<br />盖的{PLACE[city.scale]}。</h2>
      <div className="ground">
        <div>
          <ul>
            {city.legend.map((m) => (
              <li key={m.name}>
                <i style={{ background: m.color }} />
                <span>{m.name}</span>
                <b>{amount(m.amount, view.unit)}</b>
              </li>
            ))}
          </ul>
          <p>
            {persona.title} · 活跃 {view.activeDays} 天 ·{' '}
            {view.unit === 'usd' ? `API 折算 ${usd(view.cost)}` : `${view.tokens.value} ${view.tokens.unit} token`}
          </p>
        </div>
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
