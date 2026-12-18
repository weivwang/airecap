import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregate } from '../src/aggregate.js';
import type { UsageEvent } from '../src/schema.js';
import { ts } from './fixtures/logs.js';

const opts = {
  timezone: 'America/Los_Angeles', from: '2024-06-03', to: '2024-06-04',
  generatedAt: ts, skipped: () => 0,
};

function event(at: string, overrides: Partial<UsageEvent> = {}): UsageEvent {
  return {
    ts: Date.parse('2024-06-' + at + 'Z'), tool: 'claude-code', model: 'test', tier: 'standard',
    input: 1, cacheRead: 2, cacheWrite: 3, cacheWrite1h: 4, output: 5,
    sessionKey: 'parent', subagent: false, subagentKey: null, ...overrides,
  };
}

async function* stream(...events: UsageEvent[]) {
  yield* events;
}

test('local bounds, Monday heat, latest night and row totals use the requested zone', async () => {
  const report = await aggregate(stream(
    event('03T06:59:59.999'), event('03T07:00'), event('04T06:59'),
    event('04T12:59'), event('03T13:00'), event('05T06:59:59.999'), event('05T07:00'),
  ), opts);
  assert.deepEqual(report.range, { from: opts.from, to: opts.to });
  assert.equal(report.heat.length, 7);
  assert.ok(report.heat.every(day => day.length === 24));
  assert.equal(report.heat[0]![0], 1);
  assert.equal(report.heat[0]![23], 1);
  assert.equal(report.heat[1]![5], 1);
  assert.equal(report.heat.flat().reduce((a, b) => a + b), 5);
  assert.deepEqual(report.latestNight, { time: '05:59', date: '2024-06-04' });
  assert.deepEqual(report.rows[0], {
    date: '2024-06-03', tool: 'claude-code', model: 'test', tier: 'standard',
    requests: 3, input: 3, cacheRead: 6, cacheWrite: 9, cacheWrite1h: 12, output: 15,
  });
  assert.equal(report.rows[1]!.requests, 2);
  assert.equal(report.rows.length, 2);
});

test('out-of-order sessions include agent time, cut gaps over 30 minutes, and count main sessions once', async () => {
  const child = { subagent: true, subagentKey: 'worker' };
  const events = [
    event('03T10:00'), event('03T10:02', child), event('03T10:32', child),
    event('03T11:02'), event('03T11:32:00.001'), event('03T11:34:00.001'),
    event('03T10:03', { sessionKey: 'second' }), event('03T10:04', { sessionKey: 'second' }),
    event('03T10:03', { tool: 'codex' }),
    event('03T10:04', { ...child, sessionKey: 'agent-only', tool: 'codex' }),
    event('03T10:04', { ...child, subagentKey: null }),
  ];
  const report = await aggregate(stream(...events), opts);
  assert.deepEqual(await aggregate(stream(...events.reverse()), opts), report);
  assert.deepEqual(report.longestSession, { date: '2024-06-03', minutes: 64 });
  assert.deepEqual(report.peakParallel, { date: '2024-06-03', sessions: 3 });
  assert.equal(report.activeMinutes, 20);
  assert.equal(report.subagentRuns, 2);
  assert.deepEqual(report.tools, [
    { tool: 'claude-code', sessions: 2, requests: 9 },
    { tool: 'codex', sessions: 1, requests: 2 },
  ]);
});

test('row order is date, tool, model, tier and skipped is read after consumption', async () => {
  let skipped = 0;
  async function* unordered() {
    yield event('04T10:00');
    yield event('03T10:00', { tool: 'codex' });
    yield event('03T10:00', { model: 'z' });
    yield event('03T10:00', { model: 'a' });
    yield event('03T10:00', { model: 'a', tier: 'fast' });
    skipped += 2;
  }
  const report = await aggregate(unordered(), { ...opts, skipped: () => skipped });
  assert.equal(report.skipped, 2);
  assert.deepEqual(report.rows.map(r => [r.date, r.tool, r.model, r.tier]), [
    ['2024-06-03', 'claude-code', 'a', 'fast'],
    ['2024-06-03', 'claude-code', 'a', 'standard'],
    ['2024-06-03', 'claude-code', 'z', 'standard'],
    ['2024-06-03', 'codex', 'test', 'standard'],
    ['2024-06-04', 'claude-code', 'test', 'standard'],
  ]);
});

test('fall-back hour has two distinct slots but one local hour', async () => {
  const report = await aggregate(stream(
    event('03T10:00', { ts: Date.parse('2024-11-03T08:00Z') }),
    event('03T10:00', { ts: Date.parse('2024-11-03T09:00Z') }),
  ), { ...opts, from: '2024-11-03', to: '2024-11-03' });
  assert.equal(report.activeMinutes, 10);
  assert.equal(report.heat[6]![1], 2);
  assert.equal(report.longestSession?.minutes, 0);
});

test('empty and agent-only reports keep absent highlights null', async () => {
  const empty = await aggregate(stream(), opts);
  assert.deepEqual(empty.rows, []);
  assert.deepEqual(empty.tools, []);
  assert.equal(empty.activeMinutes, 0);
  assert.equal(empty.longestSession, null);
  assert.equal(empty.peakParallel, null);
  assert.equal(empty.latestNight, null);
  const agents = await aggregate(stream(
    event('03T17:00', { subagent: true, subagentKey: 'one' }),
  ), opts);
  assert.equal(agents.peakParallel, null);
  assert.equal(agents.activeMinutes, 5);
  assert.equal(agents.tools[0]!.sessions, 0);
});
