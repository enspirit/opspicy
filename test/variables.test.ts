// A key as a formaldef says it, and the items it names once decided: how a key is written again,
// and which items a key names. A table of cases, no server.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from '@enspirit/elo';
import { itemsNamed, unparsed } from '../src/variables.ts';

test('a key is written again as Elo reads it, where it is made of names, members, calls and plain values', () => {
  const cases: [string, string | null][] = [['input.id', 'input.id'], ["'it''s'", null], ["'ann'", "'ann'"], ['12', '12'], ['-1', '(-1)'], ['a + b * 2', '(a + (b * 2))'], ['first(input.ids).id', 'first(input.ids).id'], ['[1, me]', '[1, me]'], ['null', 'null'], ['true', 'true'], ['x ~> x', null], ['let a = 1 in a', null], ['if a then 1 else 2', null]];
  for (const [text, found] of cases) {
    let tree;
    try {
      tree = parse(text);
    } catch {
      continue;
    }
    assert.equal(unparsed(tree), found, text);
  }
});

test('a key names one item, or one for each of those a part of it lists; nothing where a part gives nothing that names one', () => {
  const cases: [unknown[], unknown[][] | null][] = [
    [[7], [[7]]],
    [['ann'], [['ann']]],
    [[[7, 8]], [[7], [8]]],
    [[[]], []],
    [[[7, 8], 'ann'], [[7, 'ann'], [8, 'ann']]],
    [[[7, 8], ['ann', 'bob']], [[7, 'ann'], [7, 'bob'], [8, 'ann'], [8, 'bob']]],
    [[null], null],
    [[undefined], null],
    [[7, null], null],
    [[[7, null]], null],
    [[{ id: 7 }], null],
  ];
  for (const [parts, found] of cases) assert.deepEqual(itemsNamed(parts), found, JSON.stringify(parts));
});
