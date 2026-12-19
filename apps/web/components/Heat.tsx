'use client';

import { useState } from 'react';
import { useT } from './I18n';

const CELL_W = 31;
const CELL_H = 26;
const GAP = 4;
const LEFT = 30;
const TOP = 4;
const W = LEFT + 24 * (CELL_W + GAP);
const H = TOP + 7 * (CELL_H + GAP) + 22;

/** Responses per weekday and hour; `heat[weekday][hour]`, weekday 0 = Monday. */
export function Heat({ heat }: { heat: number[][] }) {
  const t = useT();
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const max = Math.max(1, ...heat.flat());

  return (
    <div className="chart heat" onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.report.heatLabel}>
        {heat.map((row, d) => (
          <g key={d}>
            <text className="heat-label" x={0} y={TOP + d * (CELL_H + GAP) + CELL_H / 2 + 4}>{t.weekdayInitials[d]}</text>
            {row.map((v, h) => (
              <rect
                key={h}
                x={LEFT + h * (CELL_W + GAP)}
                y={TOP + d * (CELL_H + GAP)}
                width={CELL_W}
                height={CELL_H}
                rx={4}
                fill={v ? '#ffd382' : '#1c2039'}
                // Square root so a quiet hour is still told apart from an empty one.
                fillOpacity={v ? 0.12 + 0.88 * Math.sqrt(v / max) : 1}
                onPointerEnter={() => setHover({ d, h })}
              />
            ))}
          </g>
        ))}
        {[0, 6, 12, 18, 23].map((h) => (
          <text key={h} className="heat-label" x={LEFT + h * (CELL_W + GAP) + CELL_W / 2} y={H - 4} textAnchor="middle">{h}</text>
        ))}
      </svg>
      {hover && (
        <div
          className="tip on"
          style={{
            top: `${((TOP + hover.d * (CELL_H + GAP) + CELL_H + 6) / H) * 100}%`,
            ...(hover.h > 14
              ? { right: `${100 - ((LEFT + hover.h * (CELL_W + GAP)) / W) * 100}%` }
              : { left: `${((LEFT + hover.h * (CELL_W + GAP)) / W) * 100}%` }),
          }}
        >
          <h4>{t.report.heatAt(t.weekdays[hover.d] ?? '', hover.h)}</h4>
          <div><span>{t.report.replies}</span><span>{t.report.times((heat[hover.d]?.[hover.h] ?? 0).toLocaleString('en-US'))}</span></div>
        </div>
      )}
    </div>
  );
}
