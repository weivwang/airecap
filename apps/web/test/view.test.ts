import assert from 'node:assert/strict';
import { test } from 'node:test';
import { derive } from '../../../packages/insights/src/derive.ts';
import type { UsageReport, UsageRow } from '../../../packages/scanner/src/schema.ts';
import { demoReport } from '../lib/demo.ts';
import { planFrom } from '../lib/plan.ts';
import { buildView, usd } from '../lib/view.ts';

const row = (date: string, tool: string, cost: number): UsageRow => ({
  date, tool, model: 'm', input: 1, output: 1, cacheRead: 8, cacheWrite: 0, cost,
});

const report = (rows: UsageRow[]): UsageReport => ({
  schema: 1,
  generatedAt: '2026-12-18T00:00:00Z',
  timezone: 'Asia/Shanghai',
  range: { from: '2026-01-01', to: '2026-12-18' },
  rows,
  sessions: [],
  unpricedModels: [],
  rhythm: null,
  skipped: 0,
});

test('buildView: thin and unknown tools fold into 其他, and the series still add up', () => {
  const view = buildView(
    derive(
      report([
        row('2026-03-01', 'codex', 600),
        row('2026-03-01', 'claude', 390),
        row('2026-03-02', 'antigravity', 4), // known tool, under 1%
        row('2026-03-02', 'somethingnew', 6), // no colour of its own
      ]),
    ),
  );
  assert.deepEqual(view.tools.map((t) => [t.name, t.amount]), [['Codex', 600], ['Claude Code', 390], ['其他', 10]]);
  assert.deepEqual(view.daily.dates, ['2026-03-01', '2026-03-02']);
  assert.deepEqual(view.daily.series, [[600, 0], [390, 0], [0, 10]]);
  assert.equal(view.tools.reduce((a, t) => a + t.ratio, 0), 1);
  assert.equal(view.rhythm, null);
});

test('buildView: the suggested plan follows the monthly list-price value', () => {
  const plan = (cost: number) => buildView(derive(report([row('2026-03-01', 'codex', cost)]))).defaultPlan;
  assert.equal(plan(50), 20);
  assert.equal(plan(900), 100);
  assert.equal(plan(5000), 200);
});

test('buildView: a long year is bucketed into at most 72 bars that keep the total', () => {
  const view = buildView(derive(demoReport()));
  assert.ok(view.bars.length <= 72 && view.bars.length > 30);
  assert.ok(Math.abs(view.bars.reduce((a, b) => a + b, 0) - view.cost) < 1e-6);
});

test('planFrom: only a plain non-negative amount in range is a plan', () => {
  assert.equal(planFrom('200'), 200);
  assert.equal(planFrom('0'), 0);
  for (const bad of [undefined, '', '-5', '1.5', '2e3', '1000000', ' 20', ['20']]) assert.equal(planFrom(bad), null);
});

test('usd', () => {
  assert.equal(usd(0), '$0');
  assert.equal(usd(3.5), '$3.50');
  assert.equal(usd(92797.4), '$92,797');
});
