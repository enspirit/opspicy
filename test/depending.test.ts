// What a module depends on, derived from what a suite says, and the two drawings of it. Pure: a
// suite is built from what it says; nothing is read from disk, and nothing is drawn in a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aroundOf, dependenciesOf } from '../src/explorer/depending.ts';
import type { Dependencies } from '../src/explorer/depending.ts';
import { modulesDrawn, detailDrawn, namesDrawn } from '../src/explorer/diagrams.ts';
import { refsOf } from '../src/explorer/elo.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import type { Operation } from '../src/suite.ts';
import { SAID, state, word } from './said.ts';

const module = (name: string) => ({ name, description: `What ${name} is about.` });

// Three subjects and what every module says. Boards and members each have a word that reads their
// state; nothing but an operation of boards reads `emails`.
const { model, problems } = modelOf({
  ...SAID,
  system: { modules: ['shared', 'boards', 'emails', 'members'].map(module) },
  words: [
    { module: 'shared', conditions: [{ description: 'the requester is signed in', formaldef: 'input != null' }] },
    { module: 'boards', state: [state('boards', 'GET /api/boards', { item: 'board(id)' }), state('emails', 'GET /api/emails')], predicates: [word('seesBoard(id)', 'any(boards, b ~> b.id == id)')], types: '# A board.\nBoard = { id: Int }' },
    { module: 'emails', conditions: [{ description: 'the board is seen', formaldef: 'seesBoard(input.id)' }] },
    { module: 'members', state: [state('members', 'GET /api/members')], functions: [word('membersTold', 'members')], types: '# A member, and their board.\nMember = { id: Int, board: Board }' },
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
    ReqPost: [{ description: 'it is listed', formaldef: 'seesBoard(output.id)' }, { description: 'the members stay', formaldef: 'members == old.members' }],
    // What its example alone also shows, and the input it computes, name a function of `members`: they are of the test, and make nothing depend.
    examples: [{ when: 'a member makes one', given: 'test/base, as member', input: '{ id: count(membersTold) }', then: 201, and: [{ description: 'the members are told', formaldef: 'membersTold != null' }, { description: 'no email comes', formaldef: 'emails == null' }] }],
  }),
  specified('members/observations/ListMembers.yml', { name: 'ListMembers', entry: 'GET /api/members', output: 'Member', ReqPost: [{ description: 'they see their board', formaldef: 'seesBoard(1)' }] }),
  specified('members/observations/CountMembers.yml', { name: 'CountMembers', entry: 'GET /api/members/count', input: 'Board', ReqPre: ['(x) the board is seen'], ReqPost: [{ description: 'there are boards', formaldef: 'count(boards) > 0' }] }),
];

const dependencies = (): Dependencies => dependenciesOf(model, operations, refsOf(model));
const told = ({ uses }: Dependencies): string[] => uses.map((one) => `${one.from.name} -> ${one.to.module}/${one.to.name} (${one.through})`).sort();

test('the small suite is read', () => assert.deepEqual(problems, []));

test('a state is held by the module that says it, and reading it from another makes that one depend', () => {
  const both = modelOf({ ...SAID, system: { modules: ['boards', 'members'].map(module) }, words: [{ module: 'boards', state: [state('boards', 'GET /api/boards')], functions: [word('all', 'boards')] }, { module: 'members', functions: [word('theirs', 'boards')] }] }).model;
  assert.deepEqual(both.state.map((one) => [one.name, one.module]), [['boards', 'boards']]);
  assert.deepEqual(told(dependenciesOf(both, [], refsOf(both))), ['theirs -> boards/boards (state)']);
});

test('a module depends on another by a name, a condition, a type or a state, and never on itself', () => {
  assert.deepEqual(told(dependencies()), [
    'CountMembers -> boards/boards (state)',
    'CountMembers -> emails/the board is seen (condition)',
    'CreateBoard -> shared/the requester is signed in (condition)',
    'CreateBoard -> members/members (state)',
    'ListMembers -> boards/seesBoard (name)',
    'Member -> boards/Board (type)',
    'CountMembers -> boards/Board (type)',
    'the board is seen -> boards/seesBoard (name)',
  ].sort());
});

test('where a citizen is used is told within its module too, which makes no module depend', () => {
  const said = ({ mentions }: Dependencies): string[] => mentions.map((one) => `${one.from.name} -> ${one.to.name} (${one.through})`);
  // The predicate of boards reads the state of boards, and the operation of boards names it and exchanges its type: all at home in one module.
  for (const one of ['seesBoard -> boards (state)', 'CreateBoard -> seesBoard (name)', 'CreateBoard -> Board (type)']) assert.ok(said(dependencies()).includes(one), one);
  assert.ok(!told(dependencies()).some((one) => one.startsWith('seesBoard -> boards/boards')));
  // Every dependency of a module on another is one of them.
  const all = dependencies();
  assert.deepEqual(all.uses.filter((one) => !all.mentions.includes(one)), []);
});

test('the cases of an operation make nothing depend: what an example alone also shows, and the input a case computes, are of its test', () => {
  const [created] = operations;
  assert.deepEqual([created?.cases[0]?.input, created?.cases[0]?.and.map((one) => one.formaldef)], ['{ id: count(membersTold) }', ['membersTold != null', 'emails == null']]);
  assert.deepEqual(told(dependencies()).filter((one) => one.startsWith('CreateBoard ')), ['CreateBoard -> members/members (state)', 'CreateBoard -> shared/the requester is signed in (condition)']);
});

test('what an operation reaches through a condition is told apart: the condition names it', () => {
  const { reaches } = dependencies();
  assert.deepEqual(reaches.map((one) => `${one.from.name} -> ${one.to.name}, saying "${one.by.name}"`), ['CountMembers -> seesBoard, saying "the board is seen"']);
});

test('the modules are in a row, those that depend on others first; what goes against it closes a cycle', () => {
  const { order, against, between } = dependencies();
  assert.deepEqual(order, ['members', 'emails', 'boards', 'shared']);
  assert.deepEqual([...against], ['boards>members']);
  assert.deepEqual(between.map((one) => `${one.from}>${one.to}`).sort(), ['boards>members', 'boards>shared', 'emails>boards', 'members>boards', 'members>emails']);
});

test('modules that do not depend on each other are in the order of their names, and nothing is against it', () => {
  const alone = modelOf({ ...SAID, system: { modules: ['zebras', 'boards'].map(module) } }).model;
  const found = dependenciesOf(alone, [], refsOf(alone));
  assert.deepEqual(found.order, ['boards', 'zebras']);
  assert.equal(found.against.size, 0);
});

test('what is around a module is the dependencies it is an end of, in the order of all, and what goes against it there still does', () => {
  const emails = aroundOf(dependencies(), 'emails');
  assert.deepEqual(emails.order, ['members', 'emails', 'boards']);
  assert.deepEqual(emails.between.map((one) => `${one.from}>${one.to}`).sort(), ['emails>boards', 'members>emails']);
  assert.equal(emails.against.size, 0);
  assert.deepEqual(told(emails), ['CountMembers -> emails/the board is seen (condition)', 'the board is seen -> boards/seesBoard (name)']);
  const boards = aroundOf(dependencies(), 'boards');
  assert.deepEqual(boards.order, ['members', 'emails', 'boards', 'shared']);
  assert.deepEqual([...boards.against], ['boards>members']);
  assert.deepEqual(boards.between.map((one) => `${one.from}>${one.to}`).sort(), ['boards>members', 'boards>shared', 'emails>boards', 'members>boards']);
});

const MODULES = [
  { name: 'shared', title: 'Shared', operations: 0, holds: [] },
  { name: 'boards', title: 'Boards', operations: 1, holds: ['boards', 'emails'] },
  { name: 'emails', title: 'Emails', operations: 0, holds: [] },
  { name: 'members', title: 'Members', operations: 2, holds: ['members'] },
];

test('the modules are drawn in their order, an arc for each dependency: dashed where it only reads a state, apart where it goes against the order', () => {
  const svg = modulesDrawn(MODULES, dependencies());
  assert.deepEqual([...svg.matchAll(/<text class="dep-name"[^>]*>([^<]*)</g)].map((match) => match[1]), ['Members', 'Emails', 'Boards', 'Shared']);
  assert.equal([...svg.matchAll(/<g class="dep-arc/g)].length, 5);
  assert.match(svg, /<g class="dep-arc state against" data-from="boards" data-to="members"><title>boards depends on members: 1 citizen, by reading its state alone, against the order: a cycle<\/title>/);
  assert.match(svg, /<g class="dep-arc" data-from="members" data-to="boards"><title>members depends on boards: 3 citizens<\/title>/);
  assert.match(svg, /<a class="dep-node" href="#module-boards" data-module="boards">[\s\S]*?1 operation · holds boards, emails</);
  assert.match(svg, /aria-label="The modules, those that depend on others first: 5 dependencies, 1 against the order\."/);
});

test('each operation that names a predicate or a function of another module is joined to it, and what it reaches through a condition is not', () => {
  const svg = namesDrawn(dependencies(), { title: (name) => name, written: (anchor) => (anchor === 'predicate-seesBoard' ? 'seesBoard(id)' : anchor) });
  assert.deepEqual([...svg.matchAll(/<g class="dep-wire" data-from="([^"]*)" data-to="([^"]*)"/g)].map((match) => `${match[1]} ${match[2]}`), ['op-ListMembers predicate-seesBoard']);
  assert.match(svg, /<a class="dep-row" href="#op-ListMembers" data-dep="op-ListMembers">/);
  assert.match(svg, /<a class="dep-row" href="#predicate-seesBoard" data-dep="predicate-seesBoard">[\s\S]*?seesBoard\(id\)<\/text><text class="dep-count"[^>]*>1</);
  assert.doesNotMatch(svg, /CountMembers/);
});

test('a suite where no operation names the word of another module has no drawing of names', () => {
  const alone = modelOf({ ...SAID, system: { modules: ['boards'].map(module) } }).model;
  assert.equal(namesDrawn(dependenciesOf(alone, [], refsOf(alone)), { title: (name) => name, written: (anchor) => anchor }), '');
});

test('drawn for one module, the drawing is of what is around it, and says which module it is', () => {
  const svg = modulesDrawn(MODULES, aroundOf(dependencies(), 'emails'), 'emails');
  assert.deepEqual([...svg.matchAll(/<text class="dep-name"[^>]*>([^<]*)</g)].map((match) => match[1]), ['Members', 'Emails', 'Boards']);
  assert.deepEqual([...svg.matchAll(/<g class="dep-arc[^"]*" data-from="([^"]*)" data-to="([^"]*)"/g)].map((match) => `${match[1]}>${match[2]}`).sort(), ['emails>boards', 'members>emails']);
  assert.match(svg, /<a class="dep-node here" href="#module-emails" data-module="emails" aria-current="page">/);
  assert.equal([...svg.matchAll(/aria-current/g)].length, 1);
  assert.match(svg, /aria-label="Emails and the modules it is joined to, those that depend on others first: 2 dependencies, none against the order\."/);
});

const NAMING = { title: (name: string) => name, written: (anchor: string) => (anchor === 'predicate-seesBoard' ? 'seesBoard(id)' : anchor) };
const wired = (svg: string): string[] => [...svg.matchAll(/<g class="(dep-wire[^"]*)" data-from="([^"]*)" data-to="([^"]*)"/g)].map((match) => `${match[2]} ${match[3]}${match[1]?.includes('state') ? ' (state)' : ''}`).sort();

test('a module in detail is every citizen that depends, joined to what it depends on, whatever it goes through', () => {
  const svg = detailDrawn(aroundOf(dependencies(), 'emails'), NAMING, 'emails');
  // An operation of members says its condition, and the condition names a predicate of boards: the condition is one row, at an end of both.
  assert.deepEqual(wired(svg), ['condition-emails-conditions-1 predicate-seesBoard', 'op-CountMembers condition-emails-conditions-1']);
  assert.equal([...svg.matchAll(/<a class="dep-row" href="#condition-emails-conditions-1"/g)].length, 1);
  assert.match(svg, /<text class="dep-word condition"[^>]*>the board is seen<\/text>/);
  assert.match(svg, /<text class="dep-word predicate"[^>]*>seesBoard\(id\)<\/text><text class="dep-count"[^>]*>1</);
  // A module is one box, whatever depends on it and whatever it depends on; the one the drawing is about is told apart.
  assert.deepEqual([...svg.matchAll(/<text class="dep-name"[^>]*>([^<]*)</g)].map((match) => match[1]), ['members', 'emails', 'boards']);
  assert.equal([...svg.matchAll(/<rect class="dep-box/g)].length, 3);
  assert.equal([...svg.matchAll(/<rect class="dep-box here"/g)].length, 1);
  assert.match(svg, /<svg class="dep dep-detail"[^>]*aria-label="emails in detail: 2 citizens joined to the 2 citizens of another module they depend on\."/);
});

test('in detail and of no module, the drawing is of all the modules', () => {
  const svg = detailDrawn(dependencies(), NAMING);
  assert.match(svg, /aria-label="The modules in detail: \d+ citizens joined to the \d+ citizens of another module they depend on\."/);
  assert.equal(wired(svg).length, dependencies().uses.length);
  assert.doesNotMatch(svg, /dep-box here/);
});

test('in detail, a state read with no name in between is a row of the module that holds it, and its wire is dashed', () => {
  const svg = detailDrawn(aroundOf(dependencies(), 'members'), NAMING, 'members');
  assert.deepEqual(wired(svg).filter((one) => one.endsWith('(state)')), ['op-CountMembers state-boards (state)', 'op-CreateBoard state-members (state)']);
  assert.match(svg, /<a class="dep-row" href="#state-members" data-dep="state-members">[\s\S]*?<text class="dep-word state"[^>]*>members<\/text>/);
});

test('a sentence that a row has no room for is cut, and told whole to who points at it', () => {
  const long = 'the requester is signed in, and is an administrator of the organisation';
  const use = { from: { anchor: 'op-CreateBoard', kind: 'operation' as const, name: 'CreateBoard', module: 'boards' }, to: { anchor: 'condition-x', kind: 'condition' as const, name: long, module: 'shared' }, through: 'condition' as const };
  const svg = detailDrawn({ ...dependencies(), uses: [use], order: ['boards', 'shared'] }, NAMING, 'boards');
  assert.match(svg, /<a class="dep-row" href="#condition-x" data-dep="condition-x"><title>the requester is signed in, and is an administrator of the organisation<\/title>/);
  assert.match(svg, /<text class="dep-word condition"[^>]*>the requester is signed in, and is…<\/text>/);
});

test('a box is in parts, as that of an object diagram: a line and a name over its rows of each kind, in one order', () => {
  const svg = detailDrawn(aroundOf(dependencies(), 'boards'), NAMING, 'boards');
  /** What the drawing writes, top to bottom: the title of a box, then its parts and their rows. */
  const written = [...svg.matchAll(/<text class="dep-(name|part|word)[^"]*" x="[\d.]+" y="([\d.]+)">([^<]*)</g)].sort((a, b) => Number(a[2]) - Number(b[2])).map((match) => `${match[1] === 'name' ? '# ' : match[1] === 'part' ? '- ' : '    '}${match[3]}`);
  // Each module once, in the order of the modules: what it holds first, then what it says of it, what it says with it, and what it does.
  assert.deepEqual(written, [
    '# members', '- State', '    members', '- Types', '    Member', '- Operations', '    ListMembers', '    CountMembers',
    '# emails', '- Conditions', '    the board is seen',
    '# boards', '- State', '    boards', '- Predicates', '    seesBoard(id)', '- Types', '    Board', '- Operations', '    CreateBoard',
    '# shared', '- Conditions', '    the requester is signed in',
  ]);
  // A box is one group, and each of its parts one in it, which says its kind and holds its rows; the drawing says how it is placed, for who hides a kind and places the rest again.
  assert.equal([...svg.matchAll(/<g class="dep-module">/g)].length, 4);
  assert.match(svg, /<g class="dep-partition" data-kind="predicate"><line class="dep-rule"[^>]*><text class="dep-part"[^>]*>Predicates<\/text><a class="dep-row" href="#predicate-seesBoard"/);
  assert.match(svg, /<svg class="dep dep-detail" data-places="[\d.]+ 320 21 32 24 14"/);
  // A line is over each part, as wide as its box.
  assert.equal([...svg.matchAll(/<line class="dep-rule"/g)].length, [...svg.matchAll(/<text class="dep-part"/g)].length);
  const [, from = '', to = ''] = /<line class="dep-rule" x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/.exec(svg) ?? [];
  assert.equal(Math.round(Number(to) - Number(from)), Number(/<rect class="dep-box[^"]*" x="[\d.]+" y="[\d.]+" width="(\d+)"/.exec(svg)?.[1]));
  // What goes against the order of the modules goes up, at the other side, and is told apart: boards reads the state of members, above it.
  assert.match(svg, /<g class="dep-wire state against" data-from="op-CreateBoard" data-to="state-members">/);
  assert.equal([...svg.matchAll(/<g class="dep-wire[^"]* against"/g)].length, 1);
});
