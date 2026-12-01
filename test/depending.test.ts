// What an area depends on, derived from what a suite says, and the two drawings of it. Pure: a
// suite is built from what it says; nothing is read from disk, and nothing is drawn in a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aroundOf, dependenciesOf } from '../src/explorer/depending.ts';
import type { Dependencies } from '../src/explorer/depending.ts';
import { areasDrawn, detailDrawn, namesDrawn } from '../src/explorer/diagrams.ts';
import { refsOf } from '../src/explorer/elo.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import type { Operation } from '../src/suite.ts';
import { SAID, state, word } from './said.ts';

const area = (name: string) => ({ name, description: `What ${name} is about.` });

// Three subjects and what every area says. Boards and members each have a word that reads their
// state; nothing but an operation of boards reads `emails`.
const { model, problems } = modelOf({
  ...SAID,
  areas: { areas: ['_shared', 'boards', 'emails', 'members'].map(area) },
  state: { state: [state('boards', 'GET /api/boards', { item: 'board(id)' }), state('members', 'GET /api/members'), state('emails', 'GET /api/emails')] },
  words: [
    { area: '_shared', conditions: [{ description: 'the requester is signed in', formaldef: 'input != null' }] },
    { area: 'boards', predicates: [word('seesBoard(id)', 'any(boards, b ~> b.id == id)')], types: '# A board.\nBoard = { id: Int }' },
    { area: 'emails', conditions: [{ description: 'the board is seen', formaldef: 'seesBoard(input.id)' }] },
    { area: 'members', functions: [word('membersTold', 'members')], types: '# A member, and their board.\nMember = { id: Int, board: Board }' },
  ],
});

const specified = (file: string, said: Record<string, unknown>): Operation => {
  const read = operationOf(file, { agent: 'Member', description: 'Does something.', ...said }, model);
  assert.deepEqual(read.problems, []);
  return read.operation;
};

const operations = [
  specified('boards/operations/CreateBoard.yml', {
    name: 'CreateBoard',
    entry: 'POST /api/boards',
    input: 'Board',
    output: 'Board',
    ReqPre: ['(x) the requester is signed in'],
    ReqPost: [{ '(x) it is listed': 'seesBoard(output.id)' }],
    examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { id: 1 }, then: 201, and: [{ 'the members stay': 'members == old.members' }, { 'no email comes': 'emails == null' }] }],
  }),
  specified('members/observations/ListMembers.yml', { name: 'ListMembers', entry: 'GET /api/members', output: 'Member', ReqPost: [{ '(x) they see their board': 'seesBoard(1)' }] }),
  specified('members/observations/CountMembers.yml', { name: 'CountMembers', entry: 'GET /api/members/count', input: 'Board', ReqPre: ['(x) the board is seen'], ReqPost: [{ '(x) there are boards': 'count(boards) > 0' }] }),
];

const dependencies = (): Dependencies => dependenciesOf(model, operations, refsOf(model));
const told = ({ uses }: Dependencies): string[] => uses.map((one) => `${one.from.name} -> ${one.to.area}/${one.to.name} (${one.through})`).sort();

test('the small suite is read', () => assert.deepEqual(problems, []));

test('a state is held by the area whose predicates and functions read it; where none does, by the one area whose operations do', () => {
  const { holders, readers } = dependencies();
  assert.deepEqual(Object.fromEntries(holders), { boards: 'boards', members: 'members', emails: 'boards' });
  assert.deepEqual(readers.get('emails'), ['boards']);
});

test('a state that the words of two areas read is held by nobody, and reading it makes nobody depend', () => {
  const both = modelOf({ ...SAID, areas: { areas: ['boards', 'members'].map(area) }, state: { state: [state('boards', 'GET /api/boards')] }, words: [{ area: 'boards', functions: [word('all', 'boards')] }, { area: 'members', functions: [word('theirs', 'boards')] }] }).model;
  const found = dependenciesOf(both, [], refsOf(both));
  assert.equal(found.holders.get('boards'), null);
  assert.deepEqual(found.readers.get('boards'), ['boards', 'members']);
  assert.deepEqual(found.uses, []);
});

test('an area depends on another by a name, a condition, a type or a state, and never on itself', () => {
  assert.deepEqual(told(dependencies()), [
    'CountMembers -> boards/boards (state)',
    'CountMembers -> emails/the board is seen (condition)',
    'CreateBoard -> _shared/the requester is signed in (condition)',
    'CreateBoard -> members/members (state)',
    'ListMembers -> boards/seesBoard (name)',
    'Member -> boards/Board (type)',
    'CountMembers -> boards/Board (type)',
    'the board is seen -> boards/seesBoard (name)',
  ].sort());
});

test('what an operation reaches through a condition is told apart: the condition names it', () => {
  const { reaches } = dependencies();
  assert.deepEqual(reaches.map((one) => `${one.from.name} -> ${one.to.name}, saying "${one.by.name}"`), ['CountMembers -> seesBoard, saying "the board is seen"']);
});

test('the areas are in a row, those that depend on others first; what goes against it closes a cycle', () => {
  const { order, against, between } = dependencies();
  assert.deepEqual(order, ['members', 'emails', 'boards', '_shared']);
  assert.deepEqual([...against], ['boards>members']);
  assert.deepEqual(between.map((one) => `${one.from}>${one.to}`).sort(), ['boards>_shared', 'boards>members', 'emails>boards', 'members>boards', 'members>emails']);
});

test('areas that do not depend on each other are in the order of their names, and nothing is against it', () => {
  const alone = modelOf({ ...SAID, areas: { areas: ['zebras', 'boards'].map(area) } }).model;
  const found = dependenciesOf(alone, [], refsOf(alone));
  assert.deepEqual(found.order, ['boards', 'zebras']);
  assert.equal(found.against.size, 0);
});

test('what is around an area is the dependencies it is an end of, in the order of all, and what goes against it there still does', () => {
  const emails = aroundOf(dependencies(), 'emails');
  assert.deepEqual(emails.order, ['members', 'emails', 'boards']);
  assert.deepEqual(emails.between.map((one) => `${one.from}>${one.to}`).sort(), ['emails>boards', 'members>emails']);
  assert.equal(emails.against.size, 0);
  assert.deepEqual(told(emails), ['CountMembers -> emails/the board is seen (condition)', 'the board is seen -> boards/seesBoard (name)']);
  const boards = aroundOf(dependencies(), 'boards');
  assert.deepEqual(boards.order, ['members', 'emails', 'boards', '_shared']);
  assert.deepEqual([...boards.against], ['boards>members']);
  assert.deepEqual(boards.between.map((one) => `${one.from}>${one.to}`).sort(), ['boards>_shared', 'boards>members', 'emails>boards', 'members>boards']);
});

const AREAS = [
  { name: '_shared', title: 'Shared', operations: 0, holds: [] },
  { name: 'boards', title: 'Boards', operations: 1, holds: ['boards', 'emails'] },
  { name: 'emails', title: 'Emails', operations: 0, holds: [] },
  { name: 'members', title: 'Members', operations: 2, holds: ['members'] },
];

test('the areas are drawn in their order, an arc for each dependency: dashed where it only reads a state, apart where it goes against the order', () => {
  const svg = areasDrawn(AREAS, dependencies());
  assert.deepEqual([...svg.matchAll(/<text class="dep-name"[^>]*>([^<]*)</g)].map((match) => match[1]), ['Members', 'Emails', 'Boards', 'Shared']);
  assert.equal([...svg.matchAll(/<g class="dep-arc/g)].length, 5);
  assert.match(svg, /<g class="dep-arc state against" data-from="boards" data-to="members"><title>boards depends on members: 1 citizen, by reading its state alone, against the order: a cycle<\/title>/);
  assert.match(svg, /<g class="dep-arc" data-from="members" data-to="boards"><title>members depends on boards: 3 citizens<\/title>/);
  assert.match(svg, /<a class="dep-node" href="#area-boards" data-area="boards">[\s\S]*?1 operation · holds boards, emails</);
  assert.match(svg, /aria-label="The areas, those that depend on others first: 5 dependencies, 1 against the order\."/);
});

test('each operation that names a predicate or a function of another area is joined to it, and what it reaches through a condition is not', () => {
  const svg = namesDrawn(dependencies(), { title: (name) => name, written: (anchor) => (anchor === 'predicate-seesBoard' ? 'seesBoard(id)' : anchor) });
  assert.deepEqual([...svg.matchAll(/<g class="dep-wire" data-from="([^"]*)" data-to="([^"]*)"/g)].map((match) => `${match[1]} ${match[2]}`), ['op-ListMembers predicate-seesBoard']);
  assert.match(svg, /<a class="dep-row" href="#op-ListMembers" data-dep="op-ListMembers">/);
  assert.match(svg, /<a class="dep-row" href="#predicate-seesBoard" data-dep="predicate-seesBoard">[\s\S]*?seesBoard\(id\)<\/text><text class="dep-count"[^>]*>1</);
  assert.doesNotMatch(svg, /CountMembers/);
});

test('a suite where no operation names the word of another area has no drawing of names', () => {
  const alone = modelOf({ ...SAID, areas: { areas: ['boards'].map(area) } }).model;
  assert.equal(namesDrawn(dependenciesOf(alone, [], refsOf(alone)), { title: (name) => name, written: (anchor) => anchor }), '');
});

test('drawn for one area, the drawing is of what is around it, and says which area it is', () => {
  const svg = areasDrawn(AREAS, aroundOf(dependencies(), 'emails'), 'emails');
  assert.deepEqual([...svg.matchAll(/<text class="dep-name"[^>]*>([^<]*)</g)].map((match) => match[1]), ['Members', 'Emails', 'Boards']);
  assert.deepEqual([...svg.matchAll(/<g class="dep-arc[^"]*" data-from="([^"]*)" data-to="([^"]*)"/g)].map((match) => `${match[1]}>${match[2]}`).sort(), ['emails>boards', 'members>emails']);
  assert.match(svg, /<a class="dep-node here" href="#area-emails" data-area="emails" aria-current="page">/);
  assert.equal([...svg.matchAll(/aria-current/g)].length, 1);
  assert.match(svg, /aria-label="Emails and the areas it is joined to, those that depend on others first: 2 dependencies, none against the order\."/);
});

const NAMING = { title: (name: string) => name, written: (anchor: string) => (anchor === 'predicate-seesBoard' ? 'seesBoard(id)' : anchor) };
const wired = (svg: string): string[] => [...svg.matchAll(/<g class="(dep-wire[^"]*)" data-from="([^"]*)" data-to="([^"]*)"/g)].map((match) => `${match[2]} ${match[3]}${match[1]?.includes('state') ? ' (state)' : ''}`).sort();

test('an area in detail is every citizen that depends, joined to what it depends on, whatever it goes through', () => {
  const svg = detailDrawn(aroundOf(dependencies(), 'emails'), NAMING, 'emails');
  // An operation of members says its condition, and the condition names a predicate of boards: the condition is one row, at an end of both.
  assert.deepEqual(wired(svg), ['condition-emails-conditions-1 predicate-seesBoard', 'op-CountMembers condition-emails-conditions-1']);
  assert.equal([...svg.matchAll(/<a class="dep-row" href="#condition-emails-conditions-1"/g)].length, 1);
  assert.match(svg, /<text class="dep-word condition"[^>]*>the board is seen<\/text>/);
  assert.match(svg, /<text class="dep-word predicate"[^>]*>seesBoard\(id\)<\/text><text class="dep-count"[^>]*>1</);
  // An area is one box, whatever depends on it and whatever it depends on; the one the drawing is about is told apart.
  assert.deepEqual([...svg.matchAll(/<text class="dep-name"[^>]*>([^<]*)</g)].map((match) => match[1]), ['members', 'emails', 'boards']);
  assert.equal([...svg.matchAll(/<rect class="dep-box/g)].length, 3);
  assert.equal([...svg.matchAll(/<rect class="dep-box here"/g)].length, 1);
  assert.match(svg, /<svg class="dep dep-detail"[^>]*aria-label="emails in detail: 2 citizens joined to the 2 citizens of another area they depend on\."/);
});

test('in detail, a state read with no name in between is a row of the area that holds it, and its wire is dashed', () => {
  const svg = detailDrawn(aroundOf(dependencies(), 'members'), NAMING, 'members');
  assert.deepEqual(wired(svg).filter((one) => one.endsWith('(state)')), ['op-CountMembers state-boards (state)', 'op-CreateBoard state-members (state)']);
  assert.match(svg, /<a class="dep-row" href="#state-members" data-dep="state-members">[\s\S]*?<text class="dep-word state"[^>]*>members<\/text>/);
});

test('a sentence that a row has no room for is cut, and told whole to who points at it', () => {
  const long = 'the requester is signed in, and is an administrator of the organisation';
  const use = { from: { anchor: 'op-CreateBoard', kind: 'operation' as const, name: 'CreateBoard', area: 'boards' }, to: { anchor: 'condition-x', kind: 'condition' as const, name: long, area: '_shared' }, through: 'condition' as const };
  const svg = detailDrawn({ ...dependencies(), uses: [use], order: ['boards', '_shared'] }, NAMING, 'boards');
  assert.match(svg, /<a class="dep-row" href="#condition-x" data-dep="condition-x"><title>the requester is signed in, and is an administrator of the organisation<\/title>/);
  assert.match(svg, /<text class="dep-word condition"[^>]*>the requester is signed in, and is…<\/text>/);
});

test('a box is in parts, as that of an object diagram: a line and a name over its rows of each kind, in one order', () => {
  const svg = detailDrawn(aroundOf(dependencies(), 'boards'), NAMING, 'boards');
  /** What the drawing writes, top to bottom: the title of a box, then its parts and their rows. */
  const written = [...svg.matchAll(/<text class="dep-(name|part|word)[^"]*" x="[\d.]+" y="([\d.]+)">([^<]*)</g)].sort((a, b) => Number(a[2]) - Number(b[2])).map((match) => `${match[1] === 'name' ? '# ' : match[1] === 'part' ? '- ' : '    '}${match[3]}`);
  // Each area once, in the order of the areas: what it holds first, then what it says of it, what it says with it, and what it does.
  assert.deepEqual(written, [
    '# members', '- State', '    members', '- Types', '    Member', '- Operations', '    ListMembers', '    CountMembers',
    '# emails', '- Conditions', '    the board is seen',
    '# boards', '- State', '    boards', '- Predicates', '    seesBoard(id)', '- Types', '    Board', '- Operations', '    CreateBoard',
    '# _shared', '- Conditions', '    the requester is signed in',
  ]);
  // A line is over each part, as wide as its box.
  assert.equal([...svg.matchAll(/<line class="dep-rule"/g)].length, [...svg.matchAll(/<text class="dep-part"/g)].length);
  const [, from = '', to = ''] = /<line class="dep-rule" x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/.exec(svg) ?? [];
  assert.equal(Math.round(Number(to) - Number(from)), Number(/<rect class="dep-box[^"]*" x="[\d.]+" y="[\d.]+" width="(\d+)"/.exec(svg)?.[1]));
  // What goes against the order of the areas goes up, at the other side, and is told apart: boards reads the state of members, above it.
  assert.match(svg, /<g class="dep-wire state against" data-from="op-CreateBoard" data-to="state-members">/);
  assert.equal([...svg.matchAll(/<g class="dep-wire[^"]* against"/g)].length, 1);
});
