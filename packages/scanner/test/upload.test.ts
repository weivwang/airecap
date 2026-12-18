import assert from 'node:assert/strict';
import type { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { openInBrowser, uploadReport, UploadError } from '../src/upload.ts';
import { example } from './fixtures/report.ts';
import { localSite, testFetch } from './fixtures/server.ts';

test('upload sends the report once and accepts a same-origin 201', async t => {
  const { site, url, requests } = await localSite(t);
  const report = example();
  assert.deepEqual(await uploadReport(report, site + '/', testFetch), { id: 'test-id', url });
  assert.equal(requests.length, 1);
  const { body, ...headers } = requests[0]!;
  assert.deepEqual(headers, { method: 'POST', path: '/api/reports', contentType: 'application/json' });
  assert.deepEqual(JSON.parse(body), report);
});

test('direct uploads cannot send unlisted fields', async () => {
  let called = false;
  const report = { ...example(), prompt: 'private' };
  await assert.rejects(uploadReport(report, 'https://example.test', async () => {
    called = true;
    return new Response();
  }), { reason: 'validation' });
  assert.equal(called, false);
});

function uploadFailure(status: number | 'network') {
  return (error: unknown) => {
    assert.ok(error instanceof UploadError);
    assert.equal(error.status, status);
    assert.equal(error.message, String(status));
    return true;
  };
}

test('upload requires status 201 and a valid id and URL on the exact site origin', async t => {
  const { site, url, reply } = await localSite(t);
  for (const status of [200, 202, 400, 500]) {
    reply.status = status;
    await assert.rejects(uploadReport(example(), site, testFetch), uploadFailure(status));
  }
  reply.status = 201;
  for (const body of [
    'private response', 'null', '[]', JSON.stringify({ id: 1, url }), JSON.stringify({ id: 'a' }),
    ...['/relative', 'file:///private', 'javascript:foo', 'https://other.test/r',
      url.replace('http:', 'https:'), 'http://127.0.0.1:1/test'].map(url => JSON.stringify({ id: 'a', url })),
  ]) {
    reply.body = body;
    await assert.rejects(uploadReport(example(), site, testFetch), uploadFailure(201));
  }
});

test('a redirect never replays the report', async t => {
  const { site, requests, reply } = await localSite(t);
  const other = await localSite(t);
  reply.status = 307;
  reply.location = other.site;
  await assert.rejects(uploadReport(example(), site, testFetch), uploadFailure(307));
  assert.equal(requests.length, 1);
  assert.equal(other.requests.length, 0);
});

test('timeouts and invalid protocols give a network error without exposing text', async () => {
  let signal: AbortSignal | null | undefined;
  const timeout: typeof fetch = async (_url, options) => {
    signal = options?.signal;
    throw new DOMException('private timeout detail', 'TimeoutError');
  };
  await assert.rejects(uploadReport(example(), 'file:///private', timeout), uploadFailure('network'));
  assert.equal(signal, undefined);
  await assert.rejects(uploadReport(example(), 'https://example.test', timeout), uploadFailure('network'));
  assert.ok(signal);
});

test('browser launches detached with platform commands, ignoring sync and async failures', () => {
  const url = 'https://example.test/r/abc';
  const cases = [
    ['darwin', 'open', [url]], ['linux', 'xdg-open', [url]], ['win32', 'cmd', ['/c', 'start', '', url]],
  ] as const;
  for (const [platform, command, args] of cases) {
    let call: unknown;
    let unref = false;
    const child = Object.assign(new EventEmitter(), { unref() { unref = true; } });
    const fake = ((...params: unknown[]) => { call = params; return child; }) as unknown as typeof spawn;
    openInBrowser(url, platform, fake);
    assert.deepEqual(call, [command, args, { detached: true, stdio: 'ignore' }]);
    assert.ok(unref);
    child.emit('error', new Error('private'));
  }
  openInBrowser(url, 'linux', () => { throw new Error('private'); });
});
