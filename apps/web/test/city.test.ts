import assert from 'node:assert/strict';
import { test } from 'node:test';
import { derive } from '../../../packages/insights/src/derive.ts';
import type { UsageReport, UsageRow } from '../../../packages/scanner/src/schema.ts';
import { buildCity, CITY_GROUND, CITY_WIDTH } from '../lib/city.ts';
import { modelColors, OTHER_COLOR } from '../lib/colors.ts';
import { demoReport } from '../lib/demo.ts';

const row = (date: string, tool: string, model: string, cost: number): UsageRow => ({
  date, tool, model, input: 1000, output: 100, cacheRead: 8000, cacheWrite: 0, cost,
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

const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);

test('buildCity: one building per active day, coloured by that day\'s top model, the busiest day tallest', () => {
  const city = buildCity(
    derive(
      report([
        row('2026-03-01', 'claude', 'claude-opus-5-5', 10),
        row('2026-03-02', 'codex', 'gpt-6.3-astra', 40),
        row('2026-03-02', 'claude', 'claude-opus-5-5', 5),
        row('2026-03-04', 'claude', 'claude-opus-5-5', 20),
      ]),
    ),
  );
  assert.equal(city.scale, 'village');
  assert.deepEqual(city.legend, [
    { name: 'claude-opus-5-5', color: '#e76624', amount: 35 },
    { name: 'gpt-6.3-astra', color: '#338ced', amount: 40 },
  ].sort((a, b) => b.amount - a.amount));
  // March 3 had no use: it leaves an empty lot, not a building.
  assert.equal(city.buildings.length, 3);
  assert.deepEqual(city.buildings.map((b) => b.color), ['#e76624', '#338ced', '#e76624']);
  const tallest = city.buildings[1]!;
  assert.ok(city.buildings.every((b) => b.height <= tallest.height));
  assert.deepEqual(city.peak, { x: tallest.x + tallest.width / 2, y: CITY_GROUND - tallest.height, date: '2026-03-02' });
  assert.ok(city.buildings.every((b) => b.house && b.x >= 0 && b.x + b.width <= CITY_WIDTH));
});

test('buildCity: a long year shares lots, names at most six entries and folds the rest into 其他', () => {
  const models = ['claude-a', 'claude-b', 'gpt-a', 'gpt-b', 'kimi-a', 'gemini-a', 'glm-a', 'qwen-a'];
  const rows = Array.from({ length: 300 }, (_, i) => row(day(i), 'claude', models[i % models.length]!, 1 + (i % models.length)));
  const city = buildCity(derive(report(rows)));
  // 300 days over 8 models: the first four take 38 days each, at $1 to $4 a day.
  assert.equal(city.scale, 'city');
  assert.ok(city.buildings.length <= 120 && city.buildings.length >= 60);
  assert.ok(city.buildings.every((b) => !b.house && b.x >= 0 && b.x + b.width <= CITY_WIDTH));
  assert.equal(city.legend.length, 6);
  assert.deepEqual(city.legend.at(-1), { name: '其他 3 个', color: OTHER_COLOR, amount: 38 * (1 + 2 + 3) });
  assert.equal(Math.round(city.legend.reduce((a, m) => a + m.amount, 0)), Math.round(rows.reduce((a, r) => a + r.cost, 0)));
});

test('buildCity: tools that name no model are coloured and listed by tool, in tokens', () => {
  const city = buildCity(
    derive(report([{ ...row('2026-05-01', 'codebuddy', 'default-model', 0) }, { ...row('2026-05-02', 'workbuddy', 'auto', 0), input: 9000 }])),
  );
  assert.deepEqual(city.legend.map((m) => [m.name, m.color]), [['WorkBuddy', '#a3a51a'], ['CodeBuddy', '#149fb5']]);
  assert.deepEqual(city.buildings.map((b) => b.color), ['#149fb5', '#a3a51a']);
});

test('buildCity: the same report always draws the same city', () => {
  assert.deepEqual(buildCity(derive(demoReport())), buildCity(derive(demoReport())));
  assert.deepEqual(buildCity(derive(report([]))).buildings, []);
});

test('modelColors: one hue per family, siblings step lighter and darker, strangers take spare hues', () => {
  assert.deepEqual(modelColors(['claude-opus-5-5', 'gpt-6-sol', 'claude-opus-5', 'k3.1-pro', 'mystery-1', 'claude-fable-5-2', 'mystery-2']), [
    '#e76624', '#338ced', '#ffb27d', '#d28e05', '#e24d8b', '#a8400c', '#00a888',
  ]);
});
