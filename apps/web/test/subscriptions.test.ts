import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanSubscriptions, SUBSCRIPTIONS, subscriptionsOf } from '../lib/subscriptions.ts';

test('cleanSubscriptions: only ids on the list, once each, in the list\'s order', () => {
  assert.deepEqual(cleanSubscriptions(['kimi', 'claude', 'kimi', '<script>', 'Claude']), ['claude', 'kimi']);
  assert.deepEqual(cleanSubscriptions([]), []);
});

test('cleanSubscriptions: anything but a list of strings is refused', () => {
  for (const value of ['claude', null, undefined, { 0: 'claude' }, ['claude', 1]]) assert.equal(cleanSubscriptions(value), null);
});

test('subscriptionsOf: names and colours for the ids, unknown ids dropped', () => {
  assert.deepEqual(subscriptionsOf(['doubao', 'nope']).map((s) => s.name), ['豆包']);
});

test('the list has no duplicate id or name', () => {
  assert.equal(new Set(SUBSCRIPTIONS.map((s) => s.id)).size, SUBSCRIPTIONS.length);
  assert.equal(new Set(SUBSCRIPTIONS.map((s) => s.name)).size, SUBSCRIPTIONS.length);
});
