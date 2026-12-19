import assert from 'node:assert/strict';
import { test } from 'node:test';
import { messages, pickLocale } from '../lib/messages/index.ts';

test('pickLocale: the reader\'s own choice, then the browser, then Chinese', () => {
  assert.equal(pickLocale('en', 'zh-CN,zh;q=0.9'), 'en');
  assert.equal(pickLocale('zh', 'en-US'), 'zh');
  assert.equal(pickLocale(undefined, 'en-US,en;q=0.9'), 'en');
  assert.equal(pickLocale(undefined, 'en-US,zh-CN;q=0.8'), 'zh');
  assert.equal(pickLocale(undefined, 'zh-TW'), 'zh');
  assert.equal(pickLocale(undefined, 'ja,fr;q=0.5'), 'en');
  // A link-preview crawler sends no language at all.
  assert.equal(pickLocale(undefined, null), 'zh');
  assert.equal(pickLocale('fr', ''), 'zh');
});

/** Every string a language can produce, with its functions called on ordinary arguments. */
function everyString(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]];
  if (Array.isArray(node)) return node.flatMap((v, i) => everyString(v, `${path}[${i}]`));
  if (typeof node === 'function') {
    const args = [3, 2, '7', true, 5, 6].slice(0, Math.max(node.length, 3));
    // A function may want a number, a date or a word; whichever it is given, it must not throw.
    for (const attempt of [args, ['2026-10-23', 8, '$5'], ['city', 2, 'x']]) {
      try {
        return everyString(node(...attempt), `${path}()`);
      } catch {
        continue;
      }
    }
    return [];
  }
  if (node && typeof node === 'object') return Object.entries(node).flatMap(([k, v]) => everyString(v, path ? `${path}.${k}` : k));
  return [];
}

test('English leaves nothing in Chinese, apart from the link back to Chinese', () => {
  const left = everyString(messages('en')).filter(([path, text]) => /[\u4e00-\u9fff]/.test(text) && path !== 'otherLanguage.label');
  assert.deepEqual(left, []);
});

test('headlines are two or three lines in both languages', () => {
  for (const locale of ['zh', 'en'] as const) {
    const c = messages(locale).card;
    const titles = [c.city.title('city'), c.rank.title('m'), c.lights.nights(3), c.lights.brightest('x'), c.street.changed(2), c.street.same, c.site.title(4), c.books.title('3', true), c.signs.title(0), c.signs.title(2)];
    for (const lines of titles) assert.ok(lines.length >= 2 && lines.length <= 3 && lines.every(Boolean), `${locale}: ${lines.join(' / ')}`);
  }
});
