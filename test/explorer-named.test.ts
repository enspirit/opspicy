// The explorer of a suite whose cases and clauses give themselves a name: a sentence is named
// after where it stands unless it says its own, and its address is made of that name. Pure: a
// suite is built from what it says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sharedAddresses } from '../src/addresses.ts';
import { documentOf } from '../src/explorer/document.ts';
import type { Entry } from '../src/explorer/index.ts';
import { wikiOf } from '../src/explorer/wiki.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import type { Suite } from '../src/suite.ts';
import { AGENTS, BACKGROUNDS, actor, state } from './said.ts';

const { model, problems: inModel } = modelOf({
  agents: { agents: AGENTS },
  backgrounds: { backgrounds: BACKGROUNDS },
  system: { modules: [{ name: 'shared', description: 'What every module says.' }, { name: 'boards', description: 'The boards.' }] },
  world: { actors: [actor('member', 'Member'), actor('visitor', 'Visitor', null)] },
  words: [{ module: 'shared', conditions: [{ name: 'signed in', description: 'the requester is signed in', formaldef: 'boards != null', violated: 'as visitor -> 401 auth.signedOut' }] }, { module: 'boards', state: [state('boards', 'GET /api/boards')], types: '# A board.\nBoard = { id: Int }' }],
});

const written = (name: string, entry: string, example: string, more: object = {}) =>
  operationOf(
    `boards/operations/${name}.yml`,
    {
      name,
      description: `${name}, as a member.`,
      agent: 'Member',
      entry,
      ReqPre: [{ name: `${name}: signed`, description: 'the requester is signed in' }, { name: `${name}.named`, description: 'it has a name', formaldef: 'true' }],
      ReqPost: [{ description: 'it is kept', formaldef: 'true' }],
      examples: [{ name: example, when: 'a member does', given: 'test/base, as member', then: 200, and: [{ name: `${name} and more`, description: 'it also shows this', formaldef: 'true' }, { description: 'and that', formaldef: 'true' }] }],
      counterexamples: [{ name: `${name} unnamed`, when: 'it has no name', for: 'it has a name', given: 'test/base, as member', then: '400 boards.nameRequired' }, { when: 'it has no name at all', for: 'it has a name', given: 'test/base, as member', then: '400 boards.nameRequired' }],
      ...more,
    },
    model,
  );

const [create, rename] = [written('CreateBoard', 'POST /api/boards', 'happy path'), written('RenameBoard', 'PUT /api/boards', 'another path')];
const suite: Suite = { model, types: '# A board.\nBoard = { id: Int }', operations: [create.operation, rename.operation], scenarios: [], problems: [] };
const html = documentOf(wikiOf(suite, null), { css: '', script: '' }, { name: 'boards', generated: 'now', runner: 'opspicy .' });
const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]!);
const index: Entry[] = JSON.parse(html.slice(html.indexOf('id="index">') + 'id="index">'.length, html.indexOf('</script>', html.indexOf('id="index">'))));

test('the suite whose sentences name themselves reads, and no two of them are at one address', () => assert.deepEqual([inModel, create.problems, rename.problems, sharedAddresses(suite.operations, model)], [[], [], [], []]));

test('a case, a clause and a condition that say their name are at the address made of it, and the others where they stand', () => {
  const expected = [
    ...['condition-signed-in', 'clause-CreateBoard--signed', 'clause-CreateBoard-named', 'clause-CreateBoard-ReqPost-1'],
    ...['case-happy-path', 'clause-CreateBoard-and-more', 'clause-CreateBoard-examples-1-and-2', 'case-CreateBoard-unnamed', 'case-CreateBoard-counterexamples-2', 'case-CreateBoard--signed-violated'],
    ...['clause-RenameBoard--signed', 'clause-RenameBoard-named', 'case-another-path', 'clause-RenameBoard-and-more', 'clause-RenameBoard-examples-1-and-2', 'case-RenameBoard-unnamed', 'case-RenameBoard--signed-violated'],
  ];
  assert.deepEqual(expected.filter((id) => ids.filter((one) => one === id).length !== 1), []);
});

test('no address is given twice, every link leads somewhere, and the search finds each sentence once at its own', () => {
  assert.deepEqual(ids.filter((id, at) => ids.indexOf(id) !== at), []);
  const pages = html.slice(0, html.indexOf('<script type="application/json" id="meta">'));
  assert.deepEqual([...new Set([...pages.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]!))].filter((id) => !ids.includes(id)), []);
  assert.deepEqual(index.map((one) => one.h).filter((h, at, all) => all.indexOf(h) !== at), []);
  assert.deepEqual(index.filter((one) => !ids.includes(one.h)), []);
  assert.deepEqual([...html.matchAll(/ data-case="([^"]+)"/g)].map((match) => match[1]!).filter((ref) => !ids.includes(ref)), []);
  const found = (h: string): unknown => index.filter((one) => one.h === h).map((one) => [one.k, one.n, one.ctx, one.w]);
  assert.deepEqual([found('case-happy-path'), found('clause-CreateBoard-and-more'), found('clause-CreateBoard-named')], [[['Case', 'a member does', 'CreateBoard', 'example 1']], [['Clause', 'it also shows this', 'CreateBoard', 'example 1, and 1']], [['Clause', 'it has a name', 'CreateBoard', 'ReqPre 2']]]);
});
