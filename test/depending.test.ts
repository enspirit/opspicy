// What an area depends on, derived from what a suite says. Pure: a suite is built from what it
// says; nothing is read from disk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aroundOf, dependenciesOf } from '../src/explorer/depending.ts';
import type { Dependencies } from '../src/explorer/depending.ts';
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
