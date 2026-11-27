// A specification file as it was written becomes an operation; what cannot be read is told.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelOf, operationOf } from '../src/reading.ts';

const { model } = modelOf({
  world: { actors: { member: { email: 'm@x.example', password: 'p' }, visitor: null } },
  state: { state: { me: 'GET /api/me' } },
  conditions: [{ says: 'the requester is signed in', means: '_.before.me != null', violated: 'as visitor -> 401 auth.signedOut' }],
});

const WRITTEN = {
  operation: 'CreateBoard',
  agent: 'Member',
  entry: 'POST /api/boards',
  ReqPre: ['The requester is  signed in', { 'it has a name': '!isBlank(_.input.name)' }],
  ReqPost: ['the filter is kept reduced to the attributes we know'],
  examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { name: 'x' }, then: 201 }],
  counterexamples: [{ when: 'no name', for: 'it has a name', given: 'test/base, as member', input: {}, then: '400 boards.nameRequired' }],
};

test('a clause takes its meaning from where it is written, from a condition several operations share, or from nowhere', () => {
  const { operation, problems } = operationOf('boards/CreateBoard.yml', WRITTEN, model);
  assert.deepEqual(problems, []);
  assert.deepEqual(operation.clauses.map((clause) => [clause.kind, clause.from, clause.means]), [
    ['ReqPre', 'shared', '_.before.me != null'],
    ['ReqPre', 'here', '!isBlank(_.input.name)'],
    ['ReqPost', 'nowhere', undefined],
  ]);
  assert.deepEqual(operation.cases.map((kase) => [kase.kind, kase.given.actor, kase.then.status]), [['example', 'member', 201], ['counterexample', 'member', 400]]);
});

const problemsOf = (change: Record<string, unknown>): string[] => operationOf('f.yml', { ...WRITTEN, ...change }, model).problems;

test('what a specification says wrong is told, with its file', () => {
  const cases: [Record<string, unknown>, RegExp][] = [
    [{ entry: 'boards' }, /f\.yml: entry: expected a method and a path/],
    [{ agent: '' }, /says its "agent"/],
    [{ preconditions: [] }, /"preconditions" is not something a specification says/],
    [{ ReqPre: [{ 'the requester is signed in': 'true' }] }, /has a meaning here and another as a condition/],
    [{ ReqPost: ['(x) the filter is kept reduced'] }, /ReqPost "the filter is kept reduced" is marked \(x\), and nothing gives it a meaning/],
    [{ ReqPre: ['( ) the requester is signed in', { 'it has a name': 'true' }] }, /is marked \( \), and a condition gives it a meaning/],
    [{ ReqPre: [{ '( ) it has a name': 'true' }] }, /is marked \( \), and has a meaning here/],
    [{ ReqPost: ['(+) the filter is kept reduced'] }, /ReqPost "the filter is kept reduced" is marked \(\+\), and nothing gives it a meaning/],
    [{ ReqPost: [{ '(x) nobody else has one more': 'count(db.boards) == count(old.db.boards) + 1' }] }, /ReqPost "nobody else has one more" reads the database, behind the front door: .* says so with \(\+\)/],
    [{ examples: [{ ...WRITTEN.examples[0], and: [{ 'it is kept': '_.after.db.boards != null' }] }] }, /example "a member makes one": ReqPost "it is kept" reads the database/],
    [{ examples: [{ when: 'x', given: 'test/base, as nobody', then: 201 }] }, /nobody is called "nobody"/],
    [{ examples: [{ given: 'test/base, as member', then: 201 }] }, /a case says "when"/],
    [{ counterexamples: [{ when: 'x', given: 'test/base, as member', then: 400 }] }, /says which precondition it is "for"/],
    [{ counterexamples: [{ when: 'x', for: 'something else', given: 'test/base, as member', then: 400 }] }, /is not a precondition of the operation/],
    [{ entry: 'PUT /api/boards/:id' }, /takes id from the input/],
  ];
  for (const [change, told] of cases) assert.match(problemsOf(change).join('\n'), told);
});

test('a sentence marked as what it is reads as the same sentence, and a counterexample may be for it either way', () => {
  const written = { ...WRITTEN, ReqPre: ['(x) the requester is signed in', { '(x) it has a name': '!isBlank(_.input.name)' }], ReqPost: ['( ) the filter is kept reduced to the attributes we know'], counterexamples: [{ ...WRITTEN.counterexamples[0], for: '(x) it has a name' }] };
  const { operation, problems } = operationOf('f.yml', written, model);
  assert.deepEqual(problems, []);
  assert.deepEqual(operation.clauses.map((clause) => [clause.says, clause.mark, clause.from]), [['the requester is signed in', 'checked', 'shared'], ['it has a name', 'checked', 'here'], ['the filter is kept reduced to the attributes we know', 'told', 'nowhere']]);
  assert.equal(operation.cases[1]?.for, 'it has a name');
});

test('a clause that reads the database says it is checked in the complete run only', () => {
  const written = { ...WRITTEN, ReqPost: [{ '(+) nobody else has one more': 'count(db.boards) == count(old.db.boards) + 1' }], examples: [{ ...WRITTEN.examples[0], and: [{ '(+) it is kept': 'db.boards != null' }] }] };
  const { operation, problems } = operationOf('f.yml', written, model);
  assert.deepEqual(problems, []);
  assert.deepEqual([operation.clauses.at(-1)?.mark, operation.cases[0]?.and[0]?.mark], ['complete', 'complete']);
});

test('a state says the route that tells it, and may say the type of what is told', () => {
  const { model: read, problems } = modelOf({ state: { state: { me: 'GET /api/me -> Profile', boards: 'GET /api/boards' } } });
  assert.deepEqual(problems, []);
  assert.deepEqual([read.state, read.told], [{ me: '/api/me', boards: '/api/boards' }, { me: 'Profile' }]);
  assert.match(modelOf({ state: { state: { me: 'GET /api/me -> a profile' } } }).problems.join('\n'), /state\.yml: state "me": observed by a GET route/);
});

test('what is said of the state, of the world and in conditions is told where it cannot be read', () => {
  const told = modelOf({
    world: { actors: { a: 'somebody' }, requester: 'me' },
    state: { state: { me: 'POST /api/me', db: 'GET /api/db' }, relations: { users: { table: 'users; DROP' } }, extra: 1 },
    conditions: [{ says: 'x', means: 'true', violated: 'as ghost -> 401' }, { says: 'no meaning' }],
  }).problems.join('\n');
  for (const expected of [/world\.yml: actor "a"/, /world\.yml: "requester" is who calls/, /state\.yml: state "me": observed by a GET route/, /state "db": the name is taken/, /state\.yml: relation "users"/, /condition "x": nobody is called "ghost" in the world/, /a condition says a sentence and what it means/, /state\.yml: "extra" is not something it says/]) assert.match(told, expected);
});

test('the world is what its file says: who may call, and whatever else the runner is to know', () => {
  const { model: read, problems } = modelOf({ world: { actors: { member: { email: 'm@x.example' }, visitor: null }, password: 'p', invitation: { token: 't' } } });
  assert.deepEqual(problems, []);
  assert.deepEqual([read.actors, read.world], [{ member: { email: 'm@x.example' }, visitor: null }, { password: 'p', invitation: { token: 't' } }]);
});
