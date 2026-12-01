// What a page asks of the served explorer, found in the suite: tables of what is asked, and of
// what is found or refused. Pure: the suite of the example is read once, and given.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callAsked, isTold, runAsked, runsAsked, stopping } from '../src/explorer/asking.ts';
import type { Told } from '../src/explorer/asking.ts';
import { readSuite } from '../src/files.ts';
import type { Suite } from '../src/suite.ts';
import { boardsSuite } from './system.ts';

const root = boardsSuite();
const suite = readSuite(root);
const [create, enter, rename] = ['CreateBoard', 'Enter', 'RenameBoard'].map((name) => suite.operations.find((one) => one.name === name)!);
const refusal = (found: object): [number, string] | null => (isTold(found) ? [found.status, (found.body as { refused: string }).refused] : null);
const withProblems = (...problems: string[]): Suite => ({ ...suite, problems });

test('the suite these tables are said of reads', () => assert.deepEqual([suite.problems, suite.operations.length], [[], 4]));

test('a run is asked by the anchor of a case, in a mode: the one asked, that of the last run, the fast one', () => {
  const cases: [unknown, 'fast' | 'complete' | null, [string, string, string]][] = [
    [{ case: 'case-CreateBoard-examples-1' }, null, ['CreateBoard', 'a member makes a board', 'fast']],
    [{ case: 'case-CreateBoard-examples-1' }, 'complete', ['CreateBoard', 'a member makes a board', 'complete']],
    [{ case: 'case-CreateBoard-examples-1', mode: 'fast' }, 'complete', ['CreateBoard', 'a member makes a board', 'fast']],
    [{ case: 'case-CreateBoard-examples-1', mode: null }, 'complete', ['CreateBoard', 'a member makes a board', 'complete']],
    [{ case: 'case-CreateBoard-ReqPre-1-violated', mode: 'complete' }, null, ['CreateBoard', 'called as visitor', 'complete']],
    [{ case: 'case-ListBoards-examples-1' }, null, ['ListBoards', 'a member reads the boards of the seed', 'fast']],
  ];
  for (const [asked, last, expected] of cases) {
    const found = runAsked(suite, asked, last);
    assert.deepEqual(isTold(found) ? found : [found.operation.name, found.kase.description, found.mode], expected, JSON.stringify(asked));
  }
});

test('what is not asked as a run, or names no case, is refused with why', () => {
  const HOW = 'A run is asked as { case, mode }: the anchor of a case, and "fast" or "complete".';
  const cases: [unknown, [number, string]][] = [
    [{ case: 'case-Nothing-examples-1' }, [404, 'The specification has no case at "case-Nothing-examples-1".']],
    [{ case: '__proto__' }, [404, 'The specification has no case at "__proto__".']],
    [{ case: 'op-CreateBoard' }, [404, 'The specification has no case at "op-CreateBoard".']],
    [{ case: 'case-CreateBoard-examples-1', mode: 'thorough' }, [400, HOW]],
    [{ case: 'case-CreateBoard-examples-1', mode: ['fast'] }, [400, HOW]],
    [{ case: 7 }, [400, HOW]],
    [{}, [400, HOW]],
    ['case-CreateBoard-examples-1', [400, HOW]],
    [['case-CreateBoard-examples-1'], [400, HOW]],
    [null, [400, HOW]],
  ];
  for (const [asked, expected] of cases) assert.deepEqual(refusal(runAsked(suite, asked, null)), expected, JSON.stringify(asked));
});

test('nothing is run of a suite that cannot be read, as the runner asked for that operation alone runs nothing of it: any problem stops a case, but one of the file of another operation', () => {
  const cases: [string, string[], string[]][] = [
    ['none', [], []],
    ['of its own file', [`${create.file}: "entry" is missing`, `${create.file}: Nested mappings are not allowed in compact mappings at line 3, column 14`], [`${create.file}: "entry" is missing`, `${create.file}: Nested mappings are not allowed in compact mappings at line 3, column 14`]],
    ['of the file of another operation', [`${rename.file}: "entry" is missing`, `${enter.file}: line 9: an empty line sets a case apart from the one before`], []],
    ['of a file no operation of the suite is written in, whatever its name ends as', [`x${create.file}: "entry" is missing`, `other/${create.file}: x`], [`x${create.file}: "entry" is missing`, `other/${create.file}: x`]],
    ['that names the file of another inside its sentence, or from somewhere else', [`world.yml: actor "x" says ${rename.file}: nothing`, `/a/suite/specification/${rename.file}: x`], [`world.yml: actor "x" says ${rename.file}: nothing`, `/a/suite/specification/${rename.file}: x`]],
    ['of what the suite says of itself', ['world.yml: actor "member" says the agent they are: "is"', 'system.yml: boards/ is not a module it lists, under "modules"'], ['world.yml: actor "member" says the agent they are: "is"', 'system.yml: boards/ is not a module it lists, under "modules"']],
    ['of the words, the types, two files of one name, two cases at one address', ['function "board": it is true or false', 'the types: x', 'two files specify the operation "RenameBoard"', 'the cases "a" and "b" are at the same address: name one otherwise'], ['function "board": it is true or false', 'the types: x', 'two files specify the operation "RenameBoard"', 'the cases "a" and "b" are at the same address: name one otherwise']],
  ];
  for (const [what, problems, expected] of cases) assert.deepEqual(stopping(withProblems(...problems), create), expected, what);
  const stopped = runAsked(withProblems('notes.txt is not read: a specification holds its modules', 'the types: x', `${rename.file}: y`), { case: 'case-CreateBoard-examples-1' }, null);
  assert.deepEqual(refusal(stopped), [400, 'The specification cannot be read, and nothing of it is run until it is: notes.txt is not read: a specification holds its modules (and 1 more)']);
  assert.equal(isTold(runAsked(withProblems(`${rename.file}: y`), { case: 'case-CreateBoard-examples-1' }, null)), false);
  assert.deepEqual(refusal(runAsked(withProblems(`${rename.file}: y`), { case: 'case-RenameBoard-examples-1' }, null)), [400, `The specification cannot be read, and nothing of it is run until it is: ${rename.file}: y`]);
});

test('runs are asked of the whole suite, or of a module, an operation or a case by its anchor, in a mode: each operation with the cases of it that are run, those a condition gives among them', () => {
  const planned = (asked: unknown, last: 'fast' | 'complete' | null): unknown => {
    const found = runsAsked(suite, asked, last);
    return isTold(found) ? found : [found.mode, found.scope, found.plan.map((one) => `${one.operation.name}: ${one.cases.length} of ${one.all.length}`)];
  };
  const all = ['CreateBoard: 3 of 3', 'Enter: 2 of 2', 'RenameBoard: 3 of 3', 'ListBoards: 2 of 2'];
  assert.deepEqual(planned({}, null), ['fast', { of: 'suite' }, all]);
  assert.deepEqual(planned({ mode: 'complete' }, 'fast'), ['complete', { of: 'suite' }, all]);
  assert.deepEqual(planned({ module: 'module-boards' }, 'complete'), ['complete', { of: 'module', module: 'boards' }, all]);
  assert.deepEqual(planned({ operation: 'op-RenameBoard' }, null), ['fast', { of: 'operation', operation: 'RenameBoard' }, ['RenameBoard: 3 of 3']]);
  assert.deepEqual(planned({ case: 'case-CreateBoard-ReqPre-1-violated', mode: 'complete' }, null), ['complete', { of: 'case', operation: 'CreateBoard', kase: 'called as visitor' }, ['CreateBoard: 1 of 3']]);
  const found = runsAsked(suite, { module: 'module-boards', mode: 'fast' }, null);
  assert.ok(!isTold(found));
  assert.deepEqual(found.plan[0]!.cases.map((kase) => [kase.name, kase.generated]), [['CreateBoard/examples/1', false], ['CreateBoard/counterexamples/1', false], ['CreateBoard/ReqPre/1/violated', true]]);
});

test('what is not asked as runs, names nothing the suite has, or is asked of a suite that cannot be read, is refused with why', () => {
  const how = 'Runs are asked as { module, mode }, { operation, mode } or { case, mode }: the anchor of a module, of an operation or of a case, or none of them for the whole suite, and "fast" or "complete".';
  const cases: [Suite, unknown, [number, string]][] = [
    [suite, { mode: 'slow' }, [400, how]],
    [suite, { module: 7 }, [400, how]],
    [suite, { module: 'module-boards', operation: 'op-Enter' }, [400, how]],
    [suite, { operation: 'op-Enter', case: 'case-Enter-examples-1' }, [400, how]],
    [suite, { module: 'boards' }, [404, 'The specification has no module at "boards".']],
    [suite, { module: 'module-nowhere' }, [404, 'The specification has no module at "module-nowhere".']],
    [suite, { module: 'module-shared' }, [404, 'The module "shared" has no case to run.']],
    [suite, { operation: 'op-Nothing' }, [404, 'The specification has no operation at "op-Nothing".']],
    [suite, { case: 'case-Nothing-examples-1' }, [404, 'The specification has no case at "case-Nothing-examples-1".']],
    [{ ...suite, operations: [] }, {}, [404, 'The specification has no case to run.']],
    [withProblems('boards/operations/Enter.yml: no agent', 'another'), { module: 'module-boards' }, [400, 'The specification cannot be read, and nothing of it is run until it is: boards/operations/Enter.yml: no agent (and 1 more)']],
    [withProblems('boards/operations/Enter.yml: no agent'), { operation: 'op-CreateBoard' }, [400, 'The specification cannot be read, and nothing of it is run until it is: boards/operations/Enter.yml: no agent']],
  ];
  for (const [said, asked, expected] of cases) assert.deepEqual(refusal(runsAsked(said, asked, null)), expected, JSON.stringify(asked));
});

test('an anchor that names two operations calls neither: of one name, or of names that differ by what an anchor cannot hold', () => {
  const alike: Suite = { ...suite, operations: [...suite.operations, { ...create, name: 'Create Board', file: 'boards/operations/Other.yml' }, { ...create, name: 'Create/Board', file: 'boards/operations/Third.yml' }, { ...rename, file: 'boards/operations/Again.yml' }] };
  assert.deepEqual(refusal(callAsked(alike, { operation: 'op-Create-Board', input: {} })), [409, 'The specification has 2 operations at "op-Create-Board", in boards/operations/Other.yml and boards/operations/Third.yml: name one otherwise.']);
  assert.deepEqual(refusal(callAsked(alike, { operation: 'op-RenameBoard', input: { id: 1 } })), [409, 'The specification has 2 operations at "op-RenameBoard", in boards/operations/RenameBoard.yml and boards/operations/Again.yml: name one otherwise.']);
  assert.equal(isTold(callAsked(alike, { operation: 'op-CreateBoard', input: {} })), false);
});

test('a call is asked by the anchor of an operation, with an input, as somebody of the world: the first who is its agent when nobody is named', () => {
  const cases: [unknown, [string, string, unknown, unknown] | Told][] = [
    [{ operation: 'op-CreateBoard', input: { name: 'x' } }, ['CreateBoard', 'member', { name: 'member', pass: 's3cret-of-member' }, { name: 'x' }]],
    [{ operation: 'op-CreateBoard', input: { name: 'x' }, actor: 'visitor' }, ['CreateBoard', 'visitor', null, { name: 'x' }]],
    [{ operation: 'op-Enter', input: 'text' }, ['Enter', 'member', { name: 'member', pass: 's3cret-of-member' }, 'text']],
    [{ operation: 'op-ListBoards' }, ['ListBoards', 'member', { name: 'member', pass: 's3cret-of-member' }, null]],
    [{ operation: 'op-ListBoards', actor: 7 }, ['ListBoards', 'member', { name: 'member', pass: 's3cret-of-member' }, null]],
  ];
  for (const [asked, expected] of cases) {
    const found = callAsked(suite, asked);
    assert.deepEqual(isTold(found) ? found : [found.operation.name, found.actor, found.held, found.input], expected, JSON.stringify(asked));
  }
});

test('what names no operation, or nobody of the world, is not called, with why', () => {
  const nobody: Suite = { ...suite, model: { ...suite.model, actors: [] } };
  const cases: [Suite, unknown, [number, string]][] = [
    [suite, { operation: 'op-Nothing', input: {} }, [404, 'The specification has no operation at "op-Nothing".']],
    [suite, { operation: null }, [404, 'The specification has no operation at "null".']],
    [suite, {}, [404, 'The specification has no operation at "undefined".']],
    [suite, [], [404, 'The specification has no operation at "undefined".']],
    [suite, { operation: 'op-CreateBoard', actor: 'nobody' }, [400, 'Nobody is called "nobody" in the world.']],
    [suite, { operation: 'op-CreateBoard', actor: 'constructor' }, [400, 'Nobody is called "constructor" in the world.']],
    [suite, { operation: 'op-CreateBoard', actor: '__proto__' }, [400, 'Nobody is called "__proto__" in the world.']],
    [nobody, { operation: 'op-CreateBoard' }, [400, 'Nobody of the world is Member: say who calls.']],
  ];
  for (const [given, asked, expected] of cases) assert.deepEqual(refusal(callAsked(given, asked)), expected, JSON.stringify(asked));
});
