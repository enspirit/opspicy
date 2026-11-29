// How the state is observed: what a case looks at, and how each mechanism shows it. The plan is
// a table of cases; the front door is the keeper of boards, over the wire; the database is asked
// statements, which are what it is held to.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelOf } from '../src/modelling.ts';
import { inTheDatabase, observe, planOf, seenTwice, selecting, throughTheFrontDoor, toldBy } from '../src/observing.ts';
import type { Decides, Query } from '../src/observing.ts';
import { readByCase } from '../src/reach.ts';
import { operationOf } from '../src/reading.ts';
import { browser } from '../src/world.ts';
import type { Called } from '../src/world.ts';
import { SAID, state } from './said.ts';
import { boardKeeper } from './system.ts';

const boards = { name: 'boards' };

test('a route of the state tells what it answers, and nothing where it refuses who asks', () => {
  const cases: [number, unknown, unknown][] = [[200, [{ id: 1 }], [{ id: 1 }]], [200, null, null], [401, { code: 'auth.signedOut' }, null], [403, { code: 'auth.adminOnly' }, null], [404, 'Not found', null], [204, null, null], [302, null, null]];
  for (const [status, body, told] of cases) assert.deepEqual(toldBy(boards, '/api/boards', { status, body }), told, String(status));
});

test('a route of the state that fails told nothing: the state could not be observed, and that is not a state', () => {
  for (const status of [500, 502, 503]) assert.throws(() => toldBy(boards, '/api/boards/1', { status, body: { error: 'It broke.' } }), new RegExp(`^Error: the state "boards" could not be observed: GET /api/boards/1 answered ${status}$`));
});

const { model, problems } = modelOf({
  ...SAID,
  state: {
    state: [
      state('me', 'GET /api/me'),
      { name: 'boards', description: 'The boards.', item: 'board(id)', web: { boards: 'GET /api/boards', 'board(id)': 'GET /api/boards/:id' }, db: { table: 'boards', key: ['board_id'], attributes: ['name'] } },
      state('cards', 'GET /api/cards', { item: 'card(id)' }),
      { name: 'shares', description: 'Who sees which board.', item: 'share(board, member)', db: { table: 'shares', attributes: ['since'] } },
    ],
  },
});

/** A case of an operation that says these clauses, and what it controls. */
const kase = (more: Record<string, unknown>) => {
  const { operation } = operationOf('boards/operations/X.yml', { name: 'X', description: 'x', agent: 'Member', entry: 'POST /x', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }], ...more }, model);
  return { operation, read: readByCase(operation, operation.cases[0]!, model) };
};
const given = (said: Record<string, unknown>): Decides => (source) => source.split('.').reduce<unknown>((value, name) => (value as Record<string, unknown> | undefined)?.[name], said);
const narrow = { everything: false, behind: true };

test('the state of the test reads', () => assert.deepEqual(problems, []));

test('a case looks at what it reads, through the eyes it reads it with, by the narrowest that says it: an item by its key, a variable whole', () => {
  const { operation, read } = kase({
    ReqPre: [{ 'it is theirs': 'board(input.id).owner == me.name' }],
    ReqPost: [{ 'it is renamed': 'board(input.id).name == input.name && seenBy.admin.board(input.id).name == input.name' }, { 'no card is touched': 'cards == old.cards' }, { 'the row says so': 'db.board(input.id).name == input.name' }],
  });
  const plan = planOf(read, operation.reach.controls, model, ['admin'], given({ input: { id: 7 } }), narrow);
  assert.deepEqual(plan, { requester: { me: 'whole', boards: [[7]], cards: 'whole' }, witnesses: { admin: { boards: [[7]] } }, db: { boards: [[7]] } });
  // Where nothing is read behind the front door, nothing is asked of the database.
  assert.deepEqual(planOf(read, operation.reach.controls, model, ['admin'], given({ input: { id: 7 } }), { everything: false, behind: false }).db, {});
});

test('what its operation controls is looked at as who calls is told it, whether a clause reads it or not; a variable is asked once, by every key that names an item of it', () => {
  const { operation, read } = kase({ controls: ['board(input.id)', 'board(output.id).name', 'board(input.id).name', 'cards(*).title'], ReqPost: [{ 'the other is as it was': 'board(input.other) == old.board(input.other)' }] });
  const plan = planOf(read, operation.reach.controls, model, ['admin'], given({ input: { id: 7, other: 8 }, output: { id: 9 } }), narrow);
  assert.deepEqual(plan, { requester: { boards: [[8], [7], [9]], cards: 'whole' }, witnesses: { admin: {} }, db: { boards: [[7], [9]] } });
});

test('a key that gives a list has each of them looked at', () => {
  const { operation, read } = kase({ controls: ['board(input.ids)'], ReqPost: [{ 'each is shared': "all(input.ids, id ~> db.share(id, input.member) != null)" }] });
  const plan = planOf(read, operation.reach.controls, model, [], given({ input: { ids: [7, 8, 7], member: 'ann' } }), narrow);
  assert.deepEqual(plan, { requester: { boards: [[7], [8]] }, witnesses: {}, db: { shares: [[7, 'ann'], [8, 'ann']], boards: [[7], [8]] } });
});

test('an item whose key gives nothing now is not looked at; one that cannot be decided has its variable looked at whole', () => {
  const { operation, read } = kase({ DomPost: [{ 'it is made': 'board(output.id) != null' }, { 'it is shared': "db.share(output.id, 'ann') != null" }] });
  const before = planOf(read, operation.reach.controls, model, [], given({ input: {} }), narrow);
  assert.deepEqual(before, { requester: {}, witnesses: {}, db: {} });
  const after = planOf(read, operation.reach.controls, model, [], (source) => (source === 'output.id' ? 9 : 'ann'), narrow);
  assert.deepEqual(after, { requester: { boards: [[9]] }, witnesses: {}, db: { shares: [[9, 'ann']], boards: [[9]] } });
  const undecided = planOf(read, operation.reach.controls, model, [], () => { throw new Error('no'); }, narrow);
  assert.deepEqual(undecided.requester, { boards: 'whole' });
});

test('the complete run looks at every state, whole, through every mechanism that shows it; and so does a case that reads what was observed whole', () => {
  const all = { requester: { me: 'whole', boards: 'whole', cards: 'whole' }, witnesses: { admin: { me: 'whole', boards: 'whole', cards: 'whole' } }, db: { boards: 'whole', shares: 'whole' } };
  const { operation, read } = kase({ DomPost: [{ 'it is made': 'board(output.id) != null' }] });
  assert.deepEqual(planOf(read, operation.reach.controls, model, ['admin'], given({}), { everything: true, behind: true }), all);
  const whole = kase({ ReqPost: [{ 'nothing moved': 'nothingChanged' }] });
  assert.deepEqual(planOf(whole.read, whole.operation.reach.controls, model, ['admin'], given({}), narrow), all);
  assert.deepEqual(planOf(whole.read, whole.operation.reach.controls, model, ['admin'], given({}), { everything: false, behind: false }), { ...all, db: {} });
});

test('the front door tells a variable whole by its route, and its items alone by the route that tells one, each asked once', async () => {
  const keeper = await boardKeeper();
  await fetch(`${keeper.origin}/seed?id=test/base`, { method: 'POST' });
  const calls: Called[] = [];
  const member = browser({ api: keeper.origin } as never, '10.0.0.1', (called) => void calls.push(called));
  await member.call('POST', '/login', { name: 'member', pass: 's3cret-of-member' });
  calls.length = 0;
  const asked = (): string[] => calls.splice(0).map((one) => `${one.path} ${one.status}`);
  const keyed = await throughTheFrontDoor(member, model.state, { boards: [[1], [99]] });
  assert.deepEqual([keyed, asked()], [{ seen: { boards: [{ id: 1, name: 'Invoices' }] }, how: { boards: ['["1"]', '["99"]'] } }, ['/api/boards/1 200', '/api/boards/99 404']]);
  const whole = await throughTheFrontDoor(member, model.state, { boards: 'whole' });
  assert.deepEqual([whole, asked()], [{ seen: { boards: [{ id: 1, name: 'Invoices' }] }, how: { boards: 'whole' } }, ['/api/boards 200']]);
  // A state that says no route for one item is told whole, whatever is asked of it; one nobody asks of is not asked.
  const cards = await throughTheFrontDoor(member, [{ ...model.state[1]!, web: { path: '/api/boards' } }], { boards: [[1]], me: 'whole' });
  assert.deepEqual([cards.how, asked()], [{ boards: 'whole' }, ['/api/boards 200']]);
  // Somebody the front door refuses is told nothing: no item is there for them.
  const visitor = browser({ api: keeper.origin } as never, '10.0.0.1');
  assert.deepEqual((await throughTheFrontDoor(visitor, model.state, { boards: [[1]] })).seen, { boards: [] });
  assert.deepEqual((await throughTheFrontDoor(visitor, model.state, { boards: 'whole' })).seen, { boards: null });
  await keeper.close();
});

test('two states one route tells are asked of it once, each the member of what it tells that the state is', async () => {
  const calls: string[] = [];
  const told = { call: async (_method: string, path: string) => (calls.push(path), { status: 200, body: { emails: [{ id: 1 }], counts: { todo: 1 } } }), header: () => {}, cookie: () => {} };
  const { model: two } = modelOf({ state: { state: [state('emails', 'GET /api/emails -> Box.emails', { item: 'email(id)' }), state('counts', 'GET /api/emails -> Box.counts'), state('gone', 'GET /api/emails -> Box.nothing.at.all')] } });
  const seen = await throughTheFrontDoor(told, two.state, { emails: 'whole', counts: 'whole', gone: 'whole' });
  assert.deepEqual([seen.seen, calls], [{ emails: [{ id: 1 }], counts: { todo: 1 }, gone: null }, ['/api/emails']]);
});

test('the database shows a table whole, or its rows of the keys asked, selected by them: under its own columns, in the order of its key', async () => {
  const [board, shares] = [model.state[1]!.db!, model.state[3]!.db!];
  assert.deepEqual(selecting(board), { sql: 'SELECT board_id, name FROM boards ORDER BY board_id', values: [] });
  assert.deepEqual(selecting(board, [[7], [9]]), { sql: 'SELECT board_id, name FROM boards WHERE (board_id = $1) OR (board_id = $2) ORDER BY board_id', values: [7, 9] });
  assert.deepEqual(selecting(shares, [[7, 'ann'], [9, 'bob']]), { sql: 'SELECT board, member, since FROM shares WHERE (board = $1 AND member = $2) OR (board = $3 AND member = $4) ORDER BY board, member', values: [7, 'ann', 9, 'bob'] });
  assert.deepEqual(selecting(board, []).sql, 'SELECT board_id, name FROM boards WHERE false ORDER BY board_id');
  const asked: [string, unknown[] | undefined][] = [];
  const query: Query = async (sql, values) => (asked.push([sql, values]), [{ board_id: 7, name: 'Invoices', made: new Date(0) }]);
  const seen = await inTheDatabase(query, model.state, { boards: [[7]], me: 'whole' });
  // What is read is data, as a formaldef compares it: a date is the text of it.
  assert.deepEqual(seen, { seen: { boards: [{ board_id: 7, name: 'Invoices', made: '1970-01-01T00:00:00.000Z' }] }, how: { boards: ['["7"]'] } });
  assert.deepEqual(asked, [['SELECT board_id, name FROM boards WHERE (board_id = $1) ORDER BY board_id', [7]]]);
});

test('what is observed is the state as a formaldef reads it, and how each variable was seen by who looked', async () => {
  const told = (body: unknown) => ({ call: async () => ({ status: 200, body }), header: () => {}, cookie: () => {} });
  const lookers = { requester: told([{ id: 1 }]), witnesses: { admin: told({ id: 2 }) }, query: async () => [{ board_id: 1, name: 'a' }] };
  const observed = await observe(lookers, model, { requester: { boards: 'whole' }, witnesses: { admin: { boards: [[2]] } }, db: { boards: 'whole' } });
  assert.deepEqual(observed.state, { boards: [{ id: 1 }], seenBy: { admin: { boards: [{ id: 2 }] } }, db: { boards: [{ board_id: 1, name: 'a' }] } });
  assert.deepEqual(observed.sight, { '': { boards: 'whole' }, 'seenBy.admin': { boards: ['["2"]'] }, db: { boards: 'whole' } });
  // Without a database to ask, nothing is seen in it.
  assert.deepEqual((await observe({ ...lookers, query: null }, model, { requester: {}, witnesses: {}, db: { boards: 'whole' } })).state, { seenBy: { admin: {} }, db: {} });
});

test('what was seen both before and after the call is what both moments saw: whole, or the items of both', () => {
  const before = { '': { me: 'whole' as const, boards: ['["1"]', '["2"]'], cards: 'whole' as const }, db: { boards: 'whole' as const } };
  const after = { '': { boards: ['["2"]', '["3"]'], cards: ['["4"]'] }, db: { boards: 'whole' as const }, 'seenBy.admin': { boards: 'whole' as const } };
  assert.deepEqual(seenTwice(before, after), { '': { boards: ['["2"]'], cards: ['["4"]'] }, db: { boards: 'whole' } });
});
