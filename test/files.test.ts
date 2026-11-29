// A suite as it is on disk, by area: read from a directory made for the test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSuite } from '../src/files.ts';
import { casesOf } from '../src/planning.ts';
import { suiteOf } from './disk.ts';

/** A citizen in its long form, as a file lists it. */
const said = (name: string, description: string, more = ''): string => `- name: ${name}\n  description: ${description}\n${more}`;
const STATE = `state:\n${said('me', 'Who looks.', '  web: GET /api/me\n')}${said('boards', 'The boards who looks sees.', '  web: GET /api/boards\n')}`.replace(/^(-| ) /gm, '  $1 ');

const SUITE = {
  'areas.yml': 'areas:\n' + said('_shared', 'What every area says.') + said('boards', 'The boards.') + said('emails', 'The emails.'),
  'agents.yml': 'agents:\n' + said('Member', 'Somebody who signed in.'),
  'backgrounds.yml': 'backgrounds:\n' + said('test/base', 'An organisation, and its members.'),
  'world.yml': 'actors:\n  - name: member\n    description: A member.\n    is: Member\n    with: { email: m@x.example }\n',
  'state.yml': STATE,
  '_shared/predicates.yml': said('signedIn', 'Who looks is signed in.', '  formaldef: me != null\n'),
  '_shared/conditions.yml': '- description: the requester is signed in\n  formaldef: signedIn\n',
  '_shared/types.elo': '# Something named by its number.\nNamed = { id: Int }\n',
  'boards/predicates.yml': said('seesBoard(id)', 'There is a board of this number.', '  formaldef: board(id) != null\n'),
  'boards/functions.yml': said('board(id)', 'The board of this number.', '  formaldef: find(boards, b ~> b.id == id)\n'),
  'boards/conditions.yml': '- it is a board the member sees: seesBoard(input.id)\n',
  'boards/types.elo': '# A board.\nBoard = { id: Int, name: String }\n# The boards.\nBoards = [Board]\n# A board, named.\nBoardNamed = Named\n',
  'boards/operations/ReadBoard.yml': 'name: ReadBoard\ndescription: A member reads a board.\nagent: Member\nentry: GET /api/boards/:id\ninput: BoardNamed\noutput: Board\nDomPre:\n  - (x) it is a board the member sees\nReqPre:\n  - (x) the requester is signed in\n',
  'boards/observations/ListBoards.yml': 'name: ListBoards\ndescription: A member lists their boards.\nagent: Member\nentry: GET /api/boards\noutput: Boards\nReqPre:\n  - (x) the requester is signed in\n',
  'emails/observations/ListEmails.yml': 'name: ListEmails\ndescription: A member lists their emails.\nagent: Member\nentry: GET /api/emails\nReqPre:\n  - (x) the requester is signed in\n',
  'backgrounds/base.ts': 'export {};\n',
};

test('what a suite says is read in its specification, by area: what every area says first, then each area with its operations', () => {
  const suite = readSuite(suiteOf(SUITE));
  assert.deepEqual(suite.problems, []);
  assert.deepEqual(suite.operations.map((operation) => [operation.file, operation.observes, operation.clauses.map((clause) => clause.from)]), [
    ['boards/operations/ReadBoard.yml', false, ['shared', 'shared']],
    ['boards/observations/ListBoards.yml', true, ['shared']],
    ['emails/observations/ListEmails.yml', true, ['shared']],
  ]);
  assert.deepEqual(suite.model.definitions.map((one) => [one.kind, one.name]), [['predicate', 'signedIn'], ['predicate', 'seesBoard'], ['function', 'board']]);
  assert.deepEqual(suite.model.conditions.map((condition) => [condition.area, condition.description]), [['_shared', 'the requester is signed in'], ['boards', 'it is a board the member sees']]);
  assert.deepEqual(suite.model.definitions.map((one) => one.area), ['_shared', 'boards', 'boards']);
  assert.deepEqual(suite.model.types.map((type) => [type.area, type.name, type.description]), [['_shared', 'Named', 'Something named by its number.'], ['boards', 'Board', 'A board.'], ['boards', 'Boards', 'The boards.'], ['boards', 'BoardNamed', 'A board, named.']]);
  assert.deepEqual([suite.model.areas.length, suite.model.agents.length, suite.model.backgrounds.length, suite.operations.map((operation) => operation.area)], [3, 1, 1, ['boards', 'boards', 'emails']]);
  assert.match(suite.types, /Named = .*\n# A board\.\nBoard = /s);
});

test('every citizen of a suite knows its file, from the specification, and its line', () => {
  const read = 'name: ReadBoard\ndescription: A member reads a board.\nagent: Member\nentry: GET /api/boards/:id\ninput: BoardNamed\noutput: Board\nDomPre:\n  - (x) it is a board the member sees\nReqPre:\n  - (x) the requester is signed in\n';
  const suite = readSuite(suiteOf({
    ...SUITE,
    'world.yml': `${SUITE['world.yml']}  - name: visitor\n    description: Nobody.\n    is: Member\n    with: null\n`,
    'state.yml': `${SUITE['state.yml']}${said('users', 'The accounts.', '  item: user(email)\n  db:\n    table: users\n    attributes: [name]\n').replace(/^(-| ) /gm, '  $1 ')}`,
    '_shared/conditions.yml': '- description: the requester is signed in\n  formaldef: signedIn\n  violated: as visitor -> 401 auth.signedOut\n',
    'boards/operations/ReadBoard.yml': `${read}examples:\n  - when: one\n    given: test/base, as member\n    input: { id: 1 }\n    then: 200\n    and:\n      - it is answered\ncounterexamples:\n  - when: unknown\n    for: it is a board the member sees\n    given: test/base, as member\n    input: { id: 99 }\n    then: 404 boards.notFound\n`,
  }));
  assert.deepEqual(suite.problems, []);
  const { model } = suite;
  const sources = (all: { source?: string }[]): (string | undefined)[] => all.map((one) => one.source);
  assert.deepEqual(sources(model.areas), ['areas.yml:2', 'areas.yml:4', 'areas.yml:6']);
  assert.deepEqual([sources(model.agents), sources(model.backgrounds)], [['agents.yml:2'], ['backgrounds.yml:2']]);
  assert.deepEqual(sources(model.actors), ['world.yml:2', 'world.yml:6']);
  assert.deepEqual(sources(model.state), ['state.yml:2', 'state.yml:5', 'state.yml:8']);
  assert.deepEqual(sources(model.definitions), ['_shared/predicates.yml:1', 'boards/predicates.yml:1', 'boards/functions.yml:1']);
  assert.deepEqual(sources(model.conditions), ['_shared/conditions.yml:1', 'boards/conditions.yml:1']);
  assert.deepEqual(sources(model.types), ['_shared/types.elo:2', 'boards/types.elo:2', 'boards/types.elo:4', 'boards/types.elo:6']);
  const operation = suite.operations[0];
  assert.ok(operation);
  const file = 'boards/operations/ReadBoard.yml';
  assert.deepEqual([operation.source, ...sources(operation.clauses), ...sources(operation.cases), ...sources(operation.cases[0]?.and ?? [])], [1, 8, 10, 12, 19, 17].map((line) => `${file}:${line}`));
  assert.deepEqual(sources(casesOf(operation, model).filter((kase) => kase.generated)), ['_shared/conditions.yml:1']);
});

test('what cannot be read is told with where it is', () => {
  const cases: [Record<string, string>, RegExp][] = [
    [{ 'state.yml': `${SUITE['state.yml']}predicates: []\n` }, /state\.yml: "predicates" is not something it says \(description, state\)/],
    [{ 'vocabulary.yml': 'actors: {}\n' }, /vocabulary\.yml is not read: a specification holds system\.yml, areas\.yml, agents\.yml, backgrounds\.yml, state\.yml, world\.yml and its areas/],
    [{ 'boards/notions.yml': said('mine', 'Mine.') }, /boards\/notions\.yml is not read: an area holds predicates\.yml, functions\.yml, conditions\.yml/],
    [{ 'boards/functions.yml': said('board(id)', 'The board.', '  formaldef: find(bords, b ~> b.id == id)\n') }, /function "board": Undefined variable: 'bords'/],
    [{ 'boards/functions.yml': '- board(id): find(boards, b ~> b.id == id)\n' }, /boards\/functions\.yml: a function says its "name", its "description" and its "formaldef"/],
    [{ 'boards/types.elo': SUITE['boards/types.elo'].replace('# The boards.\n', '') }, /boards\/types\.elo: type "Boards" says its description, in a comment right above it/],
    [{ 'areas.yml': 'areas:\n' + said('_shared', 'What every area says.') + said('boards', 'The boards.') }, /areas\.yml: emails\/ is not an area it describes/],
    [{ 'agents.yml': 'agents:\n' + said('Visitor', 'Nobody.') }, /ReadBoard\.yml: "Member" is not an agent of agents\.yml/],
    [{ 'boards/functions.yml': `${SUITE['boards/functions.yml']}${said('named(id, name)', 'It has this name.', '  formaldef: board(id).name == name\n')}` }, /function "named": it is true or false: it is a predicate, said in predicates\.yml/],
    [{ 'state.yml': SUITE['state.yml'].replace('GET /api/boards', 'GET /api/boards -> Boards'), 'boards/predicates.yml': `${SUITE['boards/predicates.yml']}${said('nameOf(id)', 'Its name.', '  formaldef: board(id).name\n')}` }, /predicate "nameOf": it gives something else than true or false: it is a function, said in functions\.yml/],
    [{ 'boards/conditions.yml': '- description: it is a board the member sees\n  formaldef: seesBoard(output.id)\n' }, /boards\/operations\/ReadBoard.yml: "it is a board the member sees": Undefined variable: 'output'/],
    [{ 'boards/types.elo': '# A board.\nBoard = { id: Int }\n' }, /boards\/operations\/ReadBoard.yml: "BoardNamed" is not a type of the suite/],
    [{ 'boards/operations/ReadBoard.yml': 'name: [\n' }, /^boards\/operations\/ReadBoard\.yml: Flow sequence/m],
    [{ 'state.yml': SUITE['state.yml'].replace('GET /api/boards', 'GET /api/boards -> Bords') }, /state\.yml: state "boards": "Bords" is not a type of the suite/],
    [{ 'state.yml': SUITE['state.yml'].replace('GET /api/boards', 'GET /api/boards -> Boards'), 'boards/functions.yml': said('board(id)', 'The board.', '  formaldef: find(boards, b ~> b.idd == id)\n') }, /function "board": "idd" is not a member of what it is read of, which has: id, name/],
    // What triggers an operation is read as a precondition is: of the state before, which knows no answer.
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}ReqTrig:\n  - it was answered: output.id == 1\n` }, /ReadBoard.yml: "it was answered": Undefined variable: 'output'/],
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}ReqTrig:\n  - a board is there: count(bords) > 0\n` }, /ReadBoard.yml: "a board is there": Undefined variable: 'bords'/],
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}DomPost:\n  - (x) it is told: output.nam == 'x'\n` }, /ReadBoard.yml: "it is told": "nam" is not a member of what it is read of, which has: id, name/],
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}examples:\n  - when: one\n    given: test/base, as member\n    input: { id: 1 }\n    then: 200\n  - when: two\n    given: test/base, as member\n    input: { id: 1 }\n    then: 200\n` }, /boards\/operations\/ReadBoard.yml: line 16: an empty line sets a case apart from the one before/],
    [{ 'bords/operation/ReadBoard.yml': 'name: ReadBoard\n' }, /bords\/ says nothing: an area holds predicates.yml, functions.yml, conditions.yml, types.elo, operations, observations/],
  ];
  for (const [change, told] of cases) assert.match(readSuite(suiteOf({ ...SUITE, ...change })).problems.join('\n'), told);
  assert.match(readSuite(suiteOf({ 'backgrounds/base.ts': '' })).problems.join('\n'), /holds no specification\/: nothing is specified/);
});

test('what is filed with the operations of an area and is not one is there and not read: it is told', () => {
  const cases: [Record<string, string>, RegExp][] = [
    [{ 'boards/operations/DeleteBoard.yaml': 'name: DeleteBoard\n' }, /^boards\/operations\/DeleteBoard\.yaml is not read: what is filed in operations\/ is a file each, <Name>\.yml$/m],
    [{ 'boards/observations/notes.md': 'To be specified.\n' }, /^boards\/observations\/notes\.md is not read: what is filed in observations\//m],
    [{ 'boards/operations/later/TODO': '' }, /^boards\/operations\/later\/TODO is not read/m],
  ];
  for (const [change, told] of cases) assert.match(readSuite(suiteOf({ ...SUITE, ...change })).problems.join('\n'), told);
  assert.deepEqual(readSuite(suiteOf({ ...SUITE, 'boards/operations/later/ArchiveBoard.yml': SUITE['boards/observations/ListBoards.yml'].replace('ListBoards', 'ArchiveBoard') })).problems, []);
});
