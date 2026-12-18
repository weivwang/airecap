import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_REPORT_BYTES, parseReport } from '../src/validate.ts';
import { example } from './fixtures/report.ts';

const sentinel = 'PRIVATE INPUT MUST NEVER BE PRINTED';

function reject(input: unknown, path: string) {
  const result = parseReport(input);
  assert.equal(result.ok, false);
  assert.ok(result.error.includes(path), result.error);
  assert.ok(!result.error.includes(sentinel));
  return result.error;
}

function assertCopied(actual: unknown, original: unknown) {
  if (!original || typeof original !== 'object') return;
  assert.notEqual(actual, original);
  for (const [key, value] of Object.entries(original)) {
    assertCopied((actual as Record<string, unknown>)[key], value);
  }
}

test('a full leap-year report round-trips without sharing any objects or arrays', () => {
  assert.equal(MAX_REPORT_BYTES, 1_000_000);
  const report = example();
  const result = parseReport(report);
  assert.ok(result.ok);
  assert.deepEqual(result.report, report);
  assertCopied(result.report, report);
  report.rhythm!.longestSession = null;
  report.rhythm!.peakParallel = null;
  assert.deepEqual(parseReport(report), { ok: true, report });
  report.rhythm = null;
  report.rows = [];
  report.sessions = [];
  report.unpricedModels = [];
  assert.deepEqual(parseReport(report), { ok: true, report });
});

test('sorts rows, sessions and unique model ids without mutating the input', () => {
  const report = example();
  const row = report.rows[0]!;
  report.rows = [
    { ...row, date: '2024-12-31' }, { ...row, tool: 'kimi' }, row, { ...row, model: 'a' },
  ];
  report.sessions.push({ tool: 'claude', sessions: 0 });
  report.unpricedModels = ['z', 'a', 'a', 'b'];
  const saved = structuredClone(report);
  const result = parseReport(report);
  assert.ok(result.ok);
  assert.deepEqual(result.report.rows, [report.rows[3], report.rows[2], report.rows[1], report.rows[0]]);
  assert.deepEqual(result.report.sessions, [report.sessions[1], report.sessions[0]]);
  assert.deepEqual(result.report.unpricedModels, ['a', 'b', 'z']);
  assert.deepEqual(report, saved);
});

function at(root: unknown, path: string) {
  let cur = root as Record<string, unknown>;
  for (const part of path.split(/[.\[\]]/).filter(Boolean)) cur = cur[part] as Record<string, unknown>;
  return cur;
}

function replaced(path: string, value: unknown) {
  if (!path) return value;
  const report = example();
  const parts = path.split(/[.\[\]]/).filter(Boolean);
  const key = parts.pop()!;
  at(report, parts.join('.'))[key] = value;
  return report;
}

const levels = ['', 'range', 'rows[0]', 'sessions[0]', 'rhythm', 'rhythm.longestSession', 'rhythm.peakParallel'];
for (const path of levels) {
  test('exact own fields required at ' + (path || 'report'), () => {
    const prefix = path ? path + '.' : '';
    for (const field of Object.keys(at(example(), path))) {
      const report = example();
      delete at(report, path)[field];
      reject(report, prefix + field);
    }
    for (const key of ['prompt', 'constructor', '__proto__', sentinel, 'a'.repeat(41)]) {
      const report = example();
      Object.defineProperty(at(report, path), key, { value: sentinel, enumerable: true });
      const message = reject(report, path);
      assert.equal(message, ['prompt', 'constructor'].includes(key)
        ? 'unknown field ' + prefix + key : 'unknown field at ' + (path || 'report'));
    }
    for (const item of [[], true, sentinel, 2, Object.create(at(example(), path))]) {
      reject(replaced(path, item), path || 'report');
    }
  });
}

const badDates = ['2024-02-30', '2023-02-29', '2024-13-01', '2024-1-02', '2024-01-01T12:00Z', sentinel, null];
const badIds = ['_invalid', '/absolute', 'bad id', 'x'.repeat(81), '', sentinel, 1, null];
const invalid: [string, unknown[]][] = [
  ['schema', [0, 2, '1', null, sentinel]],
  ['generatedAt', [null, 100, sentinel, '2024-01-01' + ' '.repeat(31)]],
  ['timezone', [null, 42, sentinel, 'I'.repeat(65), 'Invalid/Zone']],
  ['range.from', badDates], ['range.to', badDates],
  ['rows', [null, {}, sentinel, new Array(20_001), new Array(1_000_000)]],
  ['rows[0].date', [...badDates, '2023-12-31', '2025-01-01']],
  ['rows[0].tool', badIds], ['rows[0].model', badIds],
  ['rows[0].cost', [-0.01, 1e9 + 1, NaN, Infinity, '1', sentinel, null]],
  ['sessions', [null, {}, sentinel, new Array(101)]],
  ['sessions[0].tool', badIds],
  ['unpricedModels', [null, {}, sentinel, Array(501).fill('m')]],
  ['unpricedModels[0]', badIds],
  ['rhythm.heat', [null, {}, sentinel, Array(6), Array(8)]],
  ['rhythm.heat[1]', [null, {}, sentinel, Array(23), Array(25)]],
  ['rhythm.longestSession.date', badDates], ['rhythm.peakParallel.date', badDates],
];

const bounds: Record<string, number> = {
  'rows[0].input': 1e15, 'rows[0].output': 1e15, 'rows[0].cacheRead': 1e15, 'rows[0].cacheWrite': 1e15,
  'sessions[0].sessions': 1e7, 'rhythm.heat[3][4]': 1e9,
  'rhythm.activeMinutes': 527040, 'rhythm.subagentRuns': 1e9, 'rhythm.lateNights': 366,
  'rhythm.longestSession.minutes': 527040, 'rhythm.peakParallel.sessions': 1e7, skipped: 1e12,
};

for (const [path, max] of Object.entries(bounds)) {
  invalid.push([path, [-1, 1.5, max + 1, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN, '1', null, sentinel]]);
}
for (const [path, cases] of invalid) {
  test('rejects invalid ' + path, () => {
    for (const item of cases) reject(replaced(path, item), path);
  });
}

test('range counts both endpoints and rejects reversed or overlong spans', () => {
  reject(replaced('range.from', '2025-01-01'), 'range');
  reject(replaced('range.to', '2025-01-01'), 'range');
});

test('rejects duplicate rows and tools, and stops at the first bad field', () => {
  const report = example();
  report.rows.push({ ...report.rows[0]!, cost: 4 });
  report.sessions.push({ ...report.sessions[0]!, sessions: 1 });
  reject(report, 'rows[1]');
  report.rows.pop();
  reject(report, 'sessions[1].tool');
  report.rows[0]!.model = sentinel;
  assert.equal(reject(report, 'rows[0].model'), 'rows[0].model is not a valid id');
});

test('hostile objects cannot inject native exception text or inherited keys', () => {
  const report = example();
  Object.defineProperty(report, 'timezone', { get() { throw new Error(sentinel); } });
  reject(report, 'report');
  reject(JSON.parse('{"__proto__":{"schema":1}}'), 'unknown field at report');
  reject(null, 'report');
});
