import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rhythm, UsageReport, UsageRow } from '../../scanner/src/schema.ts';
import { derive } from '../src/derive.ts';
import { zhBig } from '../src/format.ts';
import { persona } from '../src/persona.ts';

const row = (date: string, tool: string, cost: number, over: Partial<UsageRow> = {}): UsageRow => ({
  date,
  tool,
  model: 'm',
  input: 10,
  output: 10,
  cacheRead: 80,
  cacheWrite: 0,
  cost,
  ...over,
});

function report(rows: UsageRow[], rhythm: Rhythm | null = null): UsageReport {
  return {
    schema: 1,
    generatedAt: '2026-12-18T00:00:00Z',
    timezone: 'Asia/Shanghai',
    range: { from: '2026-01-01', to: '2026-12-18' },
    rows,
    sessions: [{ tool: 'codex', sessions: 3 }],
    unpricedModels: [],
    rhythm,
    skipped: 0,
  };
}

const quiet = (over: Partial<Rhythm> = {}): Rhythm => ({
  heat: Array.from({ length: 7 }, () => new Array<number>(24).fill(0)),
  activeMinutes: 60,
  longestSession: null,
  peakParallel: { sessions: 1, date: '2026-03-01' },
  subagentRuns: 0,
  lateNights: 0,
  ...over,
});

test('derive: shares by cost, gaps filled, longest streak, busiest day', () => {
  const insights = derive(
    report([
      row('2026-03-01', 'codex', 6),
      row('2026-03-02', 'claude', 3),
      row('2026-03-03', 'codex', 1),
      // 03-04 has no usage: it breaks the streak but still gets a zero point on the curve.
      row('2026-03-05', 'claude', 30),
    ]),
  );
  assert.deepEqual(
    insights.tools.map((t) => [t.tool, t.cost]),
    [['claude', 33], ['codex', 7]],
  );
  assert.equal(insights.tools[0]?.share, 33 / 40);
  assert.equal(insights.tools[1]?.sessions, 3);
  assert.equal(insights.daily.length, 5);
  assert.deepEqual(insights.daily[3], { date: '2026-03-04', total: 0, byTool: [0, 0] });
  assert.deepEqual(insights.streak, { days: 3, from: '2026-03-01', to: '2026-03-03' });
  assert.deepEqual(insights.busiestDay, { date: '2026-03-05', cost: 30 });
  assert.equal(insights.activeDays, 4);
  assert.equal(insights.activeMonths, 1);
  assert.equal(insights.cacheReadShare, 0.8);
  assert.equal(insights.rhythm, null);
});

test('derive: unpriced usage is shared out by tokens', () => {
  const insights = derive(report([row('2026-03-01', 'kimi', 0), row('2026-03-01', 'zcode', 0, { input: 310 })]));
  assert.deepEqual(insights.tools.map((t) => [t.tool, t.share]), [['zcode', 0.8], ['kimi', 0.2]]);
});

test('derive: rhythm adds peak hour, night share and weekend share', () => {
  const rhythm = quiet();
  rhythm.heat[0]![15] = 6; // Monday 15:00
  rhythm.heat[5]![3] = 2; // Saturday 03:00
  const r = derive(report([row('2026-03-01', 'codex', 1)], rhythm)).rhythm;
  assert.equal(r?.peakHour, 15);
  assert.equal(r?.nightShare, 0.25);
  assert.equal(r?.weekendShare, 0.25);
});

test('persona: the strongest fit wins and what was paid can change it', () => {
  const oneTool = derive(report([row('2026-03-01', 'claude', 1000)], quiet()));
  assert.equal(persona(oneTool, null).title, '纯爱战士');
  // 1000x back outranks loyalty, and the line quotes both sums.
  const cheap = persona(oneTool, 1);
  assert.equal(cheap.title, '羊毛战神');
  assert.match(cheap.line, /\$1\.00.*\$1,000/);
  assert.deepEqual(cheap.alsoFits, ['纯爱战士']);

  const crew = derive(
    report([row('2026-03-01', 'claude', 60), row('2026-03-01', 'codex', 40)], quiet({ peakParallel: { sessions: 9, date: '2026-03-01' } })),
  );
  assert.equal(persona(crew, null).title, '甩手掌柜');
});

test('persona: when nothing stands out, the fallback goes by how much was used', () => {
  const light = derive(report([row('2026-03-01', 'claude', 90), row('2026-03-01', 'codex', 10)]));
  assert.equal(persona(light, null).id, 'handmade');

  // The same shape of year at three hundred million tokens is not someone who codes by hand.
  const heavy = derive(
    report([
      { ...row('2026-03-01', 'claude', 90), cacheRead: 2.7e8 },
      { ...row('2026-03-01', 'codex', 10), cacheRead: 3e7 },
    ]),
  );
  const steady = persona(heavy, null);
  assert.equal(steady.id, 'steady');
  assert.match(steady.line, /1 天烧掉 3 亿 token/);
});

test('zhBig: Chinese magnitudes', () => {
  assert.deepEqual(zhBig(113_650_000_000), { value: '1,137', unit: '亿' });
  assert.deepEqual(zhBig(3_200_000_000_000), { value: '3.2', unit: '万亿' });
  assert.deepEqual(zhBig(860_000), { value: '86', unit: '万' });
  assert.deepEqual(zhBig(512), { value: '512', unit: '' });
});
