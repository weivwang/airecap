import assert from 'node:assert/strict';
import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { codebuddyReader, workbuddyReader } from '../src/readers/codebuddy.ts';
import { readers } from '../src/readers/index.ts';
import { buddy, claude, conversation, fixture, project, read, secret, session, ts } from './fixtures/logs.ts';

const start = Date.parse(ts);
const second = 'ffffffff-aaaa-4444-aaaa-111111111111';
const otherFile = `projects/${project}/${second}.jsonl`;

test('Buddy roots and labels are separate and follow the timing readers', t => {
  const { home } = fixture(t);
  const env = { CODEBUDDY_CONFIG_DIR: join(home, 'custom') };
  assert.deepEqual(codebuddyReader.defaultRoots({}, home), [join(home, '.codebuddy')]);
  assert.deepEqual(codebuddyReader.defaultRoots(env, home), [env.CODEBUDDY_CONFIG_DIR]);
  assert.deepEqual(workbuddyReader.defaultRoots(env, home), [join(home, '.workbuddy-ai')]);
  assert.deepEqual(readers.map(r => [r.tool, r.label]), [
    ['claude', 'Claude Code'], ['codex', 'Codex'], ['codebuddy', 'CodeBuddy'], ['workbuddy', 'WorkBuddy'],
  ]);
});

test('both readers use raw counts first, fall back per field, and never double count cached tokens', async t => {
  const { home, write } = fixture(t);
  const { rawUsage, usage } = buddy('test').providerData;
  write(conversation, [
    buddy('raw'),
    { ...buddy('usage'), providerData: { usage, model: 'invalid model' } },
    { ...buddy('mixed'), providerData: {
      model: '', rawUsage: { ...rawUsage, completion_tokens: null, prompt_cache_hit_tokens: 0 }, usage,
    } },
    { ...buddy('read-clamp'), providerData: { rawUsage: { ...rawUsage, prompt_cache_hit_tokens: 40 } } },
    { ...buddy('write-clamp'), providerData: { rawUsage: { ...rawUsage, prompt_cache_write_tokens: 99 } } },
    { ...buddy('output-only'), providerData: { rawUsage: { prompt_tokens: 0, completion_tokens: 1 }, usage } },
  ]);
  for (const reader of [codebuddyReader, workbuddyReader]) {
    const { events, stats } = await read(reader, [home]);
    assert.deepEqual(stats, { files: 1, skipped: 0 });
    assert.deepEqual(events[0], {
      tool: reader.tool, ts: start, sessionKey: session, subagent: false, subagentKey: null,
      usage: { model: 'default-model', input: 18, output: 8, cacheRead: 11, cacheWrite: 5 },
    });
    assert.deepEqual(events.slice(1).map(event => event.usage), [
      { model: 'unknown', input: 55, output: 77, cacheRead: 33, cacheWrite: 0 },
      { model: 'unknown', input: 7, output: 77, cacheRead: 22, cacheWrite: 5 },
      { model: 'unknown', input: 0, output: 8, cacheRead: 34, cacheWrite: 0 },
      { model: 'unknown', input: 0, output: 8, cacheRead: 11, cacheWrite: 23 },
      { model: 'unknown', input: 0, output: 1, cacheRead: 0, cacheWrite: 0 },
    ]);
    assert.deepEqual(events.map(({ usage }) =>
      usage!.input + usage!.output + usage!.cacheRead + usage!.cacheWrite),
    [34 + 8, 88 + 77, 34 + 77, 34 + 8, 34 + 8, 1]);
    assert.ok(!JSON.stringify(events).includes(secret));
  }
});

test('only assistant messages with usage count and only malformed records increment skipped', async t => {
  const { home, write } = fixture(t);
  const bad = (rawUsage: object) => ({ ...buddy('bad'), providerData: { rawUsage } });
  write(conversation, [
    { ...buddy('user'), role: 'user' },
    { ...buddy('snapshot'), type: 'file-history-snapshot' },
    { ...buddy('title'), type: 'ai-title', title: secret },
    claude('other-format'), { ...buddy('none'), providerData: null },
    { ...buddy('missing'), providerData: {} }, bad({ prompt_tokens: 0, completion_tokens: 0 }),
    bad({ prompt_tokens: -1 }), bad({ completion_tokens: 2.5 }),
    bad({ prompt_tokens: 8, prompt_cache_hit_tokens: -1 }),
    bad({ prompt_tokens: 8, prompt_cache_write_tokens: 1.5 }),
    JSON.stringify(buddy('infinite')).replace('"prompt_tokens":34', '"prompt_tokens":1e999'),
    '{"providerData":' + secret, { ...buddy('bad-time'), timestamp: 'invalid' }, 'not json', buddy('ok'),
  ]);
  const { events, stats } = await read(codebuddyReader, [home]);
  assert.deepEqual(stats, { files: 1, skipped: 8 });
  assert.equal(events.length, 1);
  assert.ok(!JSON.stringify(events).includes(secret));
});

test('dedupe spans files and roots, with session and timestamp as fallback', async t => {
  const { home, write } = fixture(t);
  const anonymous = { ...buddy('anon', start + 1), id: undefined };
  write(conversation, [buddy('same'), anonymous, { ...anonymous, timestamp: start + 2 }]);
  write(otherFile, [
    { ...buddy('same', start + 3), sessionId: second }, anonymous,
    { ...anonymous, id: 123, sessionId: second }, { ...buddy('file-session'), sessionId: undefined },
  ]);
  write('copy/' + conversation, [buddy('same'), anonymous]);
  const { events } = await read(codebuddyReader, [home, join(home, 'copy')]);
  assert.deepEqual(events.map(e => [e.sessionKey, e.ts - start]), [
    [session, 0], [session, 1], [session, 2], [second, 1], [second + '.jsonl', 0],
  ]);
});

test('only direct project JSONL files in the time window count', async t => {
  const { home, write } = fixture(t);
  write(conversation, [
    buddy('before', start - 1), buddy('first'), buddy('last', start + 1), buddy('after', start + 2),
  ]);
  write(conversation.replace('.jsonl', '.file-rollback.ndjson'), [buddy('rollback')]);
  write(`projects/${session}.jsonl`, [buddy('shallow')]);
  write(`projects/${project}/nested/${session}.jsonl`, [buddy('nested')]);
  utimesSync(write(otherFile, ['{"providerData":']), 1, 1);
  const { events, stats } = await read(workbuddyReader, [home], start, start + 2);
  assert.deepEqual(events.map(event => event.ts), [start, start + 1]);
  assert.deepEqual(stats, { files: 1, skipped: 0 });
});
