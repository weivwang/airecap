import assert from 'node:assert/strict';
import test from 'node:test';
import { collectExtraUsage, mergeUsage } from '../src/extra-usage.ts';
import type { TimingEvent } from '../src/schema.ts';

function event(hour: string, tool: string, model: string, sessionKey = 'session'): TimingEvent {
  return {
    ts: Date.parse('2024-06-' + hour + ':00Z'), tool, sessionKey, subagent: false, subagentKey: null,
    usage: { model, input: 7, output: 2, cacheRead: 5, cacheWrite: 3 },
  };
}

test('extra usage buckets by local date, tool and model, and counts distinct in-window sessions', () => {
  const collector = collectExtraUsage('America/Los_Angeles', '2024-06-01', '2024-06-02');
  for (const item of [
    event('03T07', 'workbuddy', 'outside', 'outside'),
    event('01T06', 'codebuddy', 'before', 'before'),
    event('03T06', 'codebuddy', 'model-z'),
    event('02T06', 'workbuddy', 'model-a'),
    event('02T06', 'codebuddy', 'model-z'),
    event('01T07', 'codebuddy', 'model-a'),
    event('02T05', 'codebuddy', 'model-a', 'other'),
    { ...event('02T05', 'claude', 'ignored'), usage: undefined },
  ]) collector.add(item);
  const row = { date: '2024-06-01', tool: 'codebuddy', model: 'model-z',
    input: 7, output: 2, cacheRead: 5, cacheWrite: 3, cost: 0 };
  assert.deepEqual(collector.result(), {
    rows: [
      { ...row, model: 'model-a', input: 14, output: 4, cacheRead: 10, cacheWrite: 6 },
      row, { ...row, tool: 'workbuddy', model: 'model-a' }, { ...row, date: '2024-06-02' },
    ],
    sessions: [{ tool: 'codebuddy', sessions: 2 }, { tool: 'workbuddy', sessions: 1 }],
    models: ['model-a', 'model-z'],
  });
});

test('a ccusage row or session alone supersedes an entire tool without dropping shared models', () => {
  const collector = collectExtraUsage('UTC', '2024-06-01', '2024-06-02');
  collector.add(event('01T10', 'codebuddy', 'superseded'));
  collector.add(event('02T11', 'codebuddy', 'shared'));
  collector.add(event('01T11', 'workbuddy', 'shared'));
  const extra = collector.result();
  const row = { ...extra.rows[0]!, model: 'priced', cost: 2 };
  const session = { tool: 'codebuddy', sessions: 12 };
  for (const source of [{ rows: [row], sessions: [] }, { rows: [], sessions: [session] }]) {
    const merged = mergeUsage({ ...source, unpricedModels: ['other', 'shared'] }, extra);
    assert.deepEqual(merged, {
      rows: [...source.rows, extra.rows[1]],
      sessions: [...source.sessions, { tool: 'workbuddy', sessions: 1 }],
      unpricedModels: ['other', 'shared'],
    });
  }
});
