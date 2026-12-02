// The explorer of a suite on disk: read from a directory made for the test, where every citizen
// has a line, and written as the one document a file or a server gives.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { documentAt, nameOf, optionsOf } from '../src/explorer/site.ts';
import { suiteOf } from './disk.ts';

const said = (name: string, description: string, more = ''): string => `- name: ${name}\n  description: ${description}\n${more}`;

const SUITE = suiteOf({
  'system.yml': 'modules:\n' + said('shared', 'What every module says.') + said('boards', 'The boards.'),
  'agents.yml': 'agents:\n' + said('Member', 'Somebody who signed in.'),
  'backgrounds.yml': 'backgrounds:\n' + said('test/base', 'An organisation, and its members.'),
  'world.yml': 'actors:\n  - name: member\n    description: A member.\n    is: Member\n    with: { email: m@x.example, password: a-password }\n',
  'boards/state.yml': `- name: boards\n  description: The boards who looks sees.\n  web: GET /api/boards -> Boards\n- name: rows\n  description: The boards as they are kept.\n  item: row(id)\n  db:\n    table: boards\n    attributes: [name]\n`,
  'shared/conditions.yml': '- description: the requester is signed in\n  formaldef: boards != null\n',
  'boards/functions.yml': said('board(id)', 'The board of this number.', '  formaldef: find(boards, b ~> b.id == id)\n'),
  'boards/types.elo': '# A board.\nBoard = { id: Int, name: String }\n# The boards.\nBoards = [Board]\n',
  'boards/operations/CreateBoard.yml': [
    'name: CreateBoard',
    'description: A member makes a board.',
    'agent: Member',
    'entry: POST /api/boards',
    'input: Board',
    'output: Board',
    'ReqPre:',
    '  - (x) the requester is signed in',
    '  - description: it has a name',
    '    formaldef: "input.name != \'\'"',
    'DomPost:',
    '  - description: the board is listed',
    '    formaldef: board(output.id) != null',
    'examples:',
    '  - when: a member makes one',
    '    given: test/base, as member',
    '    input: { id: 1, name: Invoices }',
    '    then: 201',
    '    and:',
    '      - description: it has its name',
    '        formaldef: board(output.id).name == input.name',
    '',
    'counterexamples:',
    '  - when: the name is empty',
    '    for: it has a name',
    '    given: test/base, as member',
    "    input: { id: 1, name: '' }",
    '    then: 400 boards.nameRequired',
    '',
  ].join('\n'),
});

const html = documentAt({ ...optionsOf([SUITE, '--name=boards', '--version=4f2c1ab']) });
const rows = [...html.matchAll(/<tr[^>]* class="citizen"[^>]*>/g)].map((match) => match[0]);
const sourceOf = (address: string): string | undefined => rows.find((row) => row.includes(address))?.match(/ data-source="([^"]+)"/)?.[1];

test('the suite the explorer is shown on reads', () => assert.doesNotMatch(html, /The specification cannot be read/));

test('every row of a citizen says where the citizen is written: its file and its line', () => {
  assert.ok(rows.length > 20);
  assert.deepEqual(rows.filter((row) => !/ data-source="[\w/.-]+\.(?:yml|elo):\d+"/.test(row)), []);
  const expected: [string, string][] = [
    ['id="function-board"', 'boards/functions.yml:1'],
    ['id="formal-mapping-function-board"', 'boards/functions.yml:1'],
    ['id="condition-shared-conditions-1"', 'shared/conditions.yml:1'],
    ['id="type-Boards"', 'boards/types.elo:4'],
    ['id="clause-CreateBoard-ReqPre-2"', 'boards/operations/CreateBoard.yml:9'],
    ['id="case-CreateBoard-examples-1"', 'boards/operations/CreateBoard.yml:15'],
    ['id="case-CreateBoard-counterexamples-1"', 'boards/operations/CreateBoard.yml:24'],
    ['id="module-boards-op-CreateBoard"', 'boards/operations/CreateBoard.yml:1'],
    ['id="home-module-boards"', 'system.yml:4'],
    ['id="actor-member"', 'world.yml:2'],
    ['id="state-boards"', 'boards/state.yml:1'],
    ['id="state-rows"', 'boards/state.yml:4'],
    ['id="states-state-rows"', 'boards/state.yml:4'],
    ['id="background-test-base"', 'backgrounds.yml:2'],
    ['id="agents-agent-Member"', 'agents.yml:2'],
  ];
  for (const [address, source] of expected) assert.equal(sourceOf(address), source, address);
});

test('the page of a citizen says where it is written too', () => {
  assert.match(html, /<section class="page" id="op-CreateBoard" data-kind="Operation" data-nav="module-boards" data-source="boards\/operations\/CreateBoard\.yml:1">/);
  assert.match(html, /<section class="page" id="module-boards" data-kind="Module" data-source="system\.yml:4">/);
  assert.match(html, /<section class="page" id="agent-Member" data-kind="Agent" data-nav="agents" data-source="agents\.yml:2">/);
});

test('every link of the document leads somewhere, those inside Elo among them, and no address is given twice', () => {
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(ids.filter((id, at) => ids.indexOf(id) !== at), []);
  const written = html.slice(0, html.indexOf('<script type="application/json" id="meta">'));
  assert.deepEqual([...new Set([...written.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]))].filter((id) => !ids.includes(id)), []);
  assert.match(html, /<a class="ref" href="#function-board">board<\/a>\(output<span class="e-member">\.id<\/span>\)/);
  assert.match(html, /<a class="ref" href="#type-Board">Board<\/a>\]/);
});

test('the page says the name it was given, or that of its directory, and never what an actor signs in with', () => {
  assert.match(html, /<script type="application\/json" id="meta">\{"name":"boards","version":"4f2c1ab","generated":"[^"]+","runner":"opspicy [^"]+","run":null\}<\/script>/);
  assert.match(documentAt({ ...optionsOf([SUITE]) }), /id="meta">\{"name":"opspicy-[^"]+","generated"/);
  assert.doesNotMatch(html, /a-password|m@x\.example/);
});

test('a specification that names its system is named after it, unless it is given a name: the page and the API it is served with say the same', () => {
  const named = mkdtempSync(join(tmpdir(), 'opspicy-'));
  cpSync(SUITE, named, { recursive: true });
  writeFileSync(join(named, 'specification', 'system.yml'), 'name: Board keeper\ndescription: Boards of emails.\n');
  assert.equal(nameOf(named), 'Board keeper');
  assert.match(documentAt(optionsOf([named])), /id="meta">\{"name":"Board keeper","generated"/);
  // Given a name, it keeps the notes under it, and goes by the name of its system still.
  const given = documentAt(optionsOf([named, '--name=boards']));
  assert.match(given, /id="meta">\{"name":"boards","generated"/);
  assert.match(given, /<a class="brand" href="#home"><i aria-hidden="true"><\/i>Board keeper<\/a>/);
});
