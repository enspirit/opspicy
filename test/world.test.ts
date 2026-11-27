// What the runner sees of the world, and how it reaches the database: a table of what a route
// of the state tells, and a database that goes away, which is a real socket of this machine.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toldBy } from '../src/world.ts';

const boards = { name: 'boards', path: '/api/boards' };

test('a route of the state tells what it answers, and nothing where it refuses who asks', () => {
  const cases: [number, unknown, unknown][] = [[200, [{ id: 1 }], [{ id: 1 }]], [200, null, null], [401, { code: 'auth.signedOut' }, null], [403, { code: 'auth.adminOnly' }, null], [404, 'Not found', null], [204, null, null], [302, null, null]];
  for (const [status, body, told] of cases) assert.deepEqual(toldBy(boards, { status, body }), told, String(status));
});

test('a route of the state that fails told nothing: the state could not be observed, and that is not a state', () => {
  for (const status of [500, 502, 503]) assert.throws(() => toldBy(boards, { status, body: { error: 'It broke.' } }), new RegExp(`^Error: the state "boards" could not be observed: GET /api/boards answered ${status}$`));
});
