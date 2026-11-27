// What a case does before it calls anything, and what it is given to judge: no server.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Configuration } from '../src/configuration.ts';
import { meaningOf } from '../src/meaning.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { runCase, worldOf } from '../src/running.ts';
import { BACKGROUNDS, AGENTS, SAID, actor } from './said.ts';

const { model } = modelOf(SAID);
const { operation } = operationOf('boards/operations/CreateBoard.yml', { name: 'CreateBoard', description: 'A member makes a board.', agent: 'Member', entry: 'POST /api/boards', examples: [{ when: 'made', given: 'test/base, as member', input: { name: 'x' }, then: 201 }] }, model);

/** A configuration that counts what it was asked: nothing of it reaches a system. */
function counting(mayEmptyTheDatabase: unknown): { config: Configuration; asked: string[] } {
  const asked: string[] = [];
  const config = { api: 'http://127.0.0.1:9', mayEmptyTheDatabase, background: async (seed: string) => void asked.push(`background ${seed}`), signIn: async () => void asked.push('signIn'), refusal: { type: 'Refusal', code: () => null } };
  return { config: config as Configuration, asked };
}

test('no Background is set where the configuration does not say, as true, that the database may be emptied: whoever runs the case', async () => {
  for (const said of [false, undefined, 'no', 'yes', 1]) {
    const { config, asked } = counting(said);
    const outcome = await runCase({ config, database: null, relations: false }, model, meaningOf(''), operation, operation.cases[0]!, { run: 1, n: 1 });
    assert.match(outcome.findings.join('\n'), /^the case could not be run: the configuration does not say that the database may be emptied/, String(said));
    assert.deepEqual(asked, [], String(said));
  }
});

test('the world a formaldef reads names who calls by the name the world gives them, whatever they sign in with', () => {
  const byName = modelOf({ agents: AGENTS, backgrounds: BACKGROUNDS, world: { actors: [actor('member', 'Member', { name: 'milo', pass: 'p' }), actor('visitor', 'Visitor', null)], token: 't' } }).model;
  const as = (name: string): unknown => worldOf(byName, { ...operation.cases[0]!, given: { seed: 'test/base', actor: name } });
  assert.deepEqual(as('member'), { token: 't', actors: { member: { name: 'milo', pass: 'p' }, visitor: null }, requester: { name: 'member', pass: 'p' } });
  assert.deepEqual((as('visitor') as { requester: unknown }).requester, { name: 'visitor' });
});
