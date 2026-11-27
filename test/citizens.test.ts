// The forms a citizen is written in: the long form every one has, and the short forms of a sentence.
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

test('a sentence is said alone, with its formaldef, or in its long form: each says the same', () => {
  assert.deepEqual(sentenceOf('ReqPre', ' it has a name '), { description: 'it has a name', long: false, raw: {} });
  assert.deepEqual(sentenceOf('ReqPre', { 'it has a name': ' !isBlank(input.name) ' }), { description: 'it has a name', formaldef: '!isBlank(input.name)', long: false, raw: {} });
  const long = sentenceOf('ReqPre', { name: 'named', description: 'it has a name', formaldef: '!isBlank(input.name)' });
  assert.deepEqual([long.name, long.description, long.formaldef, long.long], ['named', 'it has a name', '!isBlank(input.name)', true]);
  assert.deepEqual([sentenceOf('ReqPost', { description: 'the filter is kept reduced' }).formaldef, sentenceOf('a condition', { description: 'x', formaldef: 'true', violated: 'as visitor -> 401' }, ['violated']).raw.violated], [undefined, 'as visitor -> 401']);
});

test('only a short form says a mark', () => {
  assert.deepEqual(sentenceOf('ReqPre', { '(x) it has a name': 'true' }), { description: 'it has a name', mark: 'checked', formaldef: 'true', long: false, raw: {} });
  assert.deepEqual(sentenceOf('ReqPre', '( ) it has a name'), { description: 'it has a name', mark: 'told', long: false, raw: {} });
  assert.equal(sentenceOf('ReqPre', { description: '(x) it has a name', formaldef: 'true' }).mark, undefined);
});

test('a sentence that cannot be read says what is wrong with it', () => {
  for (const wrong of ['', 3, { a: 'x', b: 'y' }, { a: true }, ['a']]) assert.throws(() => sentenceOf('ReqPre', wrong), /ReqPre: expected a sentence, one sentence with its formaldef in Elo, or its long form/);
  assert.throws(() => sentenceOf('ReqPre', { description: 'x', violated: 'as visitor -> 401' }), /ReqPre: "violated" is not something it says in its long form/);
  assert.throws(() => sentenceOf('ReqPre', { description: ' ', formaldef: 'true' }), /its long form says its "description"/);
  assert.throws(() => sentenceOf('ReqPre', { description: 'x', formaldef: 3 }), /its long form says its "description"/);
});
