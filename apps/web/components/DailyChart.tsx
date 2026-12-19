'use client';

import { useMemo, useState } from 'react';
import type { ReportView } from '@/lib/view';
import { amount } from '@/lib/view';
import { useT } from './I18n';

const W = 880;
const H = 340;
const LEFT = 80;
const RIGHT = 8;
const TOP = 12;
const BOTTOM = 30;

/** A smooth path through the points that never overshoots them, so a line cannot dip below zero. */
function monotone(pts: [number, number][]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0]![0]},${pts[0]![1]}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1]![0] - pts[i]![0];
    slope[i] = (pts[i + 1]![1] - pts[i]![1]) / dx[i]!;
  }
  const tangent = new Array<number>(n).fill(0);
  tangent[0] = slope[0]!;
  tangent[n - 1] = slope[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    const a = slope[i - 1]!;
    const b = slope[i]!;
    tangent[i] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  }
  let d = `M${pts[0]![0].toFixed(1)},${pts[0]![1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i]! / 3;
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    d += `C${(x0 + h).toFixed(1)},${(y0 + tangent[i]! * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - tangent[i + 1]! * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

/** The next round number at or above v, so the top gridline has a clean label. */
function niceMax(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= v) ?? 10 * p;
}

export function DailyChart({ tools, daily, unit }: Pick<ReportView, 'tools' | 'daily' | 'unit'>) {
  const t = useT();
  const [hover, setHover] = useState<number | null>(null);
  const { dates, series } = daily;
  const n = dates.length;

  const { top, x, y, paths, months } = useMemo(() => {
    const top = niceMax(Math.max(1, ...series.flat()));
    const x = (i: number) => LEFT + (n > 1 ? (i / (n - 1)) * (W - LEFT - RIGHT) : 0);
    const y = (v: number) => TOP + (1 - v / top) * (H - TOP - BOTTOM);
    const paths = series.map((values) => monotone(values.map((v, i) => [x(i), y(v)])));
    const months: { x: number; label: string }[] = [];
    dates.forEach((d, i) => {
      if ((i === 0 || d.endsWith('-01')) && x(i) < W - RIGHT - 24) months.push({ x: x(i), label: t.month(Number(d.slice(5, 7))) });
    });
    return { top, x, y, paths, months };
  }, [dates, series, n, t]);

  if (n === 0) return null;
  const hoverDate = hover === null ? null : dates[hover]!;

  return (
    <>
      <div className="chart">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={unit === 'usd' ? t.report.dailySpend : t.report.dailyTokens}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - box.left) / box.width) * W;
            setHover(Math.max(0, Math.min(n - 1, Math.round(((px - LEFT) / (W - LEFT - RIGHT)) * (n - 1)))));
          }}
          onPointerLeave={() => setHover(null)}
        >
          <g className="grid axis">
            {[0, 1, 2, 3, 4].map((k) => {
              const v = (top * k) / 4;
              return (
                <g key={k}>
                  <line x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} />
                  <text x={LEFT - 10} y={y(v) + 4} textAnchor="end">{amount(v, unit, t)}</text>
                </g>
              );
            })}
            {months.map((m) => (
              <text key={m.label} x={m.x} y={H - 8}>{m.label}</text>
            ))}
          </g>
          {/* Smallest tool first so the biggest line is drawn on top. */}
          {tools.map((_, s) => tools.length - 1 - s).map((s) => (
            <g key={tools[s]!.name}>
              <path d={`${paths[s]}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={tools[s]!.color} opacity={0.1} />
              <path d={paths[s]} fill="none" stroke={tools[s]!.color} strokeWidth={2} strokeLinejoin="round" />
            </g>
          ))}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={TOP} y2={H - BOTTOM} stroke="#55555c" strokeWidth={1} />}
        </svg>
        {hover !== null && hoverDate && (
          <div
            className="tip on"
            style={
              x(hover) / W > 0.6
                ? { right: `${100 - (x(hover) / W) * 100}%`, marginRight: 14, top: 8 }
                : { left: `${(x(hover) / W) * 100}%`, marginLeft: 14, top: 8 }
            }
          >
            <h4>{t.date(hoverDate)}</h4>
            {tools.map((tool, s) => (
              <div key={tool.name}>
                <span><i style={{ background: tool.color }} />{tool.name}</span>
                <span>{amount(series[s]![hover] ?? 0, unit, t)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="legend">
        {tools.flatMap((tool) =>
          (tool.members ?? [{ name: tool.name, amount: amount(tool.amount, unit, t) }]).map((entry) => (
            <span key={entry.name}><i style={{ background: tool.color }} />{entry.name}<b>{entry.amount}</b></span>
          )),
        )}
      </div>
    </>
  );
}
