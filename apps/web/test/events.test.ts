import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanEvent } from '../lib/event-names';
import { cleanEvents, dayOf, lastDays, MAX_EVENTS } from '../lib/events';

test('cleanEvent: only names and details from the fixed lists', () => {
  assert.deepEqual(cleanEvent(['view', 'home']), ['view', 'home']);
  assert.deepEqual(cleanEvent(['visitor', 'zh-phone']), ['visitor', 'zh-phone']);
  assert.deepEqual(cleanEvent(['copy_command', 'ai']), ['copy_command', 'ai']);
  assert.deepEqual(cleanEvent(['share', 'save:totals']), ['share', 'save:totals']);
  assert.deepEqual(cleanEvent(['get_mine', '']), ['get_mine', '']);
  for (const bad of [['view', '/r/abc'], ['view', ''], ['visitor', 'fr-desktop'], ['share', 'save:nope'], ['share', 'save:totals:x'], ['get_mine', 'x'], ['nope', '']]) {
    assert.equal(cleanEvent(bad), null, JSON.stringify(bad));
  }
});

test('cleanEvent: a page cannot send what only the server counts', () => {
  for (const name of ['cli', 'upload', 'delete', 'board_join', 'board_leave']) assert.equal(cleanEvent([name, '']), null, name);
});

test('cleanEvent: where a visit came from is a bare host name and nothing longer', () => {
  assert.deepEqual(cleanEvent(['source', 'qr']), ['source', 'qr']);
  assert.deepEqual(cleanEvent(['source', 'news.ycombinator.com']), ['source', 'news.ycombinator.com']);
  for (const bad of ['https://x.com/someone/status/1', 'x.com/someone', 'user@example.com', 'a b', 'A.COM', '', 'a'.repeat(61)]) {
    assert.equal(cleanEvent(['source', bad]), null, bad);
  }
});

test('cleanEvent: anything that is not a pair of strings is refused', () => {
  for (const bad of [null, 'view', ['view'], ['view', 'home', 'x'], ['view', 1], [1, 'home'], { name: 'view' }]) assert.equal(cleanEvent(bad), null);
});

test('cleanEvents: a few events, all of them countable, or nothing', () => {
  assert.deepEqual(cleanEvents([['view', 'home'], ['visitor', 'en-desktop'], ['source', 'direct']]), [['view', 'home'], ['visitor', 'en-desktop'], ['source', 'direct']]);
  assert.equal(cleanEvents([['view', 'home'], ['upload', '']]), null);
  assert.equal(cleanEvents([]), null);
  assert.equal(cleanEvents(Array.from({ length: MAX_EVENTS + 1 }, () => ['view', 'home'])), null);
  assert.equal(cleanEvents({ 0: ['view', 'home'] }), null);
});

test('dayOf: a day is China\'s calendar day', () => {
  assert.equal(dayOf(new Date('2026-12-19T15:59:59Z')), '2026-12-19');
  assert.equal(dayOf(new Date('2026-12-19T16:00:00Z')), '2026-12-20');
  assert.deepEqual(lastDays(3, new Date('2026-12-31T16:30:00Z')), ['2027-01-01', '2026-12-31', '2026-12-30']);
});
