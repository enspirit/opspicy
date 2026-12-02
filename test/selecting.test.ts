// What of a suite is run, as asked through the environment: no server, no mock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fuzzedOf } from '../src/fuzzing.ts';
import { casesOf } from '../src/planning.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { askedOf, casesAsked, commandOf, narrowed, operationAsked, problemsAsked, toldWithNoCase } from '../src/selecting.ts';
import { SAID } from './said.ts';

const { model } = modelOf({ ...SAID, words: [{ module: 'shared', conditions: [{ description: 'the requester is signed in', formaldef: 'true', violated: 'as visitor -> 401 auth.signedOut' }] }] });
const written = (file: string, name: string, entry: string) =>
  operationOf(file, {
    name,
    description: 'What it is for.',
    agent: 'Member',
    entry,
    input: 'Any',
    ReqPre: ['the requester is signed in', { description: 'it has a name', formaldef: 'true' }],
    examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { id: 1 }, then: 200 }],
    counterexamples: [{ when: 'the name is blank', for: 'it has a name', given: 'test/base, as member', input: { id: 1 }, then: '400 boards.nameRequired' }],
  }, model).operation;
const operations = [written('boards/operations/CreateBoard.yml', 'CreateBoard', 'POST /api/boards'), written('boards/operations/DeleteBoard.yml', 'DeleteBoard', 'DELETE /api/boards/:id'), written('prompts/operations/DeletePrompt.yml', 'DeletePrompt', 'DELETE /api/prompts/:id')];
const asking = (env: Record<string, string>) => askedOf(env).asked;

test('nothing asked is the whole suite, told as usual', () => {
  const { asked, problems } = askedOf({});
  assert.deepEqual([problems, asked], [[], { operation: '', method: '', kase: '', robust: 'all', failfast: false, fast: false, fuzzed: false, scenarios: false, scenario: '', log: 'info' }]);
  assert.deepEqual(narrowed(asked), []);
  assert.deepEqual(operations.filter((operation) => operationAsked(operation, asked)).length, 3);
});

test('the operations asked for are named by their name, their module or their route, and by their method', () => {
  const names = (env: Record<string, string>): string[] => operations.filter((operation) => operationAsked(operation, asking(env))).map((operation) => operation.name);
  const cases: [Record<string, string>, string[]][] = [
    [{ O: 'createboard' }, ['CreateBoard']],
    [{ O: 'boards/' }, ['CreateBoard', 'DeleteBoard']],
    [{ O: '/api/prompts' }, ['DeletePrompt']],
    [{ METHOD: 'delete' }, ['DeleteBoard', 'DeletePrompt']],
    [{ O: 'boards', METHOD: 'DELETE' }, ['DeleteBoard']],
    [{ O: 'mailboxes' }, []],
  ];
  for (const [env, expected] of cases) assert.deepEqual(names(env), expected, JSON.stringify(env));
});

test('the cases asked for are the examples, the counterexamples, those the conditions give, or those said in some words', () => {
  const all = casesOf(operations[0]!, model);
  const whens = (env: Record<string, string>): string[] => casesAsked(all, asking(env)).map((kase) => kase.description);
  const cases: [Record<string, string>, string[]][] = [
    [{}, ['a member makes one', 'the name is blank', 'called as visitor']],
    [{ ROBUST: 'no' }, ['a member makes one']],
    [{ ROBUST: 'only' }, ['the name is blank', 'called as visitor']],
    [{ ROBUST: 'generated' }, ['called as visitor']],
    [{ CASE: 'Blank' }, ['the name is blank']],
    [{ CASE: 'a', ROBUST: 'only' }, ['the name is blank', 'called as visitor']],
    // None is made from a type unless asked: there is none to be asked for.
    [{ ROBUST: 'fuzzed' }, []],
  ];
  for (const [env, expected] of cases) assert.deepEqual(whens(env), expected, JSON.stringify(env));
});

test('the counterexamples made from the types are made when asked, by FUZZED, --fuzzed or ROBUST=fuzzed, and are then cases as the others: the counterexamples among them, and not those the conditions give', () => {
  assert.deepEqual(([{}, { FUZZED: 'no' }, { FUZZED: 'yes' }, { ROBUST: 'fuzzed' }, { ROBUST: 'generated' }] as Record<string, string>[]).map((env) => asking(env).fuzzed), [false, false, true, true, false]);
  assert.equal(askedOf({}, ['--fuzzed']).asked.fuzzed, true);
  const typed = operationOf('boards/operations/NameBoard.yml', { name: 'NameBoard', description: 'Names one.', agent: 'Member', entry: 'POST /api/boards', input: 'Named', ReqPre: ['the requester is signed in'], examples: [{ when: 'a member names one', given: 'test/base, as member', input: { name: 'x' }, then: 200 }] }, model).operation;
  const all = [...casesOf(typed, model), ...fuzzedOf(typed, 'Named = { name: String }', { status: 400, code: 'request.invalid' })];
  const whens = (env: Record<string, string>): string[] => casesAsked(all, asking(env)).map((kase) => kase.description);
  const made = ['.: a text for a Named', '.name: left out', '.name: a list for a String', '.extra: an attribute the type does not name'];
  assert.deepEqual(whens({ FUZZED: 'yes' }), ['a member names one', 'called as visitor', ...made]);
  assert.deepEqual(whens({ ROBUST: 'fuzzed' }), made);
  assert.deepEqual(whens({ ROBUST: 'only', FUZZED: 'yes' }), ['called as visitor', ...made]);
  assert.deepEqual(whens({ ROBUST: 'generated', FUZZED: 'yes' }), ['called as visitor']);
  assert.deepEqual(whens({ ROBUST: 'no', FUZZED: 'yes' }), ['a member names one']);
  assert.deepEqual(whens({ ROBUST: 'fuzzed', CASE: 'left out' }), ['.name: left out']);
  assert.deepEqual(narrowed(asking({ FUZZED: 'yes' })), []);
});

test('what is asked is understood, or nothing is run', () => {
  const { asked } = askedOf({ FAILFAST: 'YES', FAST: '1', LOG_LEVEL: 'DEBUG', O: ' boards ' });
  assert.deepEqual([asked.failfast, asked.fast, asked.log, asked.operation], [true, true, 'debug', 'boards']);
  assert.deepEqual([askedOf({ FAST: 'no' }).asked.fast, askedOf({}, ['--fast']).asked.fast], [false, true]);
  assert.deepEqual(narrowed(asking({ O: 'boards', ROBUST: 'no', FAILFAST: 'yes', FAST: 'yes' })), ['O=boards', 'ROBUST=no']);
  const cases: [Record<string, string>, RegExp][] = [
    [{ ROBUST: 'maybe' }, /ROBUST=maybe: one of no, only, generated, fuzzed/],
    [{ FUZZED: 'some' }, /FUZZED=some: yes or no/],
    [{ METHOD: 'PATCH' }, /METHOD=PATCH: one of GET, POST, PUT, DELETE/],
    [{ FAILFAST: 'soon' }, /FAILFAST=soon: yes or no/],
    [{ LOG_LEVEL: 'loud' }, /LOG_LEVEL=loud: one of warn, debug, trace/],
  ];
  for (const [env, told] of cases) assert.match(askedOf(env).problems.join('\n'), told);
});

test('the command is given one suite, and the flags it knows: any other is told, and nothing is run on a guess', () => {
  assert.deepEqual(commandOf([]), { command: { suite: '.', check: false }, problems: [] });
  assert.deepEqual(commandOf(['a/suite', '--check', '--fast', '--fuzzed', '--scenarios', '--report=out/last.json']), { command: { suite: 'a/suite', check: true, report: 'out/last.json' }, problems: [] });
  assert.deepEqual(commandOf(['--report=one.json', 'a/suite']).command, { suite: 'a/suite', check: false, report: 'one.json' });
  const cases: [string[], RegExp][] = [
    [['a/suite', '--chek'], /^--chek: one of --check, --fast, --fuzzed, --scenarios, --report=<file>$/],
    [['--report', 'out.json', 'a/suite'], /^--report: one of --check, --fast, --fuzzed, --scenarios, --report=<file>\nout\.json a\/suite: one suite, a directory$/],
    [['a/suite', '--report='], /^--report=: the file the report is written to$/],
    [['a/suite', '-h'], /^-h: one of/],
    [['a/suite', 'another'], /^a\/suite another: one suite, a directory$/],
  ];
  for (const [args, told] of cases) assert.match(commandOf(args).problems.join('\n'), told, args.join(' '));
});

test('an operation with no case at all is told, unless the run was narrowed to some cases', () => {
  const all = casesOf(operations[0]!, model);
  const cases: [Record<string, string>, boolean][] = [[{}, true], [{ O: 'boards', METHOD: 'POST', FAILFAST: 'yes', FAST: 'yes' }, true], [{ CASE: 'blank' }, false], [{ ROBUST: 'no' }, false], [{ ROBUST: 'generated' }, false]];
  for (const [env, expected] of cases) assert.equal(toldWithNoCase([], asking(env)), expected, JSON.stringify(env));
  assert.equal(toldWithNoCase(all, asking({})), false);
});

test('a run narrowed to some operations is stopped by what cannot be read of them, and of the suite, and by no file of another', () => {
  const twin = written('keyboards/operations/CreateBoard.yml', 'TypeBoard', 'POST /api/keys');
  const problems = ['boards/operations/CreateBoard.yml: entry: expected a method and a path', 'keyboards/operations/CreateBoard.yml: "Membre" is not an agent of agents.yml', 'prompts/operations/DeletePrompt.yml: line 12: an empty line sets a case apart', 'state.yml: state "boards": the name is taken', 'two files specify the operation "CreateBoard"'];
  const kept = (env: Record<string, string>): number[] => problemsAsked(problems, [...operations, twin], asking(env)).map((problem) => problems.indexOf(problem));
  const cases: [Record<string, string>, number[]][] = [[{}, [0, 1, 2, 3, 4]], [{ O: 'TypeBoard' }, [1, 3, 4]], [{ O: 'boards/operations/CreateBoard' }, [0, 1, 3, 4]], [{ O: '/api/boards', METHOD: 'POST' }, [0, 3, 4]], [{ METHOD: 'DELETE' }, [2, 3, 4]]];
  for (const [env, expected] of cases) assert.deepEqual(kept(env), expected, JSON.stringify(env));
});
