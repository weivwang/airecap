import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import * as zlib from 'node:zlib';
import { claudeReader } from '../src/readers/claude.js';
import { codexReader } from '../src/readers/codex.js';
import {
  active, archived, claude, codex, conversation, count, fixture, project, read,
  record, secret, session, settings, ts,
} from './fixtures/logs.js';

const zstd = zlib as typeof zlib & {
  zstdCompressSync?: (data: Buffer) => Buffer;
};

test('default homes include overrides, conventional paths and real, distinct Claude siblings', t => {
  const { home } = fixture(t);
  const dir = (name: string) => join(home, name);
  mkdirSync(dir('.claude-work/projects'), { recursive: true });
  mkdirSync(dir('.claude-empty'));
  symlinkSync(dir('.claude-work'), dir('alias'));
  assert.deepEqual(claudeReader.defaultRoots({
    CLAUDE_CONFIG_DIR: `${dir('first')}, ${dir('second')},${dir('first')}`,
  }, home), [dir('first'), dir('second'), dir('.claude'), dir('.config/claude'), dir('.claude-work')]);
  assert.deepEqual(codexReader.defaultRoots({ CODEX_HOME: dir('third') }, home),
    [dir('third'), dir('.codex')]);
  assert.equal(claudeReader.defaultRoots({ CLAUDE_CONFIG_DIR: dir('alias') }, home).length, 3);
});

test('Claude collapses content blocks, splits cache writes, and honors first file across roots', async t => {
  const { home, write } = fixture(t);
  const last = claude('same', 23);
  const zero = claude('empty');
  const large = JSON.stringify({ type: 'user', content: 'x'.repeat(4 * 1024 * 1024 + 71) });
  write(conversation, [
    claude('same', 1),
    { ...last, message: { ...last.message, usage: { ...last.message.usage,
      cache_creation: { ephemeral_5m_input_tokens: 4, ephemeral_1h_input_tokens: 7 },
    } } },
    large, claude('next'), claude('fake', 3, '<synthetic>'),
    { ...zero, message: { ...zero.message, usage: { cache_read_input_tokens: 0 } } },
    { ...claude('user'), type: 'user' },
  ]);
  write(conversation + '.meta.json', [claude('ignored')]);
  write('projects/z/copy.jsonl', [claude('same', 80)]);
  write('extra/' + conversation, [claude('same', 90), { ...claude('same', 12), requestId: 'different' }]);
  symlinkSync(join(home, 'extra'), join(home, 'alias'));
  const { events, stats, progress } = await read(claudeReader, [home, join(home, 'extra'), join(home, 'alias')]);
  assert.deepEqual(stats, { files: 3, skipped: 0 });
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
  assert.deepEqual(events.map(e => e.output), [23, 2, 12]);
  assert.deepEqual(events[0], {
    tool: 'claude-code', ts: Date.parse(ts), sessionKey: session, model: 'claude-test',
    subagent: false, subagentKey: null, tier: 'fast',
    input: 3, cacheRead: 4, cacheWrite: 4, cacheWrite1h: 7, output: 23,
  });
  assert.equal(events[1]!.cacheWrite, 11);
  assert.equal(events[1]!.cacheWrite1h, 0);
});

test('Claude handles sidechains, nested agent paths, and missing ids', async t => {
  const { home, write } = fixture(t);
  const base = `projects/${project}/${session}/subagents/`;
  const path = write(base + 'workflows/flow/agent-a.jsonl', [claude('agent'), claude('agent2')]);
  write(conversation, [
    { ...claude('side'), isSidechain: true, agentId: 'nested' },
    { ...claude('orphan'), isSidechain: true },
    claude(undefined), claude(undefined), { ...claude('a'), requestId: undefined },
  ]);
  write('projects/second.jsonl', [{ ...claude('a'), requestId: undefined }]);
  const { events } = await read(claudeReader, [home]);
  assert.equal(events.length, 8);
  assert.deepEqual(events.filter(e => e.subagent).map(e => e.subagentKey), ['nested', null, path, path]);
  assert.ok(events.every(e => e.sessionKey === session));
});

test('a late marker recovers a discarded prefix, including on an unterminated last line', async t => {
  const { home, write } = fixture(t);
  const large = 'a'.repeat(6 * 1024 * 1024);
  write(conversation, [
    { type: 'user', content: large },
    { content: large, ...claude('first', 1) },
    claude('short', 2),
    { content: large, ...claude('last', 3) },
  ]);
  const { events, stats } = await read(claudeReader, [home]);
  assert.equal(stats.skipped, 0);
  assert.deepEqual(events.map(e => e.output), [1, 2, 3]);
});

test('split markers, CRLF, bad matching lines, final partial line and mtime bounds', async t => {
  const { home, write } = fixture(t);
  const line = JSON.stringify(claude('first'));
  const padding = ' '.repeat(1024 * 1024 - line.indexOf('"cache_read_input_tokens"') - 6);
  const malformed = '{"cache_read_input_tokens":' + secret;
  write(conversation, [
    padding + line + '\r', malformed, { ...claude('broken'), timestamp: 'invalid' },
    { ...claude('limit'), timestamp: new Date(Date.parse(ts) + 1).toISOString() }, claude('last'),
  ]);
  for (const path of ['projects/stale.jsonl', archived + '.zst']) {
    utimesSync(write(path, [malformed]), 1, 1);
  }
  const start = Date.parse(ts);
  const { events, stats } = await read(claudeReader, [home], start, start + 1);
  assert.equal(events.length, 2);
  assert.deepEqual(stats, { files: 1, skipped: 2 });
  assert.deepEqual((await read(codexReader, [home], start)).stats, { files: 0, skipped: 0 });
});

test('Codex prefers records over estimates even when a later record is a duplicate', async t => {
  const { home, write } = fixture(t);
  write(active, [
    codex('session_meta', { id: 'child', source: { subagent: {} } }),
    count(90, 20, 1), settings('priority'), record('r1'), settings('default'), record('r2'),
    count(130, 30, 10),
  ]);
  write(archived, [count(50, 0, 2), record('r1', 'duplicate')]);
  write('other/' + active, [record('r2'), record('r3')]);
  const { events, stats } = await read(codexReader, [home, join(home, 'other')]);
  assert.deepEqual(stats, { files: 3, skipped: 0 });
  assert.equal(events.length, 3);
  assert.deepEqual(events[0], {
    ts: Date.parse(ts), tool: 'codex', model: 'gpt-test', sessionKey: 'child',
    subagent: true, subagentKey: 'child', tier: 'fast',
    input: 20, cacheRead: 15, cacheWrite: 5, cacheWrite1h: 0, output: 10,
  });
  assert.equal(events[1]!.tier, 'standard');
  assert.equal(events[2]!.sessionKey, session);
  assert.equal(events[2]!.subagentKey, null);
});

test('Codex differences raw counters before normalization, skips repeats, and detects partial resets', async t => {
  const { home, write } = fixture(t);
  write(archived, [
    codex('event_msg', { type: 'token_count', info: null }),
    count(12, 4, 1), count(12, 4, 1), settings('priority'), count(20, 7, 4),
    codex('turn_context', { model: 'after-context' }),
    count(25, 5, 10, { input_tokens: 7, cached_input_tokens: 3, cache_write_input_tokens: 1, output_tokens: 2 }),
    count(27, 9, 11),
  ]);
  const { events, stats } = await read(codexReader, [home]);
  assert.equal(stats.skipped, 0);
  assert.deepEqual(events.map(e => [e.model, e.tier, e.input, e.cacheRead, e.cacheWrite, e.output]), [
    ['unknown', 'standard', 8, 4, 0, 1],
    ['from-settings', 'fast', 5, 3, 0, 3],
    ['after-context', 'fast', 3, 3, 1, 2],
    ['after-context', 'fast', 0, 4, 0, 1],
  ]);
});

test('Codex reads zstd through the JSONL splitter', {
  skip: typeof zstd.zstdCompressSync !== 'function',
}, async t => {
  const { home, write } = fixture(t);
  const data = [record('first'), { content: 'x'.repeat(3 * 1024 * 1024) }, record('last')];
  write(archived + '.zst', zstd.zstdCompressSync!(Buffer.from(data.map(r => JSON.stringify(r)).join('\n'))));
  const { events, stats } = await read(codexReader, [home]);
  assert.deepEqual(stats, { files: 1, skipped: 0 });
  assert.deepEqual(events.map(e => e.sessionKey), [session, session]);
});

test('broken or unsupported zstd counts as skipped and other files still work', async t => {
  const { home, write } = fixture(t);
  write(active, [record('good')]);
  write(archived + '.zst', Buffer.from('invalid'));
  const { events, stats } = await read(codexReader, [home]);
  assert.equal(events.length, 1);
  assert.equal(stats.skipped, 1);
});
