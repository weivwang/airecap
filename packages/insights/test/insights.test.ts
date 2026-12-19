import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rhythm, UsageReport, UsageRow } from '../../scanner/src/schema.ts';
import { derive } from '../src/derive.ts';
import { modelName, zhBig } from '../src/format.ts';
import { persona, personaTitle } from '../src/persona.ts';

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
  // Each row reads 10 fresh and 80 cached tokens to write 10.
  assert.equal(insights.readPerWrite, 9);
  assert.equal(insights.cacheHit, 80 / 90);
  assert.equal(insights.outputTokens, 40);
  assert.equal(insights.longestBreak, 1);
  assert.deepEqual(insights.busiestMonth, { month: 3, total: 40 });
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

test('persona: the strongest fit wins', () => {
  const oneTool = derive(report([row('2026-03-01', 'claude', 1000)], quiet()));
  assert.equal(persona(oneTool).title, '纯爱战士');

  const crew = derive(
    report([row('2026-03-01', 'claude', 60), row('2026-03-01', 'codex', 40)], quiet({ peakParallel: { sessions: 9, date: '2026-03-01' } })),
  );
  assert.equal(persona(crew).title, '甩手掌柜');
});

test('persona: when nothing stands out, the fallback goes by how much was used', () => {
  const light = derive(report([row('2026-03-01', 'claude', 90), row('2026-03-01', 'codex', 10)]));
  assert.equal(persona(light).id, 'handmade');

  // The same shape of year at three hundred million tokens is not someone who codes by hand.
  const heavy = derive(
    report([
      { ...row('2026-03-01', 'claude', 90), cacheRead: 2.7e8 },
      { ...row('2026-03-01', 'codex', 10), cacheRead: 3e7 },
    ]),
  );
  const steady = persona(heavy);
  assert.equal(steady.id, 'steady');
  assert.match(steady.line, /1 天烧掉 3 亿 token/);
});

test('zhBig: Chinese magnitudes', () => {
  assert.deepEqual(zhBig(113_650_000_000), { value: '1,137', unit: '亿' });
  assert.deepEqual(zhBig(3_200_000_000_000), { value: '3.2', unit: '万亿' });
  assert.deepEqual(zhBig(860_000), { value: '86', unit: '万' });
  assert.deepEqual(zhBig(512), { value: '512', unit: '' });
});

test('modelName: vendor prefixes and date suffixes are not part of the name', () => {
  assert.equal(modelName('claude-haiku-4-5-20251001'), 'claude-haiku-4-5');
  assert.equal(modelName('anthropic/claude-opus-4-7'), 'claude-opus-4-7');
  assert.equal(modelName('us.anthropic.claude-sonnet-4-5-20250929-v1:0'), 'claude-sonnet-4-5');
  assert.equal(modelName('gpt-5.6-sol'), 'gpt-5.6-sol');
  assert.equal(modelName('k3.1-pro'), 'k3.1-pro');
});

test('models: favourite by tokens, costliest by dollars, price compared only among models used enough', () => {
  const use = (date: string, model: string, tokens: number, cost: number) =>
    row(date, 'codex', cost, { model, input: 0, output: 0, cacheRead: tokens, cacheWrite: 0 });
  const { models } = derive(
    report([
      use('2026-01-05', 'big', 6_000_000, 6),
      use('2026-02-05', 'big', 2_000_000, 2),
      use('2026-02-06', 'pro-20260101', 1_000_000, 30),
      use('2026-03-01', 'pro', 2_000_000, 60),
      use('2026-03-02', 'free', 500_000, 0),
      // Far cheaper per token than anything else, but too little of the year to count.
      use('2026-03-03', 'blip', 1_000, 0.000001),
      use('2026-03-04', '<synthetic>', 9_000_000, 0),
    ]),
  );
  assert.equal(models.count, 4);
  assert.deepEqual([models.favourite?.model, models.favourite?.tokens, models.favourite?.days], ['big', 8_000_000, 2]);
  assert.deepEqual([models.costliest?.model, models.costliest?.cost], ['pro', 90]);
  assert.deepEqual([models.cheapest?.model, models.cheapest?.perMillion], ['big', 1]);
  assert.deepEqual([models.dearest?.model, models.dearest?.perMillion], ['pro', 30]);
  assert.deepEqual(models.eras, [{ model: 'big', from: 1, to: 2 }, { model: 'pro', from: 3, to: 3 }]);
  assert.deepEqual(models.uses.map((u) => u.model), ['big', 'pro', 'free', 'blip']);
});

test('models: a day leans on the model that cost most, or took most tokens when nothing that day has a price', () => {
  const use = (date: string, model: string, tokens: number, cost: number) =>
    row(date, 'codex', cost, { model, input: 0, output: 0, cacheRead: tokens, cacheWrite: 0 });
  const { models } = derive(
    report([
      use('2026-01-05', 'cheap', 9_000_000, 1),
      use('2026-01-05', 'dear', 1_000_000, 5),
      use('2026-01-06', 'free-a', 2_000, 0),
      use('2026-01-06', 'free-b', 3_000, 0),
      use('2026-01-07', '<synthetic>', 3_000, 0),
    ]),
  );
  assert.deepEqual(models.dayTop, { '2026-01-05': 'dear', '2026-01-06': 'free-b' });
});

test('models: one priced model has nothing to be cheaper or dearer than', () => {
  const { models } = derive(report([row('2026-03-01', 'claude', 5)]));
  assert.equal(models.favourite?.model, 'm');
  assert.equal(models.cheapest, null);
  assert.equal(models.dearest, null);
});

test('rhythm: the weekday with the most responses', () => {
  const heat = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  heat[2]![15] = 9;
  heat[5]![3] = 4;
  assert.equal(derive(report([row('2026-03-01', 'claude', 1)], quiet({ heat }))).rhythm?.peakWeekday, 2);
});

test('persona: the same kind in English', () => {
  const heavy = derive(
    report([
      { ...row('2026-03-01', 'claude', 90), cacheRead: 2.7e8 },
      { ...row('2026-03-01', 'codex', 10), cacheRead: 3e7 },
    ]),
  );
  const zh = persona(heavy);
  const en = persona(heavy, 'en');
  assert.equal(en.id, zh.id);
  assert.notEqual(en.title, zh.title);
  assert.doesNotMatch(en.title + en.line, /[一-鿿]/);
  assert.equal(personaTitle(zh.id), zh.title);
  assert.equal(personaTitle(zh.id, 'en'), en.title);
  assert.match(en.line, /300M tokens over 1 day\./);
  assert.equal(personaTitle('nope'), null);
});
