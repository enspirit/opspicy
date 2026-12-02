// How the state is observed: what a case looks at, and how each mechanism shows it. The plan is
// a table of cases; the front door is the keeper of boards, over the wire; the database is asked
// statements, which are what it is held to.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelOf } from '../src/modelling.ts';
import { inTheDatabase, observe, planOf, selecting, throughTheFrontDoor, toldBy } from '../src/observing.ts';
import type { Decides, Query } from '../src/observing.ts';
import { mustOnly } from '../src/planning.ts';
import { readByCase } from '../src/reach.ts';
import { operationOf } from '../src/reading.ts';
import { browser } from '../src/world.ts';
import type { Called } from '../src/world.ts';
import { SAID, kept, keeping, state } from './said.ts';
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
  ...keeping([
      state('me', 'GET /api/me'),
      { name: 'boards', description: 'The boards.', item: 'board(id)', web: { boards: 'GET /api/boards', 'board(id)': 'GET /api/boards/:id' }, db: { table: 'boards', key: ['board_id'], attributes: ['name'] } },
      state('cards', 'GET /api/cards', { item: 'card(id)' }),
      { name: 'shares', description: 'Who sees which board.', item: 'share(board, member)', db: { table: 'shares', attributes: ['since'] } },
  ]),
});

/** An operation that says these clauses; what its cases read, and what a fast run is given of it. */
const kase = (more: Record<string, unknown>) => {
  const { operation } = operationOf('boards/operations/X.yml', { name: 'X', description: 'x', agent: 'Member', entry: 'POST /x', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }], ...more }, model);
  return { operation, read: readByCase(operation, operation.cases[0]!, model), fast: readByCase(mustOnly(operation), operation.cases[0]!, model) };
};
const given = (said: Record<string, unknown>): Decides => (source) => source.split('.').reduce<unknown>((value, name) => (value as Record<string, unknown> | undefined)?.[name], said);
const complete = { complete: true };
const fast = { complete: false };

test('the state of the test reads', () => assert.deepEqual(problems, []));

test('a case looks at what it reads, through the eyes it reads it with, by the narrowest that says it: an item by its key, a variable whole', () => {
  const { read } = kase({
    ReqPre: [{ description: 'it is theirs', formaldef: 'board(input.id).owner == me.name' }],
    ReqPost: [{ description: 'it is renamed', formaldef: 'board(input.id).name == input.name && seenBy.admin.board(input.id).name == input.name' }, { description: 'no card is touched', formaldef: 'cards == old.cards' }, { description: 'the row says so', formaldef: 'db.board(input.id).name == input.name' }],
  });
  const plan = planOf(read, model, ['admin'], given({ input: { id: 7 } }), complete);
  assert.deepEqual(plan, { requester: { me: 'whole', boards: [[7]], cards: 'whole' }, witnesses: { admin: { boards: [[7]] } }, db: { boards: [[7]] } });
});

test('a key that gives a list has each of them looked at; a variable is asked once, by every key that names an item of it', () => {
  const { read } = kase({ ReqPost: [{ description: 'each is shared', formaldef: 'all(input.ids, id ~> db.share(id, input.member) != null)' }, { description: 'the other is as it was', formaldef: 'board(input.other) == old.board(input.other)' }] });
  const plan = planOf(read, model, [], given({ input: { ids: [7, 8, 7], member: 'ann', other: 8 } }), complete);
  assert.deepEqual(plan.requester, { boards: [[8]] });
  assert.deepEqual(plan.db, { shares: [[7, 'ann'], [8, 'ann']] });
});

test('an item whose key gives nothing now is not looked at; one that cannot be decided has its variable looked at whole', () => {
  const { read } = kase({ DomPost: [{ description: 'it is made', formaldef: 'board(output.id) != null' }, { description: 'it is shared', formaldef: "db.share(output.id, 'ann') != null" }] });
  const before = planOf(read, model, [], given({ input: {} }), complete);
  assert.deepEqual(before, { requester: {}, witnesses: {}, db: {} });
  const after = planOf(read, model, [], (source) => (source === 'output.id' ? 9 : 'ann'), complete);
  assert.deepEqual(after, { requester: { boards: [[9]] }, witnesses: {}, db: { shares: [[9, 'ann']] } });
  const undecided = planOf(read, model, [], () => { throw new Error('no'); }, complete);
  assert.deepEqual(undecided.requester, { boards: 'whole' });
});

test('a (+) clause is read by the complete run only: the fast run is given the operation without it, and looks neither at what it reads nor behind the front door', () => {
  const { read, fast: fastRead } = kase({ ReqPost: [{ description: 'it is renamed', formaldef: 'board(input.id).name == input.name' }, { description: 'the row says so', formaldef: 'db.board(input.id).name == input.name' }] });
  assert.deepEqual(planOf(read, model, [], given({ input: { id: 7 } }), complete), { requester: { boards: [[7]] }, witnesses: {}, db: { boards: [[7]] } });
  assert.deepEqual(planOf(fastRead, model, [], given({ input: { id: 7 } }), fast), { requester: { boards: [[7]] }, witnesses: {}, db: {} });
});

test('a case that reads what was observed whole looks at every state, whole, through every mechanism that shows it, the database only in the complete run', () => {
  const all = { requester: { me: 'whole', boards: 'whole', cards: 'whole' }, witnesses: { admin: { me: 'whole', boards: 'whole', cards: 'whole' } }, db: { boards: 'whole', shares: 'whole' } };
  const whole = kase({ ReqPost: [{ description: 'nothing moved', formaldef: 'nothingChanged' }] });
  assert.deepEqual(planOf(whole.read, model, ['admin'], given({}), complete), all);
  assert.deepEqual(planOf(whole.fast, model, ['admin'], given({}), fast), { ...all, db: {} });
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
  assert.deepEqual([keyed, asked()], [{ boards: [{ id: 1, name: 'Invoices' }] }, ['/api/boards/1 200', '/api/boards/99 404']]);
  const whole = await throughTheFrontDoor(member, model.state, { boards: 'whole' });
  assert.deepEqual([whole, asked()], [{ boards: [{ id: 1, name: 'Invoices' }] }, ['/api/boards 200']]);
  // A state that says no route for one item is told whole, whatever is asked of it; one nobody asks of is not asked.
  const cards = await throughTheFrontDoor(member, [{ ...model.state[1]!, web: { path: '/api/boards' } }], { boards: [[1]], me: 'whole' });
  assert.deepEqual([cards, asked()], [{ boards: [{ id: 1, name: 'Invoices' }] }, ['/api/boards 200']]);
  // Somebody the front door refuses is told nothing: no item is there for them.
  const visitor = browser({ api: keeper.origin } as never, '10.0.0.1');
  assert.deepEqual(await throughTheFrontDoor(visitor, model.state, { boards: [[1]] }), { boards: [] });
  assert.deepEqual(await throughTheFrontDoor(visitor, model.state, { boards: 'whole' }), { boards: null });
  await keeper.close();
});

test('two states one route tells are asked of it once, each the member of what it tells that the state is', async () => {
  const calls: string[] = [];
  const told = { call: async (_method: string, path: string) => (calls.push(path), { status: 200, body: { emails: [{ id: 1 }], counts: { todo: 1 } } }), header: () => {}, cookie: () => {} };
  const { model: two } = modelOf({ words: [kept([state('emails', 'GET /api/emails -> Box.emails', { item: 'email(id)' }), state('counts', 'GET /api/emails -> Box.counts'), state('gone', 'GET /api/emails -> Box.nothing.at.all')])] });
  const seen = await throughTheFrontDoor(told, two.state, { emails: 'whole', counts: 'whole', gone: 'whole' });
  assert.deepEqual([seen, calls], [{ emails: [{ id: 1 }], counts: { todo: 1 }, gone: null }, ['/api/emails']]);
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
  assert.deepEqual(seen, { boards: [{ board_id: 7, name: 'Invoices', made: '1970-01-01T00:00:00.000Z' }] });
  assert.deepEqual(asked, [['SELECT board_id, name FROM boards WHERE (board_id = $1) ORDER BY board_id', [7]]]);
});

test('what is observed is the state as a formaldef reads it, as who calls and as whoever looks on are told it, and the database', async () => {
  const told = (body: unknown) => ({ call: async () => ({ status: 200, body }), header: () => {}, cookie: () => {} });
  const lookers = { requester: told([{ id: 1 }]), witnesses: { admin: told({ id: 2 }) }, query: async () => [{ board_id: 1, name: 'a' }] };
  const observed = await observe(lookers, model, { requester: { boards: 'whole' }, witnesses: { admin: { boards: [[2]] } }, db: { boards: 'whole' } });
  assert.deepEqual(observed, { boards: [{ id: 1 }], seenBy: { admin: { boards: [{ id: 2 }] } }, db: { boards: [{ board_id: 1, name: 'a' }] } });
  // Without a database to ask, nothing is seen in it.
  assert.deepEqual(await observe({ ...lookers, query: null }, model, { requester: {}, witnesses: {}, db: { boards: 'whole' } }), { seenBy: { admin: {} }, db: {} });
});
