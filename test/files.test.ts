// A suite as it is on disk, by area: read from a directory made for the test.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { readSuite } from '../src/files.ts';

function suiteOf(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'opspicy-'));
  for (const [file, text] of Object.entries(files)) {
    const path = join(root, file.startsWith('backgrounds/') ? '' : 'specification', file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  return root;
}

const SUITE = {
  'world.yml': 'actors:\n  member: { email: m@x.example }\n',
  'state.yml': 'state:\n  me: GET /api/me\n  boards: GET /api/boards\n',
  '_shared/predicates.yml': '- signedIn: me != null\n',
  '_shared/conditions.yml': '- says: the requester is signed in\n  means: signedIn\n',
  '_shared/types.elo': 'Named = { id: Int }\n',
  'boards/predicates.yml': '- seesBoard(id): board(id) != null\n',
  'boards/functions.yml': '- board(id): find(boards, b ~> b.id == id)\n',
  'boards/conditions.yml': '- says: it is a board the member sees\n  means: seesBoard(input.id)\n',
  'boards/types.elo': 'Board = { id: Int, name: String }\nBoards = [Board]\nBoardNamed = Named\n',
  'boards/operations/ReadBoard.yml': 'operation: ReadBoard\nagent: Member\nentry: GET /api/boards/:id\ninput: BoardNamed\noutput: Board\nDomPre:\n  - (x) it is a board the member sees\nReqPre:\n  - (x) the requester is signed in\n',
  'boards/observations/ListBoards.yml': 'operation: ListBoards\nagent: Member\nentry: GET /api/boards\noutput: Boards\nReqPre:\n  - (x) the requester is signed in\n',
  'emails/observations/ListEmails.yml': 'operation: ListEmails\nagent: Member\nentry: GET /api/emails\nReqPre:\n  - (x) the requester is signed in\n',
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
  assert.deepEqual(suite.model.conditions.map((condition) => condition.says), ['the requester is signed in', 'it is a board the member sees']);
  assert.match(suite.types, /^Named = .*\nBoard = /s);
});

test('what cannot be read is told with where it is', () => {
  const cases: [Record<string, string>, RegExp][] = [
    [{ 'state.yml': `${SUITE['state.yml']}predicates: []\n` }, /state\.yml: "predicates" is not something it says \(state, relations\)/],
    [{ 'vocabulary.yml': 'actors: {}\n' }, /vocabulary\.yml is not read: a specification holds state\.yml, world\.yml and its areas/],
    [{ 'boards/notions.yml': '- mine: boards\n' }, /boards\/notions\.yml is not read: an area holds predicates\.yml, functions\.yml, conditions\.yml/],
    [{ 'boards/functions.yml': '- board(id): find(bords, b ~> b.id == id)\n' }, /function "board": Undefined variable: 'bords'/],
    [{ 'boards/functions.yml': `${SUITE['boards/functions.yml']}- named(id, name): board(id).name == name\n` }, /function "named": it is true or false: it is a predicate, said in predicates\.yml/],
    [{ 'state.yml': SUITE['state.yml'].replace('GET /api/boards', 'GET /api/boards -> Boards'), 'boards/predicates.yml': `${SUITE['boards/predicates.yml']}- nameOf(id): board(id).name\n` }, /predicate "nameOf": it gives something else than true or false: it is a function, said in functions\.yml/],
    [{ 'boards/conditions.yml': '- says: it is a board the member sees\n  means: seesBoard(output.id)\n' }, /boards\/operations\/ReadBoard.yml: "it is a board the member sees": Undefined variable: 'output'/],
    [{ 'boards/types.elo': 'Board = { id: Int }\n' }, /boards\/operations\/ReadBoard.yml: "BoardNamed" is not a type of the suite/],
    [{ 'boards/operations/ReadBoard.yml': 'operation: [\n' }, /ReadBoard.yml: /],
    [{ 'state.yml': SUITE['state.yml'].replace('GET /api/boards', 'GET /api/boards -> Bords') }, /state\.yml: state "boards": "Bords" is not a type of the suite/],
    [{ 'state.yml': SUITE['state.yml'].replace('GET /api/boards', 'GET /api/boards -> Boards'), 'boards/functions.yml': '- board(id): find(boards, b ~> b.idd == id)\n' }, /function "board": "idd" is not a member of what it is read of, which has: id, name/],
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}DomPost:\n  - (x) it is told: output.nam == 'x'\n` }, /ReadBoard.yml: "it is told": "nam" is not a member of what it is read of, which has: id, name/],
    [{ 'boards/operations/ReadBoard.yml': `${SUITE['boards/operations/ReadBoard.yml']}examples:\n  - when: one\n    given: x, as member\n    input: { id: 1 }\n    then: 200\n  - when: two\n    given: x, as member\n    input: { id: 1 }\n    then: 200\n` }, /boards\/operations\/ReadBoard.yml: line 15: an empty line sets a case apart from the one before/],
    [{ 'bords/operation/ReadBoard.yml': 'operation: ReadBoard\n' }, /bords\/ says nothing: an area holds predicates.yml, functions.yml, conditions.yml, types.elo, operations, observations/],
  ];
  for (const [change, told] of cases) assert.match(readSuite(suiteOf({ ...SUITE, ...change })).problems.join('\n'), told);
  assert.match(readSuite(suiteOf({ 'backgrounds/base.ts': '' })).problems.join('\n'), /holds no specification\/: nothing is specified/);
});
