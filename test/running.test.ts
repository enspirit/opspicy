// What a case does before it calls anything, and what it is given to judge: no server.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Configuration } from '../src/configuration.ts';
import { meaningOf } from '../src/meaning.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { callersOf, runCase, worldOf } from '../src/running.ts';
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
    const outcome = await runCase({ config, database: null, complete: false }, model, meaningOf(''), operation, operation.cases[0]!, { run: 1, n: 1 });
    assert.match(outcome.findings.join('\n'), /^the case could not be run: the configuration does not say that the database may be emptied/, String(said));
    assert.deepEqual(asked, [], String(said));
  }
});

test('the world a formaldef reads names who calls by the name the world gives them, whatever they sign in with', () => {
  const byName = modelOf({ agents: { agents: AGENTS }, backgrounds: { backgrounds: BACKGROUNDS }, world: { actors: [actor('member', 'Member', { name: 'milo', pass: 'p' }), actor('visitor', 'Visitor', null)], token: 't' } }).model;
  const as = (name: string): unknown => worldOf(byName, { ...operation.cases[0]!, given: { seed: 'test/base', actor: name } });
  assert.deepEqual(as('member'), { token: 't', actors: { member: { name: 'milo', pass: 'p' }, visitor: null }, requester: { name: 'member', pass: 'p' } });
  assert.deepEqual((as('visitor') as { requester: unknown }).requester, { name: 'visitor' });
});

test('who calls and whoever looks on are somebody of the world: a name it does not have is nobody, whatever every record has under it', async () => {
  const looking = operationOf('f.yml', { name: 'X', description: 'x', agent: 'Member', entry: 'POST /x', ReqPost: [{ description: 'others see it', formaldef: 'seenBy.admin.boards != null && seenBy.visitor.boards == null' }], examples: [{ when: 'made', given: 'test/base, as member', then: 201 }] }, model).operation;
  const as = (actor: string, of = looking) => ({ ...of.cases[0]!, given: { seed: 'test/base', actor } });
  assert.deepEqual(callersOf(model, looking, as('member')), { requester: ['member', { email: 'member@x.example', password: 'p' }], witnesses: [['admin', { email: 'admin@x.example', password: 'p' }], ['visitor', null]] });
  for (const nobody of ['ghost', 'constructor', 'toString', '__proto__']) assert.throws(() => callersOf(model, looking, as(nobody)), new RegExp(`nobody is called "${nobody}" in the world`), nobody);
  const eyes = operationOf('f.yml', { name: 'X', description: 'x', agent: 'Member', entry: 'POST /x', ReqPost: [{ description: 'others see it', formaldef: 'seenBy.constructor.boards != null' }], examples: [{ when: 'made', given: 'test/base, as member', then: 201 }] }, model).operation;
  assert.throws(() => callersOf(model, eyes, as('member', eyes)), /nobody is called "constructor" in the world/);
  const { config, asked } = counting(true);
  const outcome = await runCase({ config, database: null, complete: false }, model, meaningOf(''), operation, as('constructor', operation), { run: 1, n: 1 });
  assert.deepEqual([outcome.findings, asked], [['the case could not be run: nobody is called "constructor" in the world'], []]);
});

test('a sign-in that fails is told by who could not be signed in, and by nothing the configuration threw', async () => {
  const { config } = counting(true);
  const thrown = new Error('member@x.example cannot sign in with p4ssword: 401 {"token":"t0ken"}');
  const failing: Configuration[] = [{ ...config, signIn: async () => Promise.reject(thrown) }, { ...config, signIn: () => { throw thrown; } }];
  for (const one of failing) {
    const outcome = await runCase({ config: one, database: null, complete: false }, model, meaningOf(''), operation, operation.cases[0]!, { run: 1, n: 1, listening: true });
    assert.deepEqual(outcome.findings, ['the case could not be run: "member" could not be signed in']);
    assert.doesNotMatch(JSON.stringify(outcome), /p4ssword|t0ken|cannot sign in/);
  }
});
