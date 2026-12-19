import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/**
 * Link previews are drawn in a font that holds ASCII, a little punctuation and GB2312 level 1
 * (scripts/subset-font.py). A character outside it would render as an empty box, so the copy
 * that can reach a preview (persona titles and the preview's own labels) is checked against it.
 */
const PUNCTUATION = '·，。？！：；、（）《》“”‘’—…￥×％';

function commonHanzi(): Set<string> {
  const decoder = new TextDecoder('gb2312', { fatal: true });
  const set = new Set<string>();
  for (let hi = 0xb0; hi < 0xd8; hi++) {
    // The standard leaves the last five cells of row 0xD7 empty; Node's decoder fills them from GBK.
    for (let lo = 0xa1; lo < (hi === 0xd7 ? 0xfa : 0xff); lo++) {
      try {
        set.add(decoder.decode(Uint8Array.of(hi, lo)));
      } catch {
        // Unassigned code point.
      }
    }
  }
  return set;
}

test('every character a link preview can draw is in the bundled font', () => {
  const hanzi = commonHanzi();
  assert.equal(hanzi.size, 3755);
  const drawable = (c: string) => c.charCodeAt(0) < 0x7f || PUNCTUATION.includes(c) || hanzi.has(c);

  const titles = [...readFileSync(new URL('../../../packages/insights/src/persona.ts', import.meta.url), 'utf8').matchAll(/title: \{ zh: '([^']+)'/g)].map((m) => m[1]!);
  assert.ok(titles.length >= 8);
  // String literals and JSX text of the preview module and the routes that feed it.
  const sources = ['../lib/og.tsx', '../app/r/[id]/og/route.tsx', '../app/pk/[a]/[b]/og/route.tsx']
    .map((file) => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''));

  for (const text of [...titles, ...sources]) {
    const missing = [...new Set([...text].filter((c) => !/\s/.test(c) && !drawable(c)))];
    assert.deepEqual(missing, [], `not in the preview font: ${missing.join(' ')}`);
  }
});
