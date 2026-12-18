import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { UsageReport } from '../src/schema.js';
import { active, claude, conversation, fixture, project, record, secret, session } from './fixtures/logs.js';

const bin = fileURLToPath(new URL('./fixtures/ccusage/fake.mjs', import.meta.url));

function run(home: string, args: string[] = [], env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', ...args], {
    encoding: 'utf8',
    env: {
      HOME: home, USERPROFILE: home, TZ: 'America/Los_Angeles', PATH: process.env.PATH,
      AI_WRAPPED_CCUSAGE_BIN: bin, ...env,
    },
  });
  assert.ifError(result.error);
  for (const value of [session, secret, project, 'private-session-period']) {
    assert.ok(!result.stdout.includes(value) && !result.stderr.includes(value));
  }
  return result;
}

test('CLI combines default homes and --dir without disclosing log contents or paths', t => {
  const { home, write } = fixture(t);
  write('.claude/' + conversation, [claude('first')]);
  write('extra/' + conversation, [
    claude('first'), claude('second'), '{"cache_read_input_tokens":' + secret,
  ]);
  write('extra/' + conversation.replace('.jsonl', '/subagents/agent-x.jsonl'), [
    claude('child'), claude('child2'),
  ]);
  write('extra/' + active, [record('r')]);
  write('another/' + active, [record('r2')]);
  const { status, stdout, stderr } = run(home, [
    '--year', '2024', '--dir', join(home, 'extra'), '--dir', join(home, 'another'),
  ], { EXPECT_ROOTS: [join(home, '.claude'), join(home, 'extra')].join(',') });
  assert.equal(status, 0);
  assert.ok(!(stdout + stderr).includes(home));
  const report = JSON.parse(stdout) as UsageReport;
  assert.equal(report.schema, 1);
  assert.equal(report.timezone, 'America/Los_Angeles');
  assert.deepEqual(report.range, { from: '2024-01-01', to: '2024-12-31' });
  assert.deepEqual(Object.keys(report).sort(), [
    'generatedAt', 'range', 'rhythm', 'rows', 'schema', 'sessions', 'skipped', 'timezone', 'unpricedModels',
  ]);
  assert.equal(new Date(report.generatedAt).toISOString(), report.generatedAt);
  assert.deepEqual(report.rows, [{
    date: '2024-06-02', tool: 'kimi', model: 'k3', input: 13, output: 2, cacheRead: 8, cacheWrite: 5, cost: 0,
  }]);
  assert.deepEqual(report.sessions, [{ tool: 'kimi', sessions: 1 }]);
  assert.deepEqual(report.unpricedModels, ['k3']);
  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  heat[6]![22] = 6;
  assert.deepEqual(report.rhythm, {
    heat, activeMinutes: 5, lateNights: 0, subagentRuns: 1,
    peakParallel: { date: '2024-06-02', sessions: 2 },
    longestSession: { date: '2024-06-02', minutes: 0 },
  });
  assert.equal(report.skipped, 1);
  assert.equal(stderr, 'Claude Code  3 files, 4 responses\nCodex  2 files, 2 responses\nUsage  1 tools, 1 days\n');
});

test('ccusage failures emit one safe error without writing a partial report', t => {
  const { home, write } = fixture(t);
  write('.claude/' + conversation, [claude('first')]);
  const out = join(home, 'out.json');
  for (const [mode, code] of [['fail', '17'], ['invalid', '0']] as const) {
    const { status, stdout, stderr } = run(home, ['--year', '2024', '--out', out], { FAKE_MODE: mode });
    assert.equal(status, 1);
    assert.equal(stdout, '');
    assert.equal(stderr, `Could not read usage (ccusage exit ${code}).\n`);
    assert.equal(existsSync(out), false);
  }
});

test('CLI writes pretty JSON to --out and respects both local date boundaries', t => {
  const { home, write } = fixture(t);
  const file = join(home, 'report.json');
  write('.codex/' + active, ['09T07:59:59', '09T08:00:00', '10T06:59:59', '10T07:00:00']
    .map(time => ({ ...record(time), timestamp: '2025-03-' + time + 'Z' })));
  const { stdout, status } = run(home, ['--from', '2025-03-09', '--to', '2025-03-09', '--out', file, '--pretty'], { FAKE_MODE: 'empty' });
  assert.equal(status, 0);
  assert.equal(stdout, '');
  const raw = readFileSync(file, 'utf8');
  assert.match(raw, /\n  "schema"/);
  const report = JSON.parse(raw) as UsageReport;
  assert.deepEqual(report.rows, []);
  assert.equal(report.rhythm?.activeMinutes, 10);
});

test('CLI accepts empty homes and rejects invalid windows, unknown flags and unrecognized roots', t => {
  const { home } = fixture(t);
  const empty = run(home, [], { FAKE_MODE: 'empty' });
  assert.equal(empty.status, 0);
  const report = JSON.parse(empty.stdout);
  assert.deepEqual(report.rows, []);
  assert.equal(report.skipped, 0);
  assert.equal(report.rhythm, null);
  assert.equal(report.range.from, report.range.to.slice(0, 4) + '-01-01');
  const invalid = run(home, ['--dir', home]);
  assert.notEqual(invalid.status, 0);
  assert.ok(invalid.stderr.includes(home));
  for (const args of [
    ['--year', 'bad'], ['--from', '2024-04-31', '--to', '2024-06-01'],
    ['--from', '2024-06-02', '--to', '2024-06-01'], ['--invalid', secret],
  ]) {
    const result = run(home, args);
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, '');
  }
});
