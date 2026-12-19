import assert from 'node:assert/strict';
import { test } from 'node:test';
import { personaKinds } from '../../../packages/insights/src/persona.ts';
import { ems, PERSONA_LINE, twoLines } from '../lib/typeset.ts';

test('twoLines: whole when it fits, else broken near the middle', () => {
  assert.deepEqual(twoLines('不长。', 14, 350), ['不长。']);
  // After the comma nearest the middle, never inside a clause.
  assert.deepEqual(twoLines('半夜带着一队人赶工，只认一个模型，烧得比谁都猛，谁劝都不听。', 14, 350), ['半夜带着一队人赶工，只认一个模型，', '烧得比谁都猛，谁劝都不听。']);
  // Latin has no such comma: it breaks at a space.
  assert.deepEqual(twoLines('one two three four five six seven eight nine ten eleven twelve thirteen', 14, 350), ['one two three four five six seven', 'eight nine ten eleven twelve thirteen']);
});

test('every persona line fits the card in two lines, in both languages', () => {
  for (const locale of ['zh', 'en'] as const) {
    const kinds = personaKinds(locale);
    assert.equal(kinds.length, 16);
    for (const kind of kinds) {
      const parts = twoLines(kind.line, PERSONA_LINE.size, PERSONA_LINE.room);
      assert.ok(parts.length <= 2, `${kind.code} ${locale}`);
      for (const part of parts) assert.ok(ems(part) * PERSONA_LINE.size <= PERSONA_LINE.room, `${kind.code} ${locale}: ${part}`);
    }
  }
});
