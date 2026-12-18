import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { reportFromCcusage, runCcusage } from '../src/ccusage.js';

const breakdown = {
  modelName: 'vendor/model:v1[fast]', inputTokens: 3, outputTokens: 2,
  cacheCreationTokens: 5, cacheReadTokens: 7, cost: 0.25,
};

function agent(tool: string, ...modelBreakdowns: unknown[]) {
  return { agent: tool, modelBreakdowns, totalTokens: 999 };
}

test('maps, merges and sorts per-model breakdowns, counts sessions without accessing period', () => {
  const date = '2024-02-29';
  const a = { ...breakdown, modelName: 'a' };
  const zero = { ...a, inputTokens: 0, outputTokens: 0, cacheCreationTokens: 0, cacheReadTokens: 0 };
  const result = reportFromCcusage({
    daily: [
      { period: '2024-03-01', agents: [agent('codex', a)] },
      { period: date, agent: 'all', totalCost: 99, agents: [
        agent('kimi', breakdown, a, zero),
        agent('codex', { ...a, inputTokens: 0, outputTokens: 0 }),
      ] },
      { period: date, agents: [agent('kimi', breakdown)] },
    ],
    session: [
      { agent: 'kimi', get period() { throw new Error('private'); } },
      { agent: 'codex', period: '/secret/project' }, { agent: 'codex', period: '/secret/project' },
    ],
    totals: { unpricedModels: ['z', 'big-pickle', 'z'] },
  });
  const row = { date, tool: 'kimi', model: 'a', input: 3, output: 2, cacheRead: 7, cacheWrite: 5, cost: 0.25 };
  assert.deepEqual(result, {
    rows: [
      { ...row, tool: 'codex', input: 0, output: 0 }, row,
      { ...row, model: breakdown.modelName, input: 6, output: 4, cacheRead: 14, cacheWrite: 10, cost: 0.5 },
      { ...row, date: '2024-03-01', tool: 'codex' },
    ],
    sessions: [{ tool: 'codex', sessions: 2 }, { tool: 'kimi', sessions: 1 }],
    unpricedModels: ['big-pickle', 'z'],
  });
});

test('rejects invalid ids wherever they occur and accepts 80-character ids', () => {
  const rejected = ['_leading', '/secret', '../file', 'x y', 'x\ny', 'x@a', 'x'.repeat(81), null, 9, {}];
  const allowed = 'x'.repeat(80);
  const ids = [...rejected, allowed];
  const result = reportFromCcusage({
    daily: [{ period: '2024-01-01', agents: [
      ...rejected.map(tool => ({ agent: tool, modelBreakdowns: [breakdown] })),
      agent(allowed, ...ids.map(modelName => ({ ...breakdown, modelName }))),
    ] }],
    session: ids.map(agent => ({ agent })),
    totals: { unpricedModels: ids },
  });
  assert.deepEqual(result.sessions, [{ tool: allowed, sessions: 1 }]);
  assert.deepEqual(result.unpricedModels, [allowed]);
  assert.deepEqual(result.rows.map(r => [r.tool, r.model, r.cost]), [[allowed, allowed, 0]]);
});

test('malformed collections, invalid dates and unsafe amounts cannot reach a report', () => {
  const empty = { rows: [], sessions: [], unpricedModels: [] };
  for (const input of [null, undefined, 42, 'text', [], { daily: {}, session: 'bad', totals: [] }]) {
    assert.deepEqual(reportFromCcusage(input), empty);
  }
  const invalid = [-2, NaN, Infinity, null, '123', {}, undefined];
  const days = ['2024-02-30', 'private-date', '2024-01-01T01:01:01Z', '/path', 123];
  assert.deepEqual(reportFromCcusage({
    daily: [
      ...days.map(period => ({ period, agents: [agent('codex', breakdown)] })),
      null, [], { period: '2024-03-15', agents: [
        1, null, { agent: 'bad', modelBreakdowns: 'bad' },
        agent('codex', null, [], {}, ...invalid.flatMap(value => [
          { ...breakdown, inputTokens: value }, { ...breakdown, cost: value },
        ])),
      ] },
    ],
    session: [false, null, { period: 'private' }],
    totals: { unpricedModels: 'text' },
  }), empty);
  const max = { ...breakdown, inputTokens: Number.MAX_VALUE };
  const result = reportFromCcusage({
    daily: [{ period: '2024-04-01', agents: [agent('codex', max, max)] }],
  });
  assert.equal(result.rows[0]?.input, Number.MAX_VALUE);
});

const bin = fileURLToPath(new URL('./fixtures/ccusage/fake.mjs', import.meta.url));
function options(mode: string) {
  return {
    from: '2024-01-03', to: '2024-12-31', timezone: 'Asia/Shanghai',
    env: { AI_WRAPPED_CCUSAGE_BIN: bin, FAKE_MODE: mode, DO_NOT_TRACK: '0', CLAUDE_CONFIG_DIR: 'original' },
    claudeRoots: ['first root', 'second'],
  };
}

test('ccusage receives exact flags, telemetry opt-out and comma-separated Claude roots', async () => {
  const opts = options('echo');
  const expected = {
    args: ['daily', '--json', '--by-agent', '--sections', 'daily,session', '--since', '20240103',
      '--until', '20241231', '--timezone', 'Asia/Shanghai'],
    DO_NOT_TRACK: '1', CLAUDE_CONFIG_DIR: 'first root,second',
  };
  assert.deepEqual(await runCcusage(opts), expected);
  assert.equal(opts.env.DO_NOT_TRACK, '0');
  assert.deepEqual(await runCcusage({ ...opts, claudeRoots: [] }), { ...expected, CLAUDE_CONFIG_DIR: 'original' });
});

test('ccusage accepts multi-megabyte stdout without a maxBuffer limit', async () => {
  const result = await runCcusage(options('large')) as { text: string };
  assert.equal(result.text.length, 4 * 1024 * 1024);
});

test('ccusage errors expose only the exit code even for invalid JSON', async () => {
  await assert.rejects(runCcusage(options('fail')), { message: '17' });
  await assert.rejects(runCcusage(options('invalid')), { message: '0' });
});
