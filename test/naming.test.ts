// The names a meaning reads at its moment, and the predicates and functions said once: no server, no mock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meaningOf } from '../src/meaning.ts';
import { definitionsUsed, misnamed, readsDatabase } from '../src/naming.ts';
import type { Names } from '../src/naming.ts';
import { definitionOf } from '../src/notation.ts';
import { modelOf } from '../src/reading.ts';
import type { DefinitionKind } from '../src/suite.ts';

const said: [DefinitionKind, Record<string, string>][] = [
  ['function', { 'board(id)': 'find(boards, b ~> b.id == id)' }],
  ['predicate', { 'seesBoard(id)': 'board(id) != null' }],
  ['predicate', { 'renamed(id, name)': 'board(id).name == name' }],
  ['function', { mine: 'filter(boards, b ~> b.owner == me.id)' }],
  ['function', { 'ids(things)': 'map(things, thing ~> thing.id) # of anything with a number' }],
];
const definitions = said.map(([kind, item]) => definitionOf(kind, item));
const names: Names = { states: ['me', 'boards'], relations: ['boards'], actors: ['admin', 'visitor'], definitions };
const meaning = meaningOf('', names);

const A = { id: 1, name: 'A', owner: 7 };
const observed = {
  input: { id: 2, name: 'B' },
  output: { id: 2 },
  world: { requester: { name: 'member' } },
  before: { me: { id: 7 }, boards: [A, { id: 2, name: 'was B', owner: 8 }], db: { boards: [{ id: 1 }, { id: 2 }, { id: 3 }] }, seenBy: { admin: { me: { id: 8 }, boards: [A] } } },
  after: { me: { id: 7 }, boards: [A, { id: 2, name: 'B', owner: 8 }], db: { boards: [{ id: 1 }, { id: 2 }] }, seenBy: { admin: { me: { id: 8 }, boards: [] } } },
};

test('a predicate or a function is read as a name, with what it is given, and its meaning', () => {
  assert.deepEqual(definitionOf('predicate', { 'renamed( id , name )': ' board(id).name == name ' }), { kind: 'predicate', name: 'renamed', parameters: ['id', 'name'], means: 'board(id).name == name' });
  assert.deepEqual(definitionOf('function', { mine: 'filter(boards, b ~> b.owner == me.id)' }), { kind: 'function', name: 'mine', parameters: [], means: 'filter(boards, b ~> b.owner == me.id)' });
  for (const wrong of ['board(id)', { 'Board(id)': 'true' }, { 'board(id': 'true' }, { board: '' }, { a: 'true', b: 'true' }]) assert.throws(() => definitionOf('function', wrong), /a function: expected a name/);
});

test('a precondition speaks of the state the call starts from', () => {
  const cases: [string, unknown][] = [
    ['count(boards)', 2],
    ['board(input.id).name', 'was B'],
    ['seesBoard(3)', false],
    ['ids(mine)', [1]],
    ['ids(db.boards)', [1, 2, 3]],
    ['seenBy.admin.seesBoard(1)', true],
    ['world.requester.name', 'member'],
    ['_.before.me.id', 7],
  ];
  for (const [said, gives] of cases) assert.deepEqual(meaning.value(said, observed, 'pre'), gives, said);
});

test('a postcondition speaks of the state reached, and of what there was through old', () => {
  const cases: [string, unknown][] = [
    ['board(output.id).name', 'B'],
    ['old.board(output.id).name', 'was B'],
    ['renamed(input.id, input.name) && !old.renamed(input.id, input.name)', true],
    ['boards == old.boards', false],
    ['[count(db.boards), count(old.db.boards)]', [2, 3]],
    ['[seenBy.admin.seesBoard(1), old.seenBy.admin.seesBoard(1)]', [false, true]],
    ['ids(seenBy.admin.boards) == [] && ids(old.seenBy.admin.boards) == [1]', true],
    ['nothingChanged', false],
  ];
  for (const [said, gives] of cases) assert.deepEqual(meaning.value(said, observed, 'post'), gives, said);
  assert.equal(meaning.value('nothingChanged', { ...observed, after: observed.before }, 'post'), true);
});

test('a name that names nothing at its moment is told when the expression is read, and not as a null', () => {
  const cases: [string, 'pre' | 'post' | 'given', RegExp | null][] = [
    ['count(boards) == 2', 'pre', null],
    ['count(bords) == 2', 'pre', /Undefined variable: 'bords'/],
    ['seesBord(2)', 'post', /Unknown function seesBord/],
    ['output.id == 2', 'post', null],
    ['output.id == 2', 'pre', /Undefined variable: 'output'/],
    ['old.boards == boards', 'post', null],
    ['old.boards == boards', 'pre', /Undefined variable: 'old'/],
    ['nothingChanged', 'post', null],
    ['nothingChanged', 'pre', /Undefined variable: 'nothingChanged'/],
    ['input.id', 'given', /Undefined variable: 'input'/],
    ['board(2).id', 'given', null],
    ['old.bords == boards', 'post', /"old.bords" is neither a state, a predicate nor a function/],
    ['seenBy.admin.bords', 'post', /"seenBy.admin.bords" is neither a state, a predicate nor a function/],
    ['old.seenBy.nobody.boards', 'post', /nobody is called "nobody"/],
    ['count(old.db.cards)', 'post', /"db.cards" is not a relation of the state/],
    ["board(2).name == 'old.bords and db.cards'", 'post', null],
    ['_.before.db.cards', 'post', null],
  ];
  for (const [said, moment, told] of cases) {
    const problem = meaning.unreadable(said, moment);
    if (told) assert.match(problem ?? 'read', told, said);
    else assert.equal(problem, null, said);
  }
});

test('an expression is given the predicates and the functions it names, and those these name, and no other', () => {
  const used = (source: string): string[] => definitionsUsed(source, definitions).map((one) => one.name);
  assert.deepEqual(used('seesBoard(1)'), ['board', 'seesBoard']);
  assert.deepEqual(used('count(boards)'), []);
  assert.deepEqual(used("input.name == 'mine'"), []);
  // A function nobody names is not computed: this one fails where nobody is signed in.
  const signedOut = { ...observed, before: { me: null, boards: null } };
  assert.equal(meaning.value('me == null', signedOut, 'pre'), true);
  assert.throws(() => meaning.value('count(mine)', signedOut, 'pre'));
});

test('a member that no type has is told, through whatever eyes and at whatever moment', () => {
  const types = 'Board = { id: Int, name: String, owner: Int }\nBoards = [Board]\nMe = { id: Int }\nNamed = { id: Int, name :? String }';
  const typed = meaningOf(types, { ...names, types: { boards: 'Boards', me: 'Me' }, columns: { boards: ['id'] } });
  const cases: [string, 'pre' | 'post' | 'given', RegExp | null][] = [
    ['board(output.id).name == input.name', 'post', null],
    ['board(output.id).nam == input.name', 'post', /"nam" is not a member of what it is read of, which has: id, name, owner/],
    ['output.name == input.nam', 'post', /"nam" is not a member of what it is read of, which has: id, name/],
    ['old.board(input.id).ownr == me.id', 'post', /"ownr" is not a member/],
    ['seenBy.admin.me.idd == 8', 'pre', /"idd" is not a member of what it is read of, which has: id/],
    ['any(mine, b ~> b.nam == input.name)', 'pre', /"nam" is not a member/],
    ['any(db.boards, b ~> b.id == 1) && !any(old.db.boards, b ~> b.name == 2)', 'post', /"name" is not a member of what it is read of, which has: id/],
    ["board(2).name == 'board(2).nam'", 'post', null],
    ['ids(boards) == ids(old.boards) && world.requester.nam == null && _.after.me.idd == null', 'post', null],
    ['{ id: first(boards).id }', 'given', null],
    ['{ id: first(boards).idd }', 'given', /"idd" is not a member/],
  ];
  for (const [said, moment, told] of cases) {
    const problem = typed.unreadable(said, moment, { input: 'Named', output: 'Board' });
    if (told) assert.match(problem ?? 'read', told, said);
    else assert.equal(problem, null, said);
  }
  assert.equal(meaning.unreadable('board(output.id).nam == input.nam', 'post'), null);
});

test('an expression reads the database when it names a relation, or a predicate or a function that does', () => {
  const kept = [...definitions, definitionOf('function', { 'row(id)': 'find(db.boards, b ~> b.id == id)' }), definitionOf('predicate', { 'kept(id)': 'row(id) != null' })];
  for (const said of ['count(db.boards) == 2', 'ids(old.db.boards)', '_.before.db.boards', 'kept(input.id)', 'old.row(2).id']) assert.equal(readsDatabase(said, kept), true, said);
  for (const said of ['seesBoard(2)', "input.name == 'db.boards'", 'input.db.boards', 'ids(mine)']) assert.equal(readsDatabase(said, kept), false, said);
});

test('a predicate or a function is not said in terms of itself, nor under a name that is taken', () => {
  const { problems } = modelOf({
    state: { state: { boards: 'GET /api/boards', old: 'GET /api/old' } },
    predicates: [{ 'a(x)': 'b(x)' }, { boards: 'true' }, { twice: 'true' }, 'not a predicate'],
    functions: [{ 'b(x)': 'a(x)' }, { input: '1' }, { twice: '2' }],
  });
  for (const told of [/state "old": the name is taken by the suite/, /predicate "a" is said in terms of itself: a → b → a/, /predicate "boards": the name is taken by a state/, /function "input": the name is taken by the suite/, /"twice" is said twice, of the predicates and the functions/, /a predicate: expected a name/]) assert.match(problems.join('\n'), told);
  assert.equal(misnamed('old.x', { ...names, states: ['x'] }), null);
});
