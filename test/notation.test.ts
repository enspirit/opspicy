// The small notations of a specification file, as a table of cases each.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressed, crowded, entryOf, givenOf, marked, observedOf, queryOf, signatureOf, thenOf, violatedOf } from '../src/notation.ts';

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

test('a sentence may say whether it is checked', () => {
  assert.deepEqual(marked('(x) the requester is signed in'), { description: 'the requester is signed in', mark: 'checked' });
  assert.deepEqual(marked('( ) the origin is not locked out'), { description: 'the origin is not locked out', mark: 'told' });
  assert.deepEqual(marked('(+) only the hash of the token is kept'), { description: 'only the hash of the token is kept', mark: 'complete' });
  assert.deepEqual(marked(' it has a name '), { description: 'it has a name' });
  assert.deepEqual(marked('(or so) it is said'), { description: '(or so) it is said' });
});

test('what looks like a mark and is none is told, and not read as the start of another sentence', () => {
  for (const wrong of ['(X) the requester is signed in', '(x)the requester is signed in', '[x] the requester is signed in', '() the requester is signed in', '(*) it is so', '[ ] it is so', '(x)', ' (+)  ']) assert.throws(() => marked(wrong), /a sentence is marked \(x\), \(\+\) or \( \), then a space/, wrong);
});

test('a predicate or a function is called by a name, with what it is given', () => {
  assert.deepEqual(signatureOf(' renamed( id , name ) '), { name: 'renamed', parameters: ['id', 'name'] });
  assert.deepEqual(signatureOf('signedIn'), { name: 'signedIn', parameters: [] });
  for (const wrong of ['Board(id)', 'board(id', 'two words', '', undefined]) assert.throws(() => signatureOf(wrong), /expected a name, and what it is given/);
});

test('a state is observed by a route that reads, and may say the type of what it tells', () => {
  assert.deepEqual(observedOf('GET /api/me -> Profile'), { path: '/api/me', type: 'Profile' });
  assert.deepEqual(observedOf('GET /api/boards'), { path: '/api/boards' });
  for (const wrong of ['POST /api/me', 'GET /api/boards/:id', 'GET /api/me -> a profile', undefined]) assert.throws(() => observedOf(wrong), /observed by a GET route/);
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

test('an input that is no record fills no part of the route, and is sent whole', () => {
  assert.deepEqual(addressed('/api/boards/order', [3, 1, 2]), { path: '/api/boards/order', rest: [3, 1, 2] });
  assert.deepEqual(addressed('/api/note', 'a text'), { path: '/api/note', rest: 'a text' });
  assert.deepEqual([addressed('/api/count', 0).rest, addressed('/api/flag', false).rest, addressed('/api/public', undefined).rest], [0, false, null]);
  for (const input of [[7], 'id', 7, null]) assert.throws(() => addressed('/api/boards/:id', input), /gives no "id"/, JSON.stringify(input));
  assert.deepEqual([queryOf([3, 1, 2]), queryOf('a text'), queryOf(7)], ['', '', '']);
});

test('a part of the route is one the input itself gives, and not what every record has', () => {
  for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) assert.throws(() => addressed(`/api/boards/:${name}`, { id: 7 }), new RegExp(`gives no "${name}"`), name);
  assert.deepEqual(addressed('/api/boards/:constructor', { constructor: 'x' }), { path: '/api/boards/x', rest: {} });
});

test('a part of the route that would lead to another route is refused, and nothing is called', () => {
  for (const part of ['.', '..']) assert.throws(() => addressed('/api/boards/:id/emails', { id: part }), new RegExp(`the input gives "${part.replaceAll('.', '\\.')}" as "id" for /api/boards/:id/emails: it would lead to another route`), part);
  assert.deepEqual([addressed('/api/boards/:id', { id: '...' }).path, addressed('/api/boards/:id', { id: '../x' }).path, addressed('/api/boards/:id', { id: '%2e%2e' }).path], ['/api/boards/...', '/api/boards/..%2Fx', '/api/boards/%252e%252e']);
});

test('what is left of the input of a route that reads is its query', () => {
  assert.equal(queryOf({ box: 'todo', search: 'a b' }), '?box=todo&search=a%20b');
  assert.equal(queryOf({ box: null }), '');
  assert.equal(queryOf(null), '');
});
