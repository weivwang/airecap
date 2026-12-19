import assert from 'node:assert/strict';
import { test } from 'node:test';
import { derive } from '../../../packages/insights/src/derive.ts';
import type { UsageReport, UsageRow } from '../../../packages/scanner/src/schema.ts';
import { cleanName, listingOf, MAX_NAME, metricsOf } from '../lib/board.ts';
import { demoReport } from '../lib/demo.ts';
import { compare } from '../lib/pk.ts';
import { amount, buildView } from '../lib/view.ts';

const row = (date: string, tool: string, cost: number, tokens = 10): UsageRow => ({
  date, tool, model: 'm', input: tokens, output: 0, cacheRead: 0, cacheWrite: 0, cost,
});

const report = (rows: UsageRow[], rhythm: UsageReport['rhythm'] = null): UsageReport => ({
  schema: 1,
  generatedAt: '2026-12-18T00:00:00Z',
  timezone: 'Asia/Shanghai',
  range: { from: '2026-01-01', to: '2026-12-18' },
  rows,
  sessions: [],
  unpricedModels: [],
  rhythm,
  skipped: 0,
});

test('cleanName: one readable line of at most 16 characters, or nothing', () => {
  // Invisible characters are spelled by code point so this file shows what it tests.
  const NUL = String.fromCodePoint(0x0);
  const ZWSP = String.fromCodePoint(0x200b);
  const RLO = String.fromCodePoint(0x202e);
  const ZWJ = String.fromCodePoint(0x200d);
  const coder = ['\u{1f469}', ZWJ, '\u{1f4bb}'].join('');
  assert.equal(cleanName('  小明  '), '小明');
  assert.equal(cleanName(`a${NUL}b\nc${ZWSP}${RLO}d`), 'a b cd', 'breaks become a space; zero-width and direction overrides vanish');
  assert.equal(cleanName(`${coder} 小明`), `${coder} 小明`, 'an emoji built with a joiner stays whole');
  assert.equal(cleanName('字'.repeat(MAX_NAME)), '字'.repeat(MAX_NAME));
  for (const bad of ['', '   ', ZWSP, ZWJ + ZWJ, '字'.repeat(MAX_NAME + 1), 7, null, undefined, ['a']]) assert.equal(cleanName(bad), null);
});

test('metricsOf and listingOf read what the receipt shows', () => {
  const demo = demoReport();
  const insights = derive(demo);
  assert.deepEqual(metricsOf(insights), { cost: insights.totalCost, tokens: insights.totalTokens, streak: insights.streak!.days, parallel: 6 });
  const listing = listingOf(demo, '小明');
  assert.deepEqual({ name: listing.name, tool: listing.tool }, { name: '小明', tool: 'Claude Code' });
  // The persona is kept by id, so the board can name it in the reader's language.
  assert.match(listing.persona, /^[a-z]+$/);
});

test('compare: each line goes to whoever has more, and a line one side cannot answer is left out', () => {
  const rhythm = (lateNights: number, parallel: number): UsageReport['rhythm'] => ({
    heat: Array.from({ length: 7 }, () => new Array<number>(24).fill(1)),
    activeMinutes: 60, longestSession: null, peakParallel: { sessions: parallel, date: '2026-03-01' }, subagentRuns: 0, lateNights,
  });
  const a = derive(report([row('2026-03-01', 'codex', 50, 1000), row('2026-03-02', 'codex', 50, 1000)], rhythm(4, 2)));
  const b = derive(report([row('2026-03-01', 'claude', 500, 100)], rhythm(4, 9)));
  const { rows, score } = compare(a, b);
  assert.deepEqual(rows.map((r) => [r.label, r.win]), [
    ['API 标价', 'b'], ['Token', 'a'], ['活跃天数', 'a'], ['最长连续', 'a'], ['凌晨开工', null], ['Agent 峰值', 'b'],
  ]);
  assert.deepEqual(score, [3, 2]);

  // No list price on one side, no timing on the other: only what both can answer is compared.
  const unpriced = derive(report([row('2026-03-01', 'codebuddy', 0, 5000)]));
  assert.deepEqual(compare(a, unpriced).rows.map((r) => r.label), ['Token', '活跃天数', '最长连续']);
});

test('a report whose tools have no list price is measured in tokens throughout', () => {
  const view = buildView(derive(report([row('2026-03-01', 'codebuddy', 0, 3e8), row('2026-03-02', 'workbuddy', 0, 1e8)])));
  assert.equal(view.unit, 'tokens');
  assert.equal(view.cost, 0);
  assert.deepEqual(view.tools.map((t) => [t.share, t.amount]), [['75%', 3e8], ['25%', 1e8]]);
  assert.deepEqual(view.daily.series.map((s) => s.reduce((x, y) => x + y, 0)), [3e8, 1e8]);
  assert.equal(amount(3e8, view.unit), '3 亿');
  assert.equal(amount(1234.5, 'usd'), '$1,235');
});
