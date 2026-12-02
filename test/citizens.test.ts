// The forms a citizen is written in: the long form every one has, and the short form of a sentence.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { citizenOf, sentenceOf } from '../src/citizens.ts';

test('a citizen says its name and its description, and its formaldef when its kind has one', () => {
  const problems: string[] = [];
  assert.deepEqual(citizenOf('agent', { name: ' Member ', description: ' Somebody who signed in. ', is: 'Visitor' }, problems, { also: ['is'] }), { name: 'Member', description: 'Somebody who signed in.', formaldef: undefined, raw: { name: ' Member ', description: ' Somebody who signed in. ', is: 'Visitor' } });
  assert.equal(citizenOf('function', { name: 'board(id)', description: 'The board of this number.', formaldef: ' find(boards, b ~> b.id == id) ' }, problems, { formaldef: true }).formaldef, 'find(boards, b ~> b.id == id)');
  assert.deepEqual(problems, []);
});

test('what a citizen lacks is told, and it is read as far as it goes', () => {
  const cases: [unknown, Parameters<typeof citizenOf>[3], RegExp][] = [
    ['Member', {}, /an agent says its "name", its "description", got "Member"/],
    [{ description: 'Nobody.' }, {}, /an agent says its "name"/],
    [{ name: 'Member' }, {}, /agent "Member" says its "description"/],
    [{ name: 'Member', description: 'x', formaldef: 'true' }, {}, /agent "Member": "formaldef" is not something an agent says \(name, description\)/],
    [{ name: 'Member', description: 'x', role: 'user' }, { also: ['is'] }, /agent "Member": "role" is not something an agent says \(name, description, is\)/],
    [{ name: 'Member', description: 'x' }, { formaldef: true }, /agent "Member" says its "formaldef"/],
  ];
  for (const [item, says, told] of cases) {
    const problems: string[] = [];
    citizenOf('agent', item, problems, says);
    assert.match(problems.join('\n'), told);
  }
  assert.equal(citizenOf('agent', { name: 'Member' }, []).name, 'Member');
});

test('a sentence is said alone, or in its long form, which alone says its formaldef', () => {
  assert.deepEqual(sentenceOf('ReqPre', ' it has a name '), { description: 'it has a name', long: false, raw: {} });
  const long = sentenceOf('ReqPre', { name: 'named', description: ' it has a name ', formaldef: ' !isBlank(input.name) ' });
  assert.deepEqual([long.name, long.description, long.formaldef, long.long], ['named', 'it has a name', '!isBlank(input.name)', true]);
  assert.deepEqual([sentenceOf('ReqPost', { description: 'the filter is kept reduced' }).formaldef, sentenceOf('a condition', { description: 'x', formaldef: 'true', violated: 'as visitor -> 401' }, ['violated']).raw.violated], [undefined, 'as visitor -> 401']);
});

test('only the short form says a mark: in the long form, one is told', () => {
  assert.deepEqual(sentenceOf('ReqPre', '(x) it has a name'), { description: 'it has a name', mark: 'checked', long: false, raw: {} });
  assert.deepEqual(sentenceOf('ReqPre', '( ) it has a name'), { description: 'it has a name', mark: 'told', long: false, raw: {} });
  assert.equal(sentenceOf('ReqPre', { description: 'it has a name', formaldef: 'true' }).mark, undefined);
  for (const marked of ['(x) it has a name', '(+) it has a name', '( ) it has a name', '[x] it has a name', '(x)it has a name']) {
    assert.throws(() => sentenceOf('ReqPre', { description: marked, formaldef: 'true' }), /^Error: ReqPre: its long form says no mark, and ".*it has a name" starts with one: a mark is said before a sentence alone, its short form$/, marked);
  }
  // What only has a parenthesis further on is a sentence as any other.
  assert.equal(sentenceOf('ReqPre', { description: 'it has a name (or two)' }).description, 'it has a name (or two)');
});

test('a sentence that says its formaldef after it is told: the form of an earlier opspicy', () => {
  const told = /^Error: ReqPre: ".*it has a name" says its formaldef in its long form, as "description" and "formaldef", no longer as "sentence: formaldef": the form of opspicy 0\.7, which `opspicy upgrade` rewrites$/;
  for (const earlier of [{ 'it has a name': ' !isBlank(input.name) ' }, { '(x) it has a name': 'true' }, { '( ) it has a name': 'true' }]) assert.throws(() => sentenceOf('ReqPre', earlier), told);
});

test('a sentence that cannot be read says what is wrong with it', () => {
  for (const wrong of ['', 3, { a: 'x', b: 'y' }, { a: true }, { a: ' ' }, ['a']]) assert.throws(() => sentenceOf('ReqPre', wrong), /ReqPre: expected a sentence, or its long form \(name, description, formaldef\), got /);
  assert.throws(() => sentenceOf('ReqPre', { description: 'x', violated: 'as visitor -> 401' }), /ReqPre: "violated" is not something it says in its long form/);
  assert.throws(() => sentenceOf('ReqPre', { description: ' ', formaldef: 'true' }), /its long form says its "description"/);
  assert.throws(() => sentenceOf('ReqPre', { description: 'x', formaldef: 3 }), /its long form says its "description"/);
});
