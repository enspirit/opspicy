// The small notations of a specification file, as a table of cases each.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressed, clauseOf, crowded, entryOf, givenOf, marked, queryOf, thenOf, violatedOf } from '../src/notation.ts';

test('an entry is a method and a path', () => {
  assert.deepEqual(entryOf('POST /api/boards'), { method: 'POST', path: '/api/boards' });
  assert.deepEqual(entryOf(' PUT  /api/boards/:id '), { method: 'PUT', path: '/api/boards/:id' });
  for (const wrong of ['/api/boards', 'PATCH /api/boards', 'POST api/boards', '', undefined]) assert.throws(() => entryOf(wrong), /entry/);
});

test('a Background is a seed and who calls', () => {
  assert.deepEqual(givenOf('test/base, as member'), { seed: 'test/base', actor: 'member' });
  for (const wrong of ['test/base', 'as member', 'test/base as member', undefined]) assert.throws(() => givenOf(wrong), /given/);
});

test('an answer is a status, and the code of a refusal', () => {
  assert.deepEqual(thenOf(201), { status: 201 });
  assert.deepEqual(thenOf('400 boards.nameRequired'), { status: 400, code: 'boards.nameRequired' });
  for (const wrong of ['created', '20', '400 two words', undefined]) assert.throws(() => thenOf(wrong), /then/);
});

test('a condition says who violates it, and what is answered then', () => {
  assert.deepEqual(violatedOf('as visitor -> 401 auth.signedOut'), { actor: 'visitor', then: { status: 401, code: 'auth.signedOut' } });
  for (const wrong of ['visitor -> 401', 'as visitor 401', 'as visitor -> no']) assert.throws(() => violatedOf(wrong));
});

test('a clause is a sentence, or one sentence with its meaning', () => {
  assert.deepEqual(clauseOf('ReqPre', ' it has a name '), { says: 'it has a name' });
  assert.deepEqual(clauseOf('ReqPre', { 'it has a name': '!isBlank(_.input.name)' }), { says: 'it has a name', means: '!isBlank(_.input.name)' });
  for (const wrong of ['', 3, { a: 'x', b: 'y' }, { a: true }, ['a']]) assert.throws(() => clauseOf('ReqPre', wrong), /ReqPre/);
});

test('a sentence may say whether it is checked', () => {
  assert.deepEqual(marked('(x) the requester is signed in'), { says: 'the requester is signed in', mark: 'checked' });
  assert.deepEqual(marked('( ) the origin is not locked out'), { says: 'the origin is not locked out', mark: 'told' });
  assert.deepEqual(marked('(+) only the hash of the token is kept'), { says: 'only the hash of the token is kept', mark: 'complete' });
  assert.deepEqual(marked(' it has a name '), { says: 'it has a name' });
  assert.deepEqual(marked('(x)'), { says: '(x)' });
  assert.deepEqual(clauseOf('ReqPre', { '(x) it has a name': 'true' }), { says: 'it has a name', mark: 'checked', means: 'true' });
  assert.deepEqual(clauseOf('ReqPre', '( ) it has a name'), { says: 'it has a name', mark: 'told' });
});

test('a case is set apart from the one before by an empty line, with the comment that is its own', () => {
  const aired = ['examples:', '  # of the first', '  - when: one', '    then: 200', '', '  # of the second', '  - when: two', '    then: 200', '', 'counterexamples:', '  - when: three', '    then: 400'];
  assert.deepEqual(crowded(aired.join('\n')), []);
  assert.deepEqual(crowded(aired.filter((line) => line !== '').join('\n')), [6]);
  assert.deepEqual(crowded('examples:\n  - when: one\n    then: 200\n  - when: two\n    then: 200\n  - when: three'), [4, 6]);
});

test('the input gives the parts of the path, and the rest is what is sent', () => {
  assert.deepEqual(addressed('/api/boards/:id', { id: 7, name: 'x' }), { path: '/api/boards/7', rest: { name: 'x' } });
  assert.deepEqual(addressed('/api/emails/:id/attributes/:key', { id: 1, key: 'a b' }), { path: '/api/emails/1/attributes/a%20b', rest: {} });
  assert.deepEqual(addressed('/api/public', null), { path: '/api/public', rest: null });
  assert.throws(() => addressed('/api/boards/:id', { name: 'x' }), /gives no "id"/);
});

test('what is left of the input of a route that reads is its query', () => {
  assert.equal(queryOf({ box: 'todo', search: 'a b' }), '?box=todo&search=a%20b');
  assert.equal(queryOf({ box: null }), '');
  assert.equal(queryOf(null), '');
});
