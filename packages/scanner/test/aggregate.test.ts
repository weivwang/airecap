import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateRhythm } from '../src/aggregate.ts';
import type { TimingEvent } from '../src/schema.ts';

const opts = {
  timezone: 'America/Los_Angeles', from: '2024-06-03', to: '2024-06-04',
};

function event(at: string, overrides: Partial<TimingEvent> = {}): TimingEvent {
  return {
    ts: Date.parse('2024-06-' + at + 'Z'), tool: 'claude',
    sessionKey: 'parent', subagent: false, subagentKey: null, ...overrides,
  };
}

async function* stream(...events: TimingEvent[]) {
  yield* events;
}

test('local bounds, Monday heat and late nights use the requested zone', async () => {
  const report = await aggregateRhythm(stream(
    event('03T06:59:59.999'), event('03T07:00'), event('04T06:59'),
    event('04T12:00'), event('03T11:59:59.999'), event('05T06:59:59.999'), event('05T07:00'),
  ), opts);
  assert.ok(report);
  assert.equal(report.heat.length, 7);
  assert.ok(report.heat.every(day => day.length === 24));
  assert.equal(report.heat[0]![0], 1);
  assert.equal(report.heat[0]![23], 1);
  assert.equal(report.heat[1]![5], 1);
  assert.equal(report.heat.flat().reduce((a, b) => a + b), 5);
  assert.equal(report.lateNights, 1);
  assert.equal((await aggregateRhythm(stream(
    event('03T07:00'), event('03T11:59'), event('04T07:00', { tool: 'codex' }),
  ), opts))?.lateNights, 2);
});

test('out-of-order sessions include agent time, cut gaps over 30 minutes, and count each conversation and sub-agent once', async () => {
  const child = { subagent: true, subagentKey: 'worker' };
  const events = [
    event('03T10:00'), event('03T10:02', child), event('03T10:32', child),
    event('03T11:02'), event('03T11:32:00.001'), event('03T11:34:00.001'),
    event('03T10:03', { sessionKey: 'second' }), event('03T10:04', { sessionKey: 'second' }),
    event('03T10:03', { tool: 'codex' }),
    event('03T10:04', { ...child, sessionKey: 'agent-only', tool: 'codex' }),
    event('03T10:04', { ...child, subagentKey: null }),
  ];
  const report = await aggregateRhythm(stream(...events), opts);
  assert.ok(report);
  assert.deepEqual(await aggregateRhythm(stream(...events.reverse()), opts), report);
  assert.deepEqual(report.longestSession, { date: '2024-06-03', minutes: 64 });
  // Three conversations, the named sub-agent in two of them, and one the log does not name.
  assert.deepEqual(report.peakParallel, { date: '2024-06-03', sessions: 6 });
  assert.equal(report.activeMinutes, 20);
  assert.equal(report.subagentRuns, 2);
});

test('fall-back hour has two distinct slots but one local hour', async () => {
  const report = await aggregateRhythm(stream(
    event('03T10:00', { ts: Date.parse('2024-11-03T08:00Z') }),
    event('03T10:00', { ts: Date.parse('2024-11-03T09:00Z') }),
  ), { ...opts, from: '2024-11-03', to: '2024-11-03' });
  assert.ok(report);
  assert.equal(report.lateNights, 1);
  assert.equal(report.activeMinutes, 10);
  assert.equal(report.heat[6]![1], 2);
  assert.equal(report.longestSession?.minutes, 0);
});

test('empty and out-of-window events give null, agent-only events still have rhythm', async () => {
  assert.equal(await aggregateRhythm(stream(), opts), null);
  assert.equal(await aggregateRhythm(stream(event('03T06:59'), event('05T07:00')), opts), null);
  const agents = await aggregateRhythm(stream(
    event('03T17:00', { subagent: true, subagentKey: 'one' }),
  ), opts);
  assert.ok(agents);
  assert.deepEqual(agents.peakParallel, { date: '2024-06-03', sessions: 1 });
  assert.equal(agents.activeMinutes, 5);
  assert.equal(agents.lateNights, 0);
});
