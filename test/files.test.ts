// A suite as it is on disk, by module: read from a directory made for the test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSuite } from '../src/files.ts';
import { casesOf } from '../src/planning.ts';
import { suiteOf } from './disk.ts';

/** A citizen in its long form, as a file lists it. */
const said = (name: string, description: string, more = ''): string => `- name: ${name}\n  description: ${description}\n${more}`;

const SUITE = {
  'system.yml': 'modules:\n' + said('shared', 'What every module says.') + said('boards', 'The boards.') + said('emails', 'The emails.'),
  'agents.yml': 'agents:\n' + said('Member', 'Somebody who signed in.'),
  'backgrounds.yml': 'backgrounds:\n' + said('test/base', 'An organisation, and its members.'),
  'world.yml': 'actors:\n  - name: member\n    description: A member.\n    is: Member\n    with: { email: m@x.example }\n',
  'shared/state.yml': said('me', 'Who looks.', '  web: GET /api/me\n'),
  'shared/predicates.yml': said('signedIn', 'Who looks is signed in.', '  formaldef: me != null\n'),
  'shared/conditions.yml': '- description: the requester is signed in\n  formaldef: signedIn\n',
  'shared/types.elo': '# Something named by its number.\nNamed = { id: Int }\n',
  'boards/state.yml': said('boards', 'The boards who looks sees.', '  web: GET /api/boards\n'),
  'boards/predicates.yml': said('seesBoard(id)', 'There is a board of this number.', '  formaldef: board(id) != null\n'),
  'boards/functions.yml': said('board(id)', 'The board of this number.', '  formaldef: find(boards, b ~> b.id == id)\n'),
  'boards/conditions.yml': '- description: it is a board the member sees\n  formaldef: seesBoard(input.id)\n',
  'boards/types.elo': '# A board.\nBoard = { id: Int, name: String }\n# The boards.\nBoards = [Board]\n# A board, named.\nBoardNamed = Named\n',
  'boards/operations/ReadBoard.yml': 'name: ReadBoard\ndescription: A member reads a board.\nagent: Member\nentry: GET /api/boards/:id\ninput: BoardNamed\noutput: Board\nDomPre:\n  - (x) it is a board the member sees\nReqPre:\n  - (x) the requester is signed in\n',
  'boards/observations/ListBoards.yml': 'name: ListBoards\ndescription: A member lists their boards.\nagent: Member\nentry: GET /api/boards\noutput: Boards\nReqPre:\n  - (x) the requester is signed in\n',
  'emails/observations/ListEmails.yml': 'name: ListEmails\ndescription: A member lists their emails.\nagent: Member\nentry: GET /api/emails\nReqPre:\n  - (x) the requester is signed in\n',
  'backgrounds/base.ts': 'export {};\n',
};

test('what a suite says is read in its specification, by module: each with its state, its words and its operations, in the order the system lists them', () => {
  const suite = readSuite(suiteOf(SUITE));
  assert.deepEqual(suite.problems, []);
  assert.deepEqual(suite.operations.map((operation) => [operation.file, operation.observes, operation.clauses.map((clause) => clause.from)]), [
    ['boards/operations/ReadBoard.yml', false, ['shared', 'shared']],
    ['boards/observations/ListBoards.yml', true, ['shared']],
    ['emails/observations/ListEmails.yml', true, ['shared']],
  ]);
  assert.deepEqual(suite.model.definitions.map((one) => [one.kind, one.name]), [['predicate', 'signedIn'], ['predicate', 'seesBoard'], ['function', 'board']]);
  assert.deepEqual(suite.model.conditions.map((condition) => [condition.module, condition.description]), [['shared', 'the requester is signed in'], ['boards', 'it is a board the member sees']]);
  assert.deepEqual(suite.model.definitions.map((one) => one.module), ['shared', 'boards', 'boards']);
  assert.deepEqual(suite.model.state.map((one) => [one.module, one.name]), [['shared', 'me'], ['boards', 'boards']]);
  assert.deepEqual(suite.model.types.map((type) => [type.module, type.name, type.description]), [['shared', 'Named', 'Something named by its number.'], ['boards', 'Board', 'A board.'], ['boards', 'Boards', 'The boards.'], ['boards', 'BoardNamed', 'A board, named.']]);
  assert.deepEqual([suite.model.modules.length, suite.model.agents.length, suite.model.backgrounds.length, suite.operations.map((operation) => operation.module)], [3, 1, 1, ['boards', 'boards', 'emails']]);
  assert.match(suite.types, /Named = .*\n# A board\.\nBoard = /s);
});

test('the modules are read in the order system.yml lists them, whatever their names: a type is declared in a module listed before those that use it', () => {
  const listed = (...names: string[]): string => 'modules:\n' + names.map((name) => said(name, `What ${name} is.`)).join('');
  // `zero` is the last by name, and is read first: `boards` names a type of it.
  const moved = Object.fromEntries(Object.entries(SUITE).map(([file, text]) => [file.replace(/^shared\//, 'zero/'), text]));
  const suite = readSuite(suiteOf({ ...moved, 'system.yml': listed('emails', 'zero', 'boards') }));
  assert.deepEqual(suite.problems, []);
  assert.deepEqual([suite.model.modules.map((one) => one.name), suite.operations.map((one) => one.module), suite.model.types.map((one) => one.module)], [['emails', 'zero', 'boards'], ['emails', 'boards', 'boards'], ['zero', 'boards', 'boards', 'boards']]);
  assert.match(suite.types, /^# Something named by its number\.\nNamed = /);
  // Listed after the module that uses it, the type is not declared yet.
  assert.match(readSuite(suiteOf({ ...moved, 'system.yml': listed('boards', 'zero', 'emails') })).problems.join('\n'), /^the types: .*Named/m);
});

test('a specification of opspicy 0.6 is not read, and says what rewrites it: its areas.yml, its state.yml, a module whose state.yml is a map', () => {
  const told = readSuite(suiteOf({ ...SUITE, 'areas.yml': 'areas: []\n', 'state.yml': 'state: []\n', 'boards/state.yml': `description: What is kept.\nstate:\n${SUITE['boards/state.yml']}` })).problems.join('\n');
  assert.match(told, /^areas\.yml is no longer read: the modules are listed by system\.yml, as its "modules", in the order they are read: the form of opspicy 0\.6, which `opspicy upgrade` rewrites$/m);
  assert.match(told, /^state\.yml is no longer read: a state is said by the module that keeps it, in its state\.yml: the form of opspicy 0\.6, which `opspicy upgrade` rewrites$/m);
  assert.match(told, /^boards\/state\.yml: it is a list of the states the module keeps: a map, of its "description" and its "state", was the form of opspicy 0\.6/m);
});

test('every citizen of a suite knows its file, from the specification, and its line', () => {
  const read = 'name: ReadBoard\ndescription: A member reads a board.\nagent: Member\nentry: GET /api/boards/:id\ninput: BoardNamed\noutput: Board\nDomPre:\n  - (x) it is a board the member sees\nReqPre:\n  - (x) the requester is signed in\n';
  const suite = readSuite(suiteOf({
    ...SUITE,
    'world.yml': `${SUITE['world.yml']}  - name: visitor\n    description: Nobody.\n    is: Member\n    with: null\n`,
    'boards/state.yml': `${SUITE['boards/state.yml']}\n${said('users', 'The accounts.', '  item: user(email)\n  db:\n    table: users\n    attributes: [name]\n')}`,
    'shared/conditions.yml': '- description: the requester is signed in\n  formaldef: signedIn\n  violated: as visitor -> 401 auth.signedOut\n',
    'boards/operations/ReadBoard.yml': `${read}examples:\n  - when: one\n    given: test/base, as member\n    input: { id: 1 }\n    then: 200\n    and:\n      - it is answered\ncounterexamples:\n  - when: unknown\n    for: it is a board the member sees\n    given: test/base, as member\n    input: { id: 99 }\n    then: 404 boards.notFound\n`,
  }));
  assert.deepEqual(suite.problems, []);
  const { model } = suite;
  const sources = (all: { source?: string }[]): (string | undefined)[] => all.map((one) => one.source);
  assert.deepEqual(sources(model.modules), ['system.yml:2', 'system.yml:4', 'system.yml:6']);
  assert.deepEqual([sources(model.agents), sources(model.backgrounds)], [['agents.yml:2'], ['backgrounds.yml:2']]);
  assert.deepEqual(sources(model.actors), ['world.yml:2', 'world.yml:6']);
  assert.deepEqual(sources(model.state), ['shared/state.yml:1', 'boards/state.yml:1', 'boards/state.yml:5']);
  assert.deepEqual(sources(model.definitions), ['shared/predicates.yml:1', 'boards/predicates.yml:1', 'boards/functions.yml:1']);
  assert.deepEqual(sources(model.conditions), ['shared/conditions.yml:1', 'boards/conditions.yml:1']);
  assert.deepEqual(sources(model.types), ['shared/types.elo:2', 'boards/types.elo:2', 'boards/types.elo:4', 'boards/types.elo:6']);
  const operation = suite.operations[0];
  assert.ok(operation);
  const file = 'boards/operations/ReadBoard.yml';
  assert.deepEqual([operation.source, ...sources(operation.clauses), ...sources(operation.cases), ...sources(operation.cases[0]?.and ?? [])], [1, 8, 10, 12, 19, 17].map((line) => `${file}:${line}`));
  assert.deepEqual(sources(casesOf(operation, model).filter((kase) => kase.generated)), ['shared/conditions.yml:1']);
});

test('what cannot be read is told with where it is', () => {
  const cases: [Record<string, string>, RegExp][] = [
    [{ 'boards/state.yml': `${SUITE['boards/state.yml']}${said('boards', 'Again.', '  web: GET /api/boards\n')}` }, /boards\/state\.yml: state "boards" is said twice/],
    [{ 'emails/state.yml': SUITE['boards/state.yml'] }, /^state "boards" is said twice: by boards\/state\.yml and emails\/state\.yml$/m],
    [{ 'vocabulary.yml': 'actors: {}\n' }, /vocabulary\.yml is not read: a specification holds system\.yml, agents\.yml, backgrounds\.yml, world\.yml and its modules/],
    [{ 'boards/notions.yml': said('mine', 'Mine.') }, /boards\/notions\.yml is not read: a module holds state\.yml, predicates\.yml, functions\.yml, conditions\.yml/],
    [{ 'boards/functions.yml': said('board(id)', 'The board.', '  formaldef: find(bords, b ~> b.id == id)\n') }, /function "board": Undefined variable: 'bords'/],
    [{ 'boards/functions.yml': '- board(id): find(boards, b ~> b.id == id)\n' }, /boards\/functions\.yml: a function says its "name", its "description" and its "formaldef"/],
    [{ 'boards/types.elo': SUITE['boards/types.elo'].replace('# The boards.\n', '') }, /boards\/types\.elo: type "Boards" says its description, in a comment right above it/],
    [{ 'system.yml': 'modules:\n' + said('shared', 'What every module says.') + said('boards', 'The boards.') }, /system\.yml: emails\/ is not a module it lists, under "modules"/],
    [{ 'system.yml': `${SUITE['system.yml']}${said('members', 'Who is there.')}` }, /system\.yml: module "members" has no directory in the specification/],
    [{ 'agents.yml': 'agents:\n' + said('Visitor', 'Nobody.') }, /ReadBoard\.yml: "Member" is not an agent of agents\.yml/],
    [{ 'boards/functions.yml': `${SUITE['boards/functions.yml']}${said('named(id, name)', 'It has this name.', '  formaldef: board(id).name == name\n')}` }, /function "named": it is true or false: it is a predicate, said in predicates\.yml/],
    [{ 'boards/state.yml': SUITE['boards/state.yml'].replace('GET /api/boards', 'GET /api/boards -> Boards'), 'boards/predicates.yml': `${SUITE['boards/predicates.yml']}${said('nameOf(id)', 'Its name.', '  formaldef: board(id).name\n')}` }, /predicate "nameOf": it gives something else than true or false: it is a function, said in functions\.yml/],
    [{ 'boards/conditions.yml': '- description: it is a board the member sees\n  formaldef: seesBoard(output.id)\n' }, /boards\/operations\/ReadBoard.yml: "it is a board the member sees": Undefined variable: 'output'/],
    [{ 'boards/types.elo': '# A board.\nBoard = { id: Int }\n' }, /boards\/operations\/ReadBoard.yml: "BoardNamed" is not a type of the suite/],
    [{ 'boards/operations/ReadBoard.yml': 'name: [\n' }, /^boards\/operations\/ReadBoard\.yml: Flow sequence/m],
    [{ 'boards/state.yml': SUITE['boards/state.yml'].replace('GET /api/boards', 'GET /api/boards -> Bords') }, /boards\/state\.yml: state "boards": "Bords" is not a type of the suite/],
    [{ 'boards/state.yml': SUITE['boards/state.yml'].replace('GET /api/boards', 'GET /api/boards -> Boards'), 'boards/functions.yml': said('board(id)', 'The board.', '  formaldef: find(boards, b ~> b.idd == id)\n') }, /function "board": "idd" is not a member of what it is read of, which has: id, name/],
    // What triggers an operation is read as a precondition is: of the state before, which knows no answer.
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}ReqTrig:\n  - description: it was answered\n    formaldef: output.id == 1\n` }, /ReadBoard.yml: "it was answered": Undefined variable: 'output'/],
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}ReqTrig:\n  - description: a board is there\n    formaldef: count(bords) > 0\n` }, /ReadBoard.yml: "a board is there": Undefined variable: 'bords'/],
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}DomPost:\n  - description: it is told\n    formaldef: output.nam == 'x'\n` }, /ReadBoard.yml: "it is told": "nam" is not a member of what it is read of, which has: id, name/],
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}examples:\n  - when: one\n    given: test/base, as member\n    input: { id: 1 }\n    then: 200\n  - when: two\n    given: test/base, as member\n    input: { id: 1 }\n    then: 200\n` }, /boards\/operations\/ReadBoard.yml: line 16: an empty line sets a case apart from the one before/],
    [{ 'bords/operation/ReadBoard.yml': 'name: ReadBoard\n' }, /bords\/ says nothing: a module holds state.yml, predicates.yml, functions.yml, conditions.yml, types.elo, operations, observations/],
  ];
  for (const [change, told] of cases) assert.match(readSuite(suiteOf({ ...SUITE, ...change })).problems.join('\n'), told);
  assert.match(readSuite(suiteOf({ 'backgrounds/base.ts': '' })).problems.join('\n'), /holds no specification\/: nothing is specified/);
});

test('the input of a case is held to the type of its operation when the suite is read, with no system: an example and a counterexample for a precondition are of it, a counterexample for the type is not', () => {
  const kase = (kind: string, more: string): string => `${kind}:\n  - when: it is read\n    given: test/base, as member\n${more}`;
  const read = (cases: string): string => readSuite(suiteOf({ ...SUITE, 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}${cases}` })).problems.join('\n');
  // What a run would find at its first call is a problem of the suite: a number that is a text, an attribute the type does not name, none where one is required.
  assert.equal(read(kase('examples', '    input: { id: first }\n    then: 200\n')), 'boards/operations/ReadBoard.yml: example "it is read": the input is not a BoardNamed: .id: expected Int, got "first"');
  assert.match(read(kase('examples', '    input: { id: 1, name: x }\n    then: 200\n')), /^boards\/operations\/ReadBoard\.yml: example "it is read": the input is not a BoardNamed: \.name: unexpected attribute$/);
  assert.match(read(kase('examples', '    then: 200\n')), /^boards\/operations\/ReadBoard\.yml: example "it is read": the input is not a BoardNamed: /);
  assert.equal(read(kase('counterexamples', '    for: the requester is signed in\n    input: { id: first }\n    then: 401 auth.signedOut\n')), 'boards/operations/ReadBoard.yml: counterexample "it is read": the input is not a BoardNamed: the case violates more than what it is for, unless it says "for: BoardNamed": .id: expected Int, got "first"');
  // For the type, it is not of it, on purpose: and one that is, is told.
  assert.equal(read(kase('counterexamples', '    for: BoardNamed\n    input: { id: first }\n    then: 400 request.invalid\n')), '');
  assert.equal(read(kase('counterexamples', '    for: BoardNamed\n    input: { id: 1 }\n    then: 400 request.invalid\n')), 'boards/operations/ReadBoard.yml: counterexample "it is read": the input is a BoardNamed: the case does not violate what it is for');
  // An input the state gives is known when the case runs, and one that is of its type says nothing.
  assert.equal(read(kase('examples', '    input: "{ id: first(boards).id }"\n    then: 200\n')), '');
  assert.equal(read(kase('examples', '    input: { id: 1 }\n    then: 200\n')), '');
});

test('what is filed with the operations of a module and is not one is there and not read: it is told', () => {
  const cases: [Record<string, string>, RegExp][] = [
    [{ 'boards/operations/DeleteBoard.yaml': 'name: DeleteBoard\n' }, /^boards\/operations\/DeleteBoard\.yaml is not read: what is filed in operations\/ is a file each, <Name>\.yml$/m],
    [{ 'boards/observations/notes.md': 'To be specified.\n' }, /^boards\/observations\/notes\.md is not read: what is filed in observations\//m],
    [{ 'boards/operations/later/TODO': '' }, /^boards\/operations\/later\/TODO is not read/m],
  ];
  for (const [change, told] of cases) assert.match(readSuite(suiteOf({ ...SUITE, ...change })).problems.join('\n'), told);
  assert.deepEqual(readSuite(suiteOf({ ...SUITE, 'boards/operations/later/ArchiveBoard.yml': SUITE['boards/observations/ListBoards.yml'].replace('ListBoards', 'ArchiveBoard') })).problems, []);
});
