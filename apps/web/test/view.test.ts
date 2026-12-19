import assert from 'node:assert/strict';
import { test } from 'node:test';
import { derive } from '../../../packages/insights/src/derive.ts';
import type { UsageReport, UsageRow } from '../../../packages/scanner/src/schema.ts';
import { demoReport } from '../lib/demo.ts';
import { messages } from '../lib/messages/index.ts';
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
  assert.deepEqual(view.tools.map((t) => t.members?.map((m) => m.name)), [undefined, undefined, ['somethingnew', 'Antigravity']]);
  assert.deepEqual(view.daily.dates, ['2026-03-01', '2026-03-02']);
  assert.deepEqual(view.daily.series, [[600, 0], [390, 0], [0, 10]]);
  assert.equal(view.tools.reduce((a, t) => a + t.ratio, 0), 1);
  assert.equal(view.rhythm, null);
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
  assert.equal(view.written?.whole, true);
  assert.equal(view.cacheHit, '97%');
  assert.ok(Number(view.readPerWrite) > 100);
  assert.equal(view.rhythm?.peakWeekday.startsWith('周'), true);
});

test('buildView: a year too small for a book, with one model, shows neither', () => {
  const view = buildView(derive(report([row('2026-03-01', 'codex', 5), row('2026-03-04', 'codex', 1)])));
  assert.equal(view.written, null);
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

test('buildView: one house a month, in the colour of that month\'s model', () => {
  const view = buildView(derive(demoReport()));
  assert.deepEqual(view.months.map((m) => m?.model ?? null), [
    null, null,
    'claude-opus-5', 'claude-opus-5', 'claude-opus-5', 'claude-opus-5', 'claude-opus-5', 'claude-opus-5',
    'claude-opus-5-5', 'claude-opus-5-5', 'claude-opus-5-5', 'claude-opus-5-5',
  ]);
  // The street and the skyline paint a model the same colour.
  const legend = new Map(view.city.legend.map((entry) => [entry.name, entry.color]));
  for (const m of view.months) if (m) assert.equal(m.color, legend.get(m.model));
  assert.equal(Math.max(...view.months.map((m) => m?.share ?? 0)), 1);
});

test('buildView: a month off has no house, even between two months on the same model', () => {
  const view = buildView(derive(report([row('2026-03-01', 'claude', 5), row('2026-05-01', 'claude', 10)])));
  assert.deepEqual(view.months.map((m) => m && [m.model, m.share]), [
    null, null, ['m', 0.5], null, ['m', 1], null, null, null, null, null, null, null,
  ]);
});

test('buildView: what the models wrote, counted in a book everyone knows', () => {
  assert.deepEqual(buildView(derive(demoReport())).written, { count: '77', whole: true });
  // Too little for one book says nothing.
  assert.equal(buildView(derive(report([row('2026-03-01', 'claude', 5)]))).written, null);
});

test('buildView: the year in plain measures, a length of type, electricity, agents', () => {
  const insights = derive(demoReport());
  const view = buildView(insights);
  // 8 mm of type per token.
  assert.equal(view.lineKm, (insights.totalTokens * 8) / 1e6);
  // Even if every token were written, the dearest kind, the estimate stays under 0.6 Wh per thousand.
  assert.ok(view.power.kwh > 0 && view.power.kwh < (insights.totalTokens / 1000) * 0.6 / 1000);
  assert.equal(Math.round(view.power.evKm), Math.round((view.power.kwh * 100) / 15));
  // Every conversation and every sub-agent it sent out.
  assert.equal(view.agents, (insights.sessions + demoReport().rhythm!.subagentRuns).toLocaleString('en-US'));
  assert.match(view.readTime, /^[\d.,]+ (小时|天|年)$/);
});

test('buildView: the ranking is the five models used most, in the skyline\'s colours', () => {
  const view = buildView(derive(demoReport()));
  assert.equal(view.ranking.length, 5);
  assert.equal(view.ranking[0]!.model, view.favourite);
  assert.equal(view.ranking[0]!.ratio, 1);
  for (let i = 1; i < view.ranking.length; i++) assert.ok(view.ranking[i]!.ratio <= view.ranking[i - 1]!.ratio);
  const legend = new Map(view.city.legend.map((entry) => [entry.name, entry.color]));
  for (const m of view.ranking) if (legend.has(m.model)) assert.equal(m.color, legend.get(m.model));
  assert.equal(new Set(view.ranking.map((m) => m.color)).size, 5);
  assert.match(view.ranking[0]!.tokens, /^[\d.,]+ (万|亿)$/);
});

test('buildView: the same report in English has English words, units and dates', () => {
  const insights = derive(demoReport());
  const zh = buildView(insights);
  const en = buildView(insights, messages('en'));
  // The numbers and colours do not depend on the language.
  assert.equal(en.cost, zh.cost);
  assert.deepEqual(en.ranking.map((m) => [m.model, m.color, m.ratio]), zh.ranking.map((m) => [m.model, m.color, m.ratio]));
  assert.deepEqual(en.models.eras, [
    { months: 'Mar–Aug', model: 'claude-opus-5' },
    { months: 'Sep–Dec', model: 'claude-opus-5-5' },
  ]);
  assert.match(en.tokensText, /^[\d.,]+[KMBT] tokens$/);
  assert.match(en.busiestDay?.date ?? '', /^[A-Z][a-z]{2} \d+$/);
  assert.match(en.rhythm?.peakWeekday ?? '', /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/);
  // Nothing built for the page is left in Chinese.
  assert.doesNotMatch(JSON.stringify(en), /[\u4e00-\u9fff]/);
});
