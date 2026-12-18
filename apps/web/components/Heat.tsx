'use client';

import { useState } from 'react';

const CELL_W = 31;
const CELL_H = 26;
const GAP = 4;
const LEFT = 30;
const TOP = 4;
const DAYS = ['一', '二', '三', '四', '五', '六', '日'];
const W = LEFT + 24 * (CELL_W + GAP);
const H = TOP + 7 * (CELL_H + GAP) + 22;

/** Responses per weekday and hour; `heat[weekday][hour]`, weekday 0 = Monday. */
export function Heat({ heat }: { heat: number[][] }) {
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const max = Math.max(1, ...heat.flat());

  return (
    <div className="chart heat" onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="一周里每个小时的用量">
        {heat.map((row, d) => (
          <g key={d}>
            <text className="heat-label" x={0} y={TOP + d * (CELL_H + GAP) + CELL_H / 2 + 4}>{DAYS[d]}</text>
            {row.map((v, h) => (
              <rect
                key={h}
                x={LEFT + h * (CELL_W + GAP)}
                y={TOP + d * (CELL_H + GAP)}
                width={CELL_W}
                height={CELL_H}
                rx={4}
                fill={v ? '#338ced' : '#17171a'}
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
          <h4>周{DAYS[hover.d]} {hover.h} 点</h4>
          <div><span>回复</span><span>{(heat[hover.d]?.[hover.h] ?? 0).toLocaleString('en-US')} 次</span></div>
        </div>
      )}
    </div>
  );
}
