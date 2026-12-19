import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import * as zlib from 'node:zlib';
import { claudeReader } from '../src/readers/claude.ts';
import { codexReader } from '../src/readers/codex.ts';
import {
  active, archived, claude, codex, conversation, count, fixture, project, read,
  record, secret, session, ts,
} from './fixtures/logs.ts';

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

test('Claude uses the last block timestamp and honors the first file across roots', async t => {
  const { home, write } = fixture(t);
  const large = JSON.stringify({ type: 'user', content: 'x'.repeat(4 * 1024 * 1024 + 71) });
  write(conversation, [
    claude('same', 1), claude('same', 23), large, claude('next'), claude('fake', 3, '<synthetic>'),
    { ...claude('missing'), cache_read_input_tokens: 1, message: { model: 'test' } },
    { ...claude('user'), type: 'user' },
  ]);
  write(conversation + '.meta.json', [claude('ignored')]);
  write('projects/z/copy.jsonl', [claude('same', 80)]);
  write('extra/' + conversation, [
    claude('same', 90), claude('next'), { ...claude('same', 12), requestId: 'different' },
  ]);
  symlinkSync(join(home, 'extra'), join(home, 'alias'));
  const { events, stats, progress } = await read(claudeReader, [home, join(home, 'extra'), join(home, 'alias')]);
  assert.deepEqual(stats, { files: 3, skipped: 0 });
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
  assert.deepEqual(events.map(e => e.ts - Date.parse(ts)), [23, 0, 12]);
  assert.deepEqual(events[0], {
    tool: 'claude', ts: Date.parse(ts) + 23, sessionKey: session, subagent: false, subagentKey: null,
  });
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
  assert.deepEqual(events.map(e => e.ts - Date.parse(ts)), [1, 2, 3]);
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
    count(90), record('r1'), record('r2', 1), count(130),
  ]);
  write(archived, [count(50), record('r1', 99)]);
  write('other/' + active, [record('r2'), record('r3')]);
  const { events, stats } = await read(codexReader, [home, join(home, 'other')]);
  assert.deepEqual(stats, { files: 3, skipped: 0 });
  assert.equal(events.length, 3);
  assert.deepEqual(events[0], {
    ts: Date.parse(ts), tool: 'codex', sessionKey: 'child', subagent: true, subagentKey: 'child',
  });
  assert.equal(events[1]!.ts, Date.parse(ts) + 1);
  assert.equal(events[2]!.sessionKey, session);
  assert.equal(events[2]!.subagentKey, null);
});

test('Codex fallback emits changed totals and resets, ignoring repeats and null info', async t => {
  const { home, write } = fixture(t);
  write(archived, [
    codex('event_msg', { type: 'token_count', info: null }),
    count(0), count(12, 1), count(12, 2), count(20, 3), count(2, 4), count(2, 5),
  ]);
  const { events, stats } = await read(codexReader, [home]);
  assert.equal(stats.skipped, 0);
  assert.deepEqual(events.map(e => e.ts - Date.parse(ts)), [1, 3, 4]);
});

test('Codex compares cumulative fields when total_tokens is absent', async t => {
  const { home, write } = fixture(t);
  const totals = (fields: object) =>
    codex('event_msg', { type: 'token_count', info: { total_token_usage: fields } });
  write(active, [
    totals({ input_tokens: 1, output_tokens: 4 }),
    totals({ output_tokens: 4, input_tokens: 1 }),
    totals({ output_tokens: 5, input_tokens: 1 }),
  ]);
  assert.equal((await read(codexReader, [home])).events.length, 2);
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

test('Codex reads a conversation it compressed where it lies, under sessions', {
  skip: typeof zstd.zstdCompressSync !== 'function',
}, async t => {
  const { home, write } = fixture(t);
  write(active + '.zst', zstd.zstdCompressSync!(Buffer.from([record('kept'), record('too')].map(r => JSON.stringify(r)).join('\n'))));
  const { events, stats } = await read(codexReader, [home]);
  assert.deepEqual(stats, { files: 1, skipped: 0 });
  assert.equal(events.length, 2);
});

test('broken or unsupported zstd counts as skipped and other files still work', async t => {
  const { home, write } = fixture(t);
  write(active, [record('good')]);
  write(archived + '.zst', Buffer.from('invalid'));
  const { events, stats } = await read(codexReader, [home]);
  assert.equal(events.length, 1);
  assert.equal(stats.skipped, 1);
});
