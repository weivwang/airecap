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

test('persona: one letter per axis, from the numbers', () => {
  // One model, by day, one session at a time, hardly any tokens.
  const calm = persona(derive(report([row('2026-03-01', 'claude', 1000)], quiet())));
  assert.equal(calm.code, 'DLHC');
  assert.equal(calm.id, 'dlhc');
  assert.equal(calm.title, '养生手艺人');
  assert.deepEqual(calm.axes.map((axis) => axis.poles[axis.won].letter), ['D', 'L', 'H', 'C']);
  // Every letter the other way.
  assert.deepEqual(calm.nemesis, { code: 'NPBG', title: '不夜城城主' });

  // Mostly at 2 a.m., nine sessions at once, two models evenly, two hundred billion tokens.
  const heat = quiet().heat;
  heat[0]![2] = 8;
  heat[0]![15] = 2;
  const wild = persona(
    derive(
      report(
        [
          { ...row('2026-03-01', 'claude', 60, { model: 'a' }), cacheRead: 1e11 },
          { ...row('2026-03-01', 'codex', 40, { model: 'b' }), cacheRead: 1e11 },
        ],
        quiet({ heat, peakParallel: { sessions: 9, date: '2026-03-01' } }),
      ),
    ),
  );
  assert.equal(wild.code, 'NPBG');
  // Half the tokens on one model is short of loyal, though not by all the way.
  assert.deepEqual(wild.axes.map((axis) => Math.round(axis.lean * 100)), [100, 67, 100, 100]);
});

test('persona: an axis tips at its midpoint and leans further from there', () => {
  const at = (sessions: number) =>
    persona(derive(report([row('2026-03-01', 'claude', 1)], quiet({ peakParallel: { sessions, date: '2026-03-01' } })))).axes[2]!;
  assert.deepEqual([at(3).won, at(4).won], [1, 0]);
  assert.equal(at(4).lean, 0.5);
  assert.equal(at(6).lean, 0.75);
  assert.equal(at(1).lean, 1);

  // Without timing the night and the crew are unknown; the type still has four letters.
  assert.equal(persona(derive(report([row('2026-03-01', 'claude', 1)]))).code.length, 4);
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

test('persona: the same type in English', () => {
  const insights = derive(report([row('2026-03-01', 'claude', 90)], quiet()));
  const zh = persona(insights);
  const en = persona(insights, 'en');
  assert.equal(en.id, zh.id);
  assert.notEqual(en.title, zh.title);
  assert.doesNotMatch(en.title + en.line + en.nemesis.title + en.axes.map((axis) => axis.poles.map((p) => p.name)).join(), /[一-鿿]/);
  assert.equal(personaTitle(zh.id), zh.title);
  assert.equal(personaTitle(zh.code, 'en'), en.title);
  assert.equal(personaTitle('nope'), null);
  assert.equal(personaTitle('constructor'), null);
});
