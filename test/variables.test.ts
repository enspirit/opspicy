// A state variable as a link names it: the forms it is written in, what is wrong with one that
// is none, and which covers which. A table of cases, no server.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from '@enspirit/elo';
import { covers, itemsNamed, narrowed, refOf, refText, shown, unparsed, valueText } from '../src/variables.ts';
import type { Ref } from '../src/variables.ts';

const variables = { state: [{ name: 'boards', item: { name: 'board', key: ['id'] } }, { name: 'shares', item: { name: 'share', key: ['board', 'member'] } }, { name: 'me' }] };
const ref = (text: string): Ref => refOf(text, variables);

test('a state variable is named whole, by every item, by one item of a key, or by one attribute of those', () => {
  const cases: [string, Ref][] = [
    ['boards', { variable: 'boards', of: 'whole' }],
    ['boards(*)', { variable: 'boards', of: 'every' }],
    [' boards( * ).count ', { variable: 'boards', of: 'every', attribute: 'count' }],
    ['board(input.id)', { variable: 'boards', of: 'item', key: ['input.id'] }],
    ['board( output.id ).name', { variable: 'boards', of: 'item', key: ['output.id'], attribute: 'name' }],
    ["share(input.board, 'ann').since", { variable: 'shares', of: 'item', key: ['input.board', "'ann'"], attribute: 'since' }],
    ['board(first(input.ids) + 1)', { variable: 'boards', of: 'item', key: ['(first(input.ids) + 1)'] }],
    ['me', { variable: 'me', of: 'whole' }],
    ['me.language', { variable: 'me', of: 'whole', attribute: 'language' }],
  ];
  for (const [text, found] of cases) assert.deepEqual(ref(text), found, text);
});

test('it is written again as it reads, an item by the name of its item', () => {
  for (const text of ['boards', 'boards(*)', 'boards(*).count', 'board(input.id)', 'board(output.id).name', "share(input.board, 'ann').since", 'me', 'me.language']) assert.equal(shown(ref(text), variables), text);
  // By the name of its variable, it is one text for one thing, whatever the suite calls an item.
  assert.equal(refText(ref('board(input.id).name')), 'boards(input.id).name');
  assert.equal(shown(ref('board(input.id)'), variables, ['7']), 'board(7)');
});

test('what names no state variable is told, with what would', () => {
  const cases: [string, RegExp][] = [
    ['cards', /"cards": "cards" is not a state variable of state\.yml, nor the item of one/],
    ['', /"" names no state variable: as in "boards", "boards\(\*\)", "boards\(\*\)\.count", "board\(input\.id\)" or "board\(input\.id\)\.name"/],
    ['board', /"board": "board" is one item of boards, known by its id: "board\(id\)"/],
    ['board(*)', /"board\(\*\)": every item of boards is "boards\(\*\)"/],
    ['boards(1)', /"boards\(1\)": one item of boards is "board\(id\)", and every item "boards\(\*\)"/],
    ['boards.name', /"boards\.name": boards is a collection, and an attribute is one of its items': "boards\(\*\)\.name", or "board\(…\)\.name"/],
    ['board()', /"board\(\)": a board is known by its id/],
    ['share(1)', /"share\(1\)": a share is known by its board, member/],
    ['me(*)', /"me\(\*\)": me is no collection: state\.yml says no item of it/],
    ['me(1)', /"me\(1\)": me is no collection/],
    ['board(input.id', /names no state variable/],
    ['board(input.)', /"board\(input\.\)": /],
    ['board(b ~> b.id)', /"board\(b ~> b\.id\)": a key is said with names, members, calls and plain values/],
  ];
  for (const [text, told] of cases) assert.throws(() => ref(text), told, text);
});

test('a reference covers what it names: every item covers each, an item its attributes, and the collection nothing of what an item is', () => {
  const wider: [string, string[]][] = [
    ['boards(*)', ['boards(*)', 'boards(*).name', 'boards(*).count', 'board(input.id)', 'board(input.id).name', 'board(input.id).count', 'board(output.id)', 'board(output.id).name']],
    ['boards(*).name', ['boards(*).name', 'board(input.id).name', 'board(output.id).name']],
    ['board(input.id)', ['board(input.id)', 'board(input.id).name', 'board(input.id).count']],
    ['board(input.id).name', ['board(input.id).name']],
    ['boards', ['boards']],
    ['me', ['me', 'me.language', 'me.name']],
    ['me.language', ['me.language']],
  ];
  const all = ['boards', 'boards(*)', 'boards(*).name', 'boards(*).count', 'board(input.id)', 'board(input.id).name', 'board(input.id).count', 'board(output.id)', 'board(output.id).name', 'me', 'me.language', 'me.name', 'share(1, 2)'];
  for (const [wide, covered] of wider) assert.deepEqual(all.filter((narrow) => covers(ref(wide), ref(narrow))), covered, wide);
});

test('a list names each variable once, by the widest it has, in the order of the state', () => {
  const kept = (...texts: string[]): string[] => narrowed(texts.map(ref), variables).map((one) => shown(one, variables));
  assert.deepEqual(kept('me.language', 'board(input.id).name', 'boards', 'board(input.id)', 'board(input.id)', 'boards(*).count', 'board(output.id).count', 'me'), ['boards', 'boards(*).count', 'board(input.id)', 'me']);
  assert.deepEqual(kept('board(input.id)', 'boards(*)', 'share(1, 2).since'), ['boards(*)', 'share(1, 2).since']);
});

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
  assert.deepEqual([valueText(7), valueText('ann'), valueText("it's"), valueText(null), valueText(true)], ['7', "'ann'", "'it\\'s'", 'null', 'true']);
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
