// Where a thing is written in a YAML file: its line, from its path.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linesOf, placeOf } from '../src/lines.ts';

const TEXT = [
  'name: CreateBoard', // 1
  'description: A member makes a board.', // 2
  'ReqPre:', // 3
  '  - The requester is signed in', // 4
  '  - (x) it has a name: "!isBlank(input.name)"', // 5
  '  - name: named', // 6
  '    description: It is named.', // 7
  'examples:', // 8
  '  - when: one', // 9
  '    and:', // 10
  '      - it is answered', // 11
  '      - (x) it is kept: "true"', // 12
  '  - when: two', // 13
].join('\n');

test('a path leads to the line where what it names starts: a key, an item of a list, an item of an item', () => {
  const lines = linesOf(TEXT);
  const cases: [(string | number)[], number | undefined][] = [
    [['name'], 1],
    [['ReqPre'], 4],
    [['ReqPre', 0], 4],
    [['ReqPre', 1], 5],
    [['ReqPre', 2], 6],
    [['ReqPre', 2, 'description'], 7],
    [['examples', 0], 9],
    [['examples', 1], 13],
    [['examples', 0, 'and', 0], 11],
    [['examples', 0, 'and', 1], 12],
    [['examples', 0, 'when'], 9],
  ];
  for (const [path, line] of cases) assert.equal(lines(...path), line, path.join('.'));
});

test('a path that leads nowhere has no line, and neither has a text that does not parse', () => {
  const lines = linesOf(TEXT);
  for (const path of [['missing'], ['ReqPre', 9], ['name', 'deeper'], ['examples', 0, 'and', 5], ['examples', 'x']]) assert.equal(lines(...path), undefined, path.join('.'));
  for (const text of ['name: [\n', 'a: b: c\n', '- x\n  y: [', '']) assert.equal(linesOf(text)('name'), undefined, text);
});

test('where a thing is written is its file and its line, or its file alone', () => {
  assert.equal(placeOf('boards/conditions.yml', linesOf(TEXT))('ReqPre', 1), 'boards/conditions.yml:5');
  assert.equal(placeOf('boards/conditions.yml', linesOf(TEXT))('missing'), 'boards/conditions.yml');
  assert.equal(placeOf('system.yml')(0), 'system.yml');
});
