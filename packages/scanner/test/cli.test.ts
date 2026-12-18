import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { UsageReport } from '../src/schema.js';
import { active, claude, conversation, fixture, project, record, secret, session } from './fixtures/logs.js';

function run(home: string, ...args: string[]) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/cli.ts', ...args], {
    encoding: 'utf8',
    env: { HOME: home, USERPROFILE: home, TZ: 'America/Los_Angeles', PATH: process.env.PATH },
  });
  assert.ifError(result.error);
  for (const value of [session, secret, project]) {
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
  write('extra/' + active, [
    record('r'), record('bad-model', session), record('bad-path', join(home, project)),
    record('bad-text', 'text ' + secret),
  ]);
  write('another/' + active, [record('r2')]);
  const { status, stdout, stderr } = run(home,
    '--year', '2024', '--dir', join(home, 'extra'), '--dir', join(home, 'another'));
  assert.equal(status, 0);
  assert.ok(!(stdout + stderr).includes(home));
  const report = JSON.parse(stdout) as UsageReport;
  assert.equal(report.schema, 1);
  assert.equal(report.timezone, 'America/Los_Angeles');
  assert.deepEqual(report.range, { from: '2024-01-01', to: '2024-12-31' });
  assert.deepEqual(report.rows.map(r => [r.date, r.requests]), [['2024-06-02', 4], ['2024-06-02', 2]]);
  assert.equal(report.subagentRuns, 1);
  assert.equal(report.skipped, 4);
  assert.match(stderr, /^Claude Code +3 files, 4 responses\nCodex +2 files, 2 responses\n$/);
});

test('CLI writes pretty JSON to --out and respects both local date boundaries', t => {
  const { home, write } = fixture(t);
  const file = join(home, 'report.json');
  write('.codex/' + active, ['09T07:59:59', '09T08:00:00', '10T06:59:59', '10T07:00:00']
    .map(time => ({ ...record(time), timestamp: '2025-03-' + time + 'Z' })));
  const { stdout, status } = run(home, '--from', '2025-03-09', '--to', '2025-03-09', '--out', file, '--pretty');
  assert.equal(status, 0);
  assert.equal(stdout, '');
  const raw = readFileSync(file, 'utf8');
  assert.match(raw, /\n  "schema"/);
  assert.equal(JSON.parse(raw).rows[0].requests, 2);
});

test('CLI accepts empty homes and rejects invalid windows, unknown flags and unrecognized roots', t => {
  const { home } = fixture(t);
  const empty = run(home);
  assert.equal(empty.status, 0);
  const report = JSON.parse(empty.stdout);
  assert.deepEqual(report.rows, []);
  assert.equal(report.skipped, 0);
  assert.equal(report.range.from, report.range.to.slice(0, 4) + '-01-01');
  const invalid = run(home, '--dir', home);
  assert.notEqual(invalid.status, 0);
  assert.ok(invalid.stderr.includes(home));
  for (const args of [
    ['--year', 'bad'], ['--from', '2024-04-31', '--to', '2024-06-01'],
    ['--from', '2024-06-02', '--to', '2024-06-01'], ['--invalid', secret],
  ]) {
    const result = run(home, ...args);
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, '');
  }
});
