import assert from 'node:assert/strict';
import { test } from 'node:test';
import { derive } from '../../../packages/insights/src/derive.ts';
import type { UsageReport, UsageRow } from '../../../packages/scanner/src/schema.ts';
import { demoReport } from '../lib/demo.ts';
import { buildView, price, usd } from '../lib/view.ts';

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

test('buildView: a long year is bucketed into at most 72 bars that keep the total', () => {
  const view = buildView(derive(demoReport()));
  assert.ok(view.bars.length <= 72 && view.bars.length > 30);
  assert.ok(Math.abs(view.bars.reduce((a, b) => a + b, 0) - view.cost) < 1e-6);
});

test('usd', () => {
  assert.equal(usd(0), '$0');
  assert.equal(usd(3.5), '$3.50');
  assert.equal(usd(92797.4), '$92,797');
});

test('buildView: the sample year names its models and how the favourite changed', () => {
  const view = buildView(derive(demoReport()));
  assert.equal(view.favourite, 'claude-opus-5-5');
  // The favourite also cost the most, so it is not shown a second time.
  assert.deepEqual(view.models.tiles.map((t) => [t.label, t.model]), [
    ['最爱', 'claude-opus-5-5'],
    ['最便宜', 'k3.1-pro'],
    ['最贵', 'gpt-6-sol'],
  ]);
  assert.match(view.models.tiles[1]!.note, /^均价 \$0\.20 \/ 百万 token$/);
  assert.equal(view.models.count, 5);
  assert.deepEqual(view.models.eras, [
    { months: '3–8 月', model: 'claude-opus-5' },
    { months: '9–12 月', model: 'claude-opus-5-5' },
  ]);
  assert.match(view.books ?? '', /^约 \d+ 套《哈利·波特》$/);
  assert.equal(view.cacheHit, '97%');
  assert.ok(Number(view.readPerWrite) > 100);
  assert.equal(view.rhythm?.peakWeekday.startsWith('周'), true);
});

test('buildView: a year too small for a book, with one model, shows neither', () => {
  const view = buildView(derive(report([row('2026-03-01', 'codex', 5), row('2026-03-04', 'codex', 1)])));
  assert.equal(view.books, null);
  assert.deepEqual(view.models.tiles.map((t) => t.label), ['最爱']);
  assert.deepEqual(view.models.eras, []);
  assert.deepEqual(view.busiestDay, { date: '3 月 1 日', amount: '$5.00' });
  assert.deepEqual(view.busiestMonth, { month: '3 月', amount: '$6.00' });
  assert.equal(view.longestBreak, 2);
  // No conversations were counted, so there is no average to show.
  assert.equal(view.perSession, '');
});

test('price', () => {
  assert.equal(price(0.2449), '$0.24');
  assert.equal(price(13.728), '$13.73');
  assert.equal(price(0.004), '<$0.01');
});
