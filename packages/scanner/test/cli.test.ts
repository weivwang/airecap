import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { text } from 'node:stream/consumers';
import { existsSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import type { UsageReport } from '../src/schema.ts';
import { parseReport } from '../src/validate.ts';
import { localSite, bridge, preload } from './fixtures/server.ts';
import { active, buddy, claude, conversation, fixture, project, record, secret, session } from './fixtures/logs.ts';

const bin = fileURLToPath(new URL('./fixtures/ccusage/fake.mjs', import.meta.url));

async function run(home: string, args: string[] = [], env: NodeJS.ProcessEnv = {}) {
  const child = spawn(process.execPath, ['--import', 'tsx', ...preload(), 'src/cli.ts', ...args], {
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: {
      HOME: home, USERPROFILE: home, TZ: 'America/Los_Angeles', PATH: process.env.PATH,
      AI_WRAPPED_CCUSAGE_BIN: bin, ...env,
    },
  });
  bridge(child);
  const [[status], stdout, stderr] = await Promise.all([
    once(child, 'close'), text(child.stdout!), text(child.stderr!),
  ]);
  for (const value of [session, secret, project, 'private-session-period']) {
    assert.ok(!stdout.includes(value) && !stderr.includes(value));
  }
  return { status, stdout, stderr };
}

test('CLI combines default homes and --dir without disclosing log contents or paths', async t => {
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
  const { status, stdout, stderr } = await run(home, [
    '--json', '--year', '2024', '--dir', join(home, 'extra'), '--dir', join(home, 'another'),
  ], { EXPECT_ROOTS: [join(home, '.claude'), join(home, 'extra')].join(',') });
  assert.equal(status, 0);
  assert.ok(!(stdout + stderr).includes(home));
  const report = JSON.parse(stdout) as UsageReport;
  assert.deepEqual(parseReport(report), { ok: true, report });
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
  assert.equal(stderr, 'Claude Code  3 files, 4 responses\nCodex  2 files, 2 responses\n' +
    // CodeBuddy and WorkBuddy are not installed in this fixture, so they have no line.
    'Usage  1 tools, 1 days\n');
});

test('CLI merges local Buddy homes into a valid report and counts both tools in rhythm', async t => {
  const { home, write } = fixture(t);
  const day = Date.parse('2024-06-04T11:00:00Z');
  write('.codebuddy/' + conversation, [
    { type: 'ai-title', title: secret }, buddy('one', day), buddy('two', day + 60_000),
  ]);
  const work = buddy('one', day);
  write('.workbuddy-ai/' + conversation, [
    { ...work, providerData: { ...work.providerData, model: 'invalid ' + secret } },
  ]);
  const args = ['--year', '2024'];
  const result = await run(home, [...args, '--json']);
  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout) as UsageReport;
  assert.deepEqual(parseReport(report), { ok: true, report });
  assert.deepEqual(report.rows.slice(1), [
    { date: '2024-06-04', tool: 'codebuddy', model: 'default-model', input: 36, output: 16,
      cacheRead: 22, cacheWrite: 10, cost: 0 },
    { date: '2024-06-04', tool: 'workbuddy', model: 'unknown', input: 18, output: 8,
      cacheRead: 11, cacheWrite: 5, cost: 0 },
  ]);
  assert.deepEqual(report.sessions, [
    { tool: 'codebuddy', sessions: 1 }, { tool: 'kimi', sessions: 1 }, { tool: 'workbuddy', sessions: 1 },
  ]);
  assert.deepEqual(report.unpricedModels, ['default-model', 'k3', 'unknown']);
  assert.equal(report.rhythm?.heat[1]![4], 3);
  assert.equal(report.rhythm?.peakParallel?.sessions, 2);
  assert.equal(report.rhythm?.lateNights, 1);
  assert.equal(report.skipped, 0);
  assert.match(result.stderr, /CodeBuddy  1 files, 2 responses\nWorkBuddy  1 files, 1 responses\nUsage  3 tools, 2 days/);
  const preview = await run(home, args);
  assert.equal(preview.status, 0);
  assert.match(preview.stderr, /daily usage for 3 tools over 2 days, plus when you were active/);
});

test('CLI routes projects by format and sends only the Claude root to ccusage', async t => {
  const { home, write } = fixture(t);
  write('ordinary/' + conversation, [claude('a')]);
  write('custom/' + conversation, [{ type: 'ai-title', title: secret }, buddy('b')]);
  write('WorkBuddy/' + conversation, [buddy('b')]);
  const dirs = ['ordinary', 'custom', 'WorkBuddy'].flatMap(name => ['--dir', join(home, name)]);
  const result = await run(home, ['--json', '--year', '2024', ...dirs], {
    EXPECT_ROOTS: join(home, 'ordinary'), FAKE_MODE: 'empty',
  });
  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout) as UsageReport;
  assert.equal(parseReport(report).ok, true);
  assert.deepEqual(report.rows.map(row => row.tool), ['codebuddy', 'workbuddy']);
  assert.equal(report.rhythm?.heat.flat().reduce((sum, n) => sum + n), 3);
  for (const name of ['Claude Code', 'CodeBuddy', 'WorkBuddy']) {
    assert.ok(result.stderr.includes(name + '  1 files, 1 responses'));
  }
});

test('CLI keeps Buddy response timing when ccusage supplies its usage and sessions', async t => {
  const { home, write } = fixture(t);
  const root = join(home, 'cfg');
  write('cfg/' + conversation, [buddy('one'), { ...buddy('two'), sessionId: 'second' }]);
  const result = await run(home, ['--json', '--year', '2024'], {
    CODEBUDDY_CONFIG_DIR: root, FAKE_MODE: 'codebuddy',
  });
  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout) as UsageReport;
  assert.equal(parseReport(report).ok, true);
  assert.deepEqual(report.rows, [{
    date: '2024-06-02', tool: 'codebuddy', model: 'priced', input: 42, output: 3,
    cacheRead: 0, cacheWrite: 1, cost: 1.5,
  }]);
  assert.deepEqual(report.sessions, [{ tool: 'codebuddy', sessions: 1 }]);
  assert.deepEqual(report.unpricedModels, []);
  assert.equal(report.rhythm?.heat[6]![22], 2);
  assert.equal(report.rhythm?.peakParallel?.sessions, 2);
});

test('a symlink to the configured WorkBuddy home cannot count as a separate CodeBuddy scan', async t => {
  const { home, write } = fixture(t);
  write('storage/' + conversation, [buddy('one')]);
  symlinkSync(join(home, 'storage'), join(home, '.workbuddy-ai'), 'dir');
  const result = await run(home, ['--json', '--year', '2024', '--dir', join(home, 'storage')], {
    FAKE_MODE: 'empty', EXPECT_ROOTS: '',
  });
  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout) as UsageReport;
  assert.deepEqual(report.sessions, [{ tool: 'workbuddy', sessions: 1 }]);
  assert.equal(report.rhythm?.heat.flat().reduce((sum, count) => sum + count), 1);
});

test('ccusage failures emit one safe error without writing a partial report', async t => {
  const { home, write } = fixture(t);
  write('.claude/' + conversation, [claude('first')]);
  const out = join(home, 'out.json');
  for (const [mode, code] of [['fail', '17'], ['invalid', '0']] as const) {
    const { status, stdout, stderr } = await run(home, ['--year', '2024', '--out', out], { FAKE_MODE: mode });
    assert.equal(status, 1);
    assert.equal(stdout, '');
    assert.equal(stderr, `Could not read usage (ccusage exit ${code}).\n`);
    assert.equal(existsSync(out), false);
  }
});

test('CLI writes pretty JSON to --out and respects both local date boundaries', async t => {
  const { home, write } = fixture(t);
  const file = join(home, 'report.json');
  write('.codex/' + active, ['09T07:59:59', '09T08:00:00', '10T06:59:59', '10T07:00:00']
    .map(time => ({ ...record(time), timestamp: '2025-03-' + time + 'Z' })));
  const { stdout, status } = await run(home, ['--from', '2025-03-09', '--to', '2025-03-09', '--out', file, '--pretty'], { FAKE_MODE: 'empty' });
  assert.equal(status, 0);
  assert.equal(stdout, '');
  const raw = readFileSync(file, 'utf8');
  assert.match(raw, /\n  "schema"/);
  const report = JSON.parse(raw) as UsageReport;
  assert.deepEqual(report.rows, []);
  assert.equal(report.rhythm?.activeMinutes, 10);
});

test('CLI accepts empty homes and rejects invalid windows, unknown flags and unrecognized roots', async t => {
  const { home } = fixture(t);
  const empty = await run(home, ['--json'], { FAKE_MODE: 'empty' });
  assert.equal(empty.status, 0);
  const report = JSON.parse(empty.stdout);
  assert.deepEqual(report.rows, []);
  assert.equal(report.skipped, 0);
  assert.equal(report.rhythm, null);
  assert.equal(report.range.from, report.range.to.slice(0, 4) + '-01-01');
  const invalid = await run(home, ['--dir', home]);
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /--dir/);
  assert.ok(!invalid.stderr.includes(home));
  for (const args of [
    ['--year', 'bad'], ['--from', '2024-04-31', '--to', '2024-06-01'],
    ['--from', '2024-06-02', '--to', '2024-06-01'], ['--invalid', secret],
  ]) {
    const result = await run(home, args);
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, '');
  }
});

test('CLI posts the same data as --json and prints only the report URL', async t => {
  const { home, write } = fixture(t);
  write('.claude/' + conversation, [claude('one')]);
  const { site, requests, url } = await localSite(t);
  const args = ['--year', '2024', '--yes', '--no-open', '--site', site];
  const printed = await run(home, [...args, '--json']);
  assert.equal(printed.status, 0);
  const out = join(home, 'local.json');
  const local = await run(home, [...args, '--out', out]);
  assert.equal(local.status, 0);
  assert.equal(local.stdout, '');
  assert.ok(existsSync(out));
  assert.equal(requests.length, 0);

  const uploaded = await run(home, args, { AI_WRAPPED_SITE: 'file:///unused' });
  assert.equal(uploaded.status, 0);
  assert.equal(uploaded.stdout, url + '\n');
  assert.match(uploaded.stderr, /daily usage for 1 tool over 1 day, plus when you were active\./);
  assert.match(uploaded.stderr, /Conversation text, file paths, project names and session IDs are not included\./);
  assert.equal(requests.length, 1);
  const body = JSON.parse(requests[0]!.body);
  // Separate scans have their own completion timestamps.
  assert.equal(new Date(body.generatedAt).toISOString(), body.generatedAt);
  assert.deepEqual(body, { ...JSON.parse(printed.stdout), generatedAt: body.generatedAt });
  assert.equal(parseReport(body).ok, true);
});

test('non-interactive scans require --yes and localize the manifest in locale priority order', async t => {
  const { home } = fixture(t);
  const { site, requests } = await localSite(t);
  for (const [locales, zh] of [
    [{ LANG: 'zh_CN.UTF-8' }, true],
    [{ LANG: 'zh_CN', LC_MESSAGES: 'en_US' }, false],
    [{ LANG: 'en', LC_MESSAGES: 'en', LC_ALL: 'zh_TW' }, true],
  ] as const) {
    const result = await run(home, ['--year', '2024', '--no-open'], { AI_WRAPPED_SITE: site, ...locales });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, zh ? /：1 天、1 个工具的每日用量。/ : /for 1 tool over 1 day\./);
    assert.match(result.stderr, zh ? /不包含对话内容、文件路径、项目名称或会话 ID/ : /Conversation text/);
    assert.match(result.stderr, zh ? /未发送任何数据.*--yes/ : /Nothing was sent.*--yes/);
  }
  assert.equal(requests.length, 0);
});

test('upload failure is localized and never includes the response body', async t => {
  const { home } = fixture(t);
  const { site, requests, reply } = await localSite(t);
  reply.status = 503;
  reply.body = secret;
  for (const LANG of ['en_US', 'zh_CN']) {
    const result = await run(home, ['--yes', '--no-open', '--year', '2024'], { AI_WRAPPED_SITE: site, LANG });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr.trim().split('\n').at(-1)!, LANG === 'en_US'
      ? /Could not upload \(503\).*--out report.json/ : /上传失败.*503.*--out report.json/);
  }
  assert.equal(requests.length, 2);
});

test('invalid reports and unsupported sites never upload', async t => {
  const { home } = fixture(t);
  const { site, requests } = await localSite(t);
  const result = await run(home, ['--year', '2023', '--yes', '--no-open', '--site', site]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /Internal error: report failed validation\./);
  const invalid = await run(home, ['--year', '2024', '--yes', '--no-open', '--site', 'file:///' + secret]);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /starts with http:\/\/ or https:\/\//);
  assert.equal(requests.length, 0);
});
