// What a value is, against a type of the suite: Elo decides, and a text is not a number.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meaningOf } from '../src/meaning.ts';

const meaning = meaningOf('Board = { id: Int, name: String, shared: Bool, weight :? Float, made :? Datetime, parent :? Int|Null, tags :? [Int], note :? . }\nBoards = [Board]\nLoose = { value: String|Int }\nTight = { value: Int|String }');
const board = { id: 1, name: 'Invoices', shared: false };

test('a value is of a type when it has what the type says, and nothing else', () => {
  for (const one of [board, { ...board, weight: 1.5, made: '2026-11-27T09:54:00Z', parent: null, tags: [1, 2], note: '12' }, { ...board, parent: 3, note: { any: ['thing'] } }]) assert.equal(meaning.misfit('Board', one), null, JSON.stringify(one));
  assert.equal(meaning.misfit('Boards', [board, board]), null);
  const cases: [unknown, RegExp][] = [
    [{ id: 1, name: 'x' }, /^\.shared: expected Bool/],
    [{ ...board, more: 1 }, /^\.more: unexpected attribute$/],
    [{ ...board, name: 3 }, /^\.name: expected String, got number$/],
    [{ ...board, id: 1.5 }, /^\.id: expected Int/],
    [{ ...board, made: 'yesterday' }, /^\.made: expected Datetime/],
    [null, /expected object/],
  ];
  for (const [value, told] of cases) assert.match(meaning.misfit('Board', value) ?? '', told, JSON.stringify(value));
});

test('a text is not a number, nor true or false, where the type says one: the member is told', () => {
  const cases: [string, unknown, string][] = [
    ['Board', { ...board, id: '1' }, '.id: expected a number, got the text "1"'],
    ['Board', { ...board, shared: 'false' }, '.shared: expected true or false, got the text "false"'],
    ['Board', { ...board, weight: '1.5' }, '.weight: expected a number, got the text "1.5"'],
    ['Board', { ...board, parent: '3' }, '.parent: expected a number, got the text "3"'],
    ['Board', { ...board, tags: [1, '2'] }, '.tags.1: expected a number, got the text "2"'],
    ['Boards', [board, { ...board, id: '2' }], '.1.id: expected a number, got the text "2"'],
    ['Tight', { value: '12' }, '.value: expected a number, got the text "12"'],
  ];
  for (const [type, value, told] of cases) assert.equal(meaning.misfit(type, value), told, JSON.stringify(value));
  assert.deepEqual([meaning.misfit('Loose', { value: '12' }), meaning.misfit('Loose', { value: 12 }), meaning.misfit('Tight', { value: 'twelve' })], [null, null, null]);
});
