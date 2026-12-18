/**
 * Fills the LOCAL database with made-up people so the board and PK pages can be looked at:
 *
 *     npm run seed -w @ai-wrapped/web
 *
 * Refuses to run against a configured database: made-up numbers never go on a real board.
 */
import { derive } from '../../../packages/insights/src/derive.ts';
import type { UsageReport } from '../../../packages/scanner/src/schema.ts';
import { listingOf, metricsOf } from '../lib/board.ts';
import { demoReport } from '../lib/demo.ts';
import { listReport, saveReport } from '../lib/store.ts';

if (process.env.DATABASE_URL) throw new Error('seed-board only writes to the local file database');

const PEOPLE: { name: string; scale: number; plan: number; keep: string[]; parallel: number; lateNights: number }[] = [
  { name: '示例·阿哲', scale: 6.5, plan: 200, keep: ['claude', 'codex'], parallel: 14, lateNights: 61 },
  { name: '示例·Momo', scale: 2.1, plan: 100, keep: ['claude'], parallel: 3, lateNights: 9 },
  { name: '示例·老王', scale: 0.9, plan: 20, keep: ['codex', 'kimi'], parallel: 2, lateNights: 88 },
  { name: '示例·小鹿', scale: 0.25, plan: 20, keep: ['kimi'], parallel: 1, lateNights: 2 },
  { name: '示例·Kai', scale: 3.4, plan: 0, keep: ['claude', 'codex', 'kimi'], parallel: 8, lateNights: 30 },
];

for (const person of PEOPLE) {
  const base = demoReport();
  const rows = base.rows
    .filter((r) => person.keep.includes(r.tool))
    .map((r) => ({
      ...r,
      input: Math.round(r.input * person.scale),
      output: Math.round(r.output * person.scale),
      cacheRead: Math.round(r.cacheRead * person.scale),
      cacheWrite: Math.round(r.cacheWrite * person.scale),
      cost: Math.round(r.cost * person.scale * 100) / 100,
    }));
  const report: UsageReport = {
    ...base,
    rows,
    sessions: base.sessions.filter((s) => person.keep.includes(s.tool)),
    rhythm: base.rhythm && {
      ...base.rhythm,
      peakParallel: { sessions: person.parallel, date: '2026-11-03' },
      lateNights: person.lateNights,
    },
  };
  const { id, key } = await saveReport(report, metricsOf(derive(report)));
  await listReport(id, key, listingOf(report, person.name, person.plan));
  console.log(`${person.name}  /r/${id}`);
}
