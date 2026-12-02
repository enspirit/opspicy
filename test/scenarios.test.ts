// Scenarios: chains of operations from one Background, read from `specification/scenarios/` and
// run against the keeper of boards, which counts its boards a moment after one is made.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { readSuite } from '../src/files.ts';
import { mustOnlySteps } from '../src/planning.ts';
import { parseReport } from '../src/report-file.ts';
import { withinOf } from '../src/scenarios.ts';
import { askedOf, narrowed, scenariosAsked } from '../src/selecting.ts';
import { documentOf } from '../src/explorer/document.ts';
import { scenarioPagesOf } from '../src/explorer/scenarios.ts';
import { wikiOf } from '../src/explorer/wiki.ts';
import { specPagesOf } from '../src/explorer/pages.ts';
import { opspicy } from './command.ts';
import { CONFIG, boardKeeper, boardsSuite } from './system.ts';

const AT = 'specification/scenarios/a-board-is-made-then-counted.yml';
const said = (file: string): string => readFileSync(join(boardsSuite(), file), 'utf8');
/** What the suite of boards says besides, for these tests: a tally the keeper brings up to date a moment after a board is made, and what has a board made without being asked. */
const MORE = {
  'specification/boards/state.yml': `${said('specification/boards/state.yml')}\n- name: tally\n  description: How many boards the keeper counts, a moment after one is made.\n  web: GET /api/tally\n`,
  'specification/boards/operations/CreateBoard.yml': said('specification/boards/operations/CreateBoard.yml').replace('examples:', 'ReqTrig:\n  - description: there is one board only\n    formaldef: count(boards) == 1\n  - the day begins\nexamples:'),
};

const SCENARIO = `name: A board is made, then counted
description: Making a board does not count it. The keeper brings its tally up to date a moment later.
given: test/base

journey: |
  When a visitor enters as the member they are

  When a member makes a board
  Then it is not counted yet
  Then eventually it is counted

  When a member makes another, named after the first
  Then it is the board after the one the first step made

  When the name is blank
  Then the member is refused

  When a member reads the boards
  Then the three are told

steps:
  - when: a visitor enters as the member they are
    as: visitor
    call: Enter
    input: "{ name: world.actors.member.name, password: world.actors.member.pass }"
    then: 200

  - when: a member makes a board
    as: member
    call: CreateBoard
    triggered by: there is one board only
    input: { name: Suppliers }
    then: 201
    within: 2s

  - then: it is not counted yet
    formaldef: tally.boards == count(old.boards)

  - then: it is counted
    formaldef: tally.boards == count(old.boards) + 1

  - when: a member makes another, named after the first
    as: member
    call: CreateBoard
    input: "{ name: first(filter(boards, b ~> b.name == 'Suppliers')).name + ' again' }"
    then: 201

  - then: it is the board after the one the first step made
    formaldef: output.id == first(filter(boards, b ~> b.name == 'Suppliers')).id + 1 && board(output.id).name == first(filter(boards, b ~> b.name == 'Suppliers')).name + ' again'

  - when: the name is blank
    as: member
    call: CreateBoard
    for: it has a name
    input: { name: '  ' }
    then: 400 boards.nameRequired

  - when: a member reads the boards
    as: member
    call: ListBoards
    then: 200

  - then: the three are told
    formaldef: count(output) == 3
`;

const suiteWith = (scenario: string, more: Record<string, string> = {}): string => boardsSuite({ ...MORE, [AT]: scenario, ...more });
/** The scenario, or one already changed, with one thing said otherwise. */
const but = (was: string, is: string, from = SCENARIO): string => {
  assert.ok(from.includes(was), was);
  return from.replace(was, is);
};

let keeper: Awaited<ReturnType<typeof boardKeeper>>;
let env: Record<string, string>;
before(async () => {
  keeper = await boardKeeper();
  env = { BOARDS_API: keeper.origin, BOARDS_MAY_BE_EMPTIED: 'yes' };
});
after(() => keeper.close());

test('a scenario is read from scenarios/, which is no module: its Background, and its journey, each When a step, which is a case where the journey has arrived', async () => {
  const suite = readSuite(suiteWith(SCENARIO));
  assert.deepEqual(suite.problems, []);
  assert.deepEqual(suite.model.modules.map((one) => one.name), ['shared', 'boards']);
  const [scenario] = suite.scenarios;
  assert.deepEqual([scenario!.file, scenario!.name, scenario!.given, scenario!.source], ['scenarios/a-board-is-made-then-counted.yml', 'A board is made, then counted', 'test/base', 'scenarios/a-board-is-made-then-counted.yml:1']);
  assert.deepEqual(scenario!.steps.map((step) => [step.call, step.kase.kind, step.kase.given, step.kase.then, step.triggered?.description, step.within]), [
    ['Enter', 'example', { seed: 'test/base', actor: 'visitor' }, { status: 200 }, undefined, undefined],
    ['CreateBoard', 'example', { seed: 'test/base', actor: 'member' }, { status: 201 }, 'there is one board only', 2000],
    ['CreateBoard', 'example', { seed: 'test/base', actor: 'member' }, { status: 201 }, undefined, undefined],
    ['CreateBoard', 'counterexample', { seed: 'test/base', actor: 'member' }, { status: 400, code: 'boards.nameRequired' }, undefined, undefined],
    ['ListBoards', 'example', { seed: 'test/base', actor: 'member' }, { status: 200 }, undefined, undefined],
  ]);
  assert.equal(scenario!.steps[0]!.kase.input, '{ name: world.actors.member.name, password: world.actors.member.pass }');
  // What a step shows is what the journey says after its When: right after the call, and eventually. Each takes its formaldef from the entry that says its sentence; one with none is told.
  const shown = (clause: { word?: string; kind: string; description: string; formaldef?: string; mark?: string; name: string; source?: string }) => [clause.word, clause.kind, clause.description, clause.formaldef, clause.mark];
  assert.deepEqual(scenario!.steps.map((step) => [...step.kase.and, ...step.eventually].map(shown)), [
    [],
    [['Then', 'and', 'it is not counted yet', 'tally.boards == count(old.boards)', 'checked'], ['Then', 'eventually', 'it is counted', 'tally.boards == count(old.boards) + 1', 'checked']],
    [['Then', 'and', 'it is the board after the one the first step made', "output.id == first(filter(boards, b ~> b.name == 'Suppliers')).id + 1 && board(output.id).name == first(filter(boards, b ~> b.name == 'Suppliers')).name + ' again'", 'checked']],
    [['Then', 'and', 'the member is refused', undefined, undefined]],
    [['Then', 'and', 'the three are told', 'count(output) == 3', 'checked']],
  ]);
  // A step and what it shows are named after where they stand, and written where the journey says them.
  assert.deepEqual(scenario!.steps.map((step) => [step.word, step.name, step.source]).slice(0, 2), [['When', 'A board is made, then counted/steps/1', 'scenarios/a-board-is-made-then-counted.yml:6'], ['When', 'A board is made, then counted/steps/2', 'scenarios/a-board-is-made-then-counted.yml:8']]);
  assert.deepEqual(scenario!.steps[1]!.eventually.map((clause) => [clause.name, clause.source]), [['A board is made, then counted/steps/2/eventually/1', 'scenarios/a-board-is-made-then-counted.yml:10']]);
  const { code, out } = await opspicy([suiteWith(SCENARIO), '--check']);
  assert.deepEqual([code, out.trim()], [0, '4 specifications read, 1 conditions, 0 predicates and functions, 1 scenarios']);
});

test('a journey is said a line each: When somebody does something, Then what is found, And and But carrying on with the line before, eventually for what is found a moment later', () => {
  const journey = `  When a visitor enters as the member they are
  And a member makes a board
  # What is found, right away and later.
  Then it is not counted yet
  But eventually it is counted
  And it is counted

  When the name is blank
  Then the member is refused
  And eventually, the member reads the boards
`;
  const start = SCENARIO.indexOf('  When a visitor enters');
  const scenario = `${SCENARIO.slice(0, start)}${journey}\n${SCENARIO.slice(SCENARIO.indexOf('steps:'))}`.replace(/  - when: a member makes another[\s\S]*?then: 201\n\n/, '').replace(/  - when: a member reads the boards[\s\S]*?then: 200\n\n/, '').replace(/  - then: it is the board after[^\n]*\n[^\n]*\n\n/, '').replace(/  - then: the three are told[\s\S]*$/, '');
  const suite = readSuite(suiteWith(scenario));
  // "And eventually, …" after a Then is what is found a moment later: of a step that is refused, it is told as what it is.
  assert.deepEqual(suite.problems, ['scenarios/a-board-is-made-then-counted.yml: step 3, "the name is blank": a refusal changes nothing: nothing holds eventually after a step that is refused']);
  assert.deepEqual(suite.scenarios[0]!.steps.map((step) => [step.word, step.description, step.kase.and.map((one) => [one.word, one.description]), step.eventually.map((one) => [one.word, one.description])]), [
    ['When', 'a visitor enters as the member they are', [], []],
    ['And', 'a member makes a board', [['Then', 'it is not counted yet']], [['But', 'it is counted'], ['And', 'it is counted']]],
    ['When', 'the name is blank', [['Then', 'the member is refused']], [['And', 'the member reads the boards']]],
  ]);
});

test('what a scenario cannot say is told with its file, and its step or its line, and the suite is not read', () => {
  const told = (scenario: string, more: Record<string, string> = {}): string => readSuite(suiteWith(scenario, more)).problems.join('\n');
  const FILE = 'scenarios\\/a-board-is-made-then-counted\\.yml: ';
  const READS = '  - when: a member reads the boards\n    as: member\n    call: ListBoards\n';
  /** The scenario with one entry more, after its last. */
  const plus = (entry: string): string => `${SCENARIO}\n${entry}`;
  const cases: [string, RegExp][] = [
    [but('given: test/base', 'given: test/nowhere'), /"test\/nowhere" is not a Background of backgrounds\.yml$/],
    [but('given: test/base\n', ''), /the scenario says its "given"$/m],
    [but('description: ', 'about: '), /the scenario: "about" is not something a specification says \(name, description, given, journey, steps\)\n.*the scenario says its "description"$/],
    // The journey: a text, a line each, which starts with When.
    [`${SCENARIO.slice(0, SCENARIO.indexOf('journey:'))}${SCENARIO.slice(SCENARIO.indexOf('steps:'))}`, /the scenario says its "journey": what somebody does and what they find, a line each, "When …" then "Then …"$/m],
    [but('journey: |', 'journey: >'), /the journey is a text, a line each: it is written under "journey: \|"$/m],
    [but('  When a member reads the boards', '  Whn a member reads the boards'), /the journey, line 13, "Whn a member reads the boards": a line of a journey starts with When, Then, And or But, and says a sentence$/m],
    [but('journey: |\n', 'journey: |\n  Given a member who has a board\n'), /the journey, line 1, "Given a member who has a board": where a journey starts is the Background of the scenario, which its "given" says by its name$/m],
    [but('journey: |\n', 'journey: |\n  Then nothing was done\n'), /the journey, line 1, "Then nothing was done": a journey starts with When: nothing is found before somebody did something$/m],
    // The formal part: one list, an entry for a line of the journey, each once, in whatever order.
    [plus('  - when: nobody does this\n    as: member\n    call: ListBoards\n    then: 200\n'), /"steps": "nobody does this" is said by no When of the journey: it is the formal part of a line of it, in its words$/m],
    [plus('  - then: nothing shows this\n    formaldef: "true"\n'), /"steps": "nothing shows this" is said by no Then of the journey: it is the formal part of a line of it, in its words$/m],
    [plus(`${READS}    then: 200\n`), /"steps": two say the When "a member reads the boards"$/m],
    [plus('  - then: The three are told\n    formaldef: "true"\n'), /"steps": two say the Then "The three are told"$/m],
    [plus('  - formaldef: "true"\n'), /"steps", entry 10: it is the formal part of a line of the journey, and says its sentence: as its "when", of a When, or as its "then", of a Then$/m],
    [plus('  - description: the three are told\n    formaldef: "true"\n'), /"steps", entry 10: it is the formal part of a line of the journey, and says its sentence: as its "when", of a When, or as its "then", of a Then$/m],
    [but('    formaldef: count(output) == 3\n', ''), /step 5, "a member reads the boards": "the three are told" says its formaldef, under "steps": a Then that has none is told, and is said in the journey alone$/],
    [but('    formaldef: count(output) == 3\n', '    formaldef: count(output) == 3\n    mark: x\n'), /step 5, "a member reads the boards": what a Then is: "mark" is not something a specification says \(then, formaldef\)$/],
    [but(`${READS}    then: 200\n`, `${READS}    then: 200\n    and:\n      - the three are told\n`), /step 5, "a member reads the boards": "and" is not said under a step: what a step shows is said in the journey, after its When, as "Then …", and its formaldef in an entry of its own$/m],
    [`${SCENARIO.slice(0, SCENARIO.indexOf('steps:'))}steps:\n${SCENARIO.slice(SCENARIO.indexOf('  - then: it is not counted yet'))}${SCENARIO.slice(SCENARIO.indexOf('  - when: a visitor enters'), SCENARIO.indexOf('  - then: it is not counted yet'))}`, /^$/],
    // A step: the operation it calls, and the case it is.
    [but('call: ListBoards', 'call: ListBords'), /step 5, "a member reads the boards": "ListBords" is not an operation of the suite$/],
    // A When is what its entry says: a sentence a case of the suite says is not that case.
    [but('  When a member reads the boards\n', '  When a member reads the boards of the seed\n'), /step 5, "a member reads the boards of the seed": no entry of "steps" says it: what a When of the journey is, the operation it calls and with what, is said there, by its "when"$/m],
    [but('    as: member\n    call: ListBoards\n', '    as: member\n'), /step 5, "a member reads the boards": it says its "call": the operation it calls, by its name$/m],
    [but('    as: member\n    call: ListBoards\n', '    call: ListBoards\n'), /step 5, "a member reads the boards": it says who calls, "as": somebody of the world$/m],
    [but('    as: member\n    call: ListBoards', '    as: nobody\n    call: ListBoards'), /step 5, "a member reads the boards": nobody is called "nobody" in the world$/],
    [but('    as: member\n    call: ListBoards', '    as: visitor\n    call: ListBoards'), /step 5, "a member reads the boards": it is called by "visitor", who is a Visitor: the operation is performed by a Member$/],
    [but('for: it has a name', 'for: it has a title'), /step 4, "the name is blank": it is for "it has a title", which is not a precondition of the operation, nor the type of its input, BoardGiven$/],
    [but('then: 400 boards.nameRequired', 'then: 201'), /step 4, "the name is blank": "then": what is answered is a refusal/],
    // A refusal changes nothing: what the journey says of it is told, and nothing is waited for.
    [but('  Then the member is refused\n', '  Then the member is refused\n  And eventually it is refused still\n'), /step 4, "the name is blank": a refusal changes nothing: nothing holds eventually after a step that is refused$/m],
    [plus('  - then: the member is refused\n    formaldef: count(boards) == 2\n'), /step 4, "the name is blank": "the member is refused" has a formaldef, after a step that is refused: a refusal changes nothing, and what the journey says of it is told$/m],
    [but('    within: 2s\n', '    within: soon\n'), /step 2, "a member makes a board": within: expected how long, as in "15s", "500ms" or "2m", got "soon"$/m],
    [but(`${READS}    then: 200\n`, `${READS}    then: 200\n    within: 2s\n`), /step 5, "a member reads the boards": "within" is how long what holds eventually is waited for, and no line of the journey says "Then eventually …" after it$/],
    [but('triggered by: there is one board only', 'triggered by: a board is wanted'), /step 2, "a member makes a board": "triggered by": "a board is wanted" is not what triggers CreateBoard: a ReqTrig of it, in its words$/m],
    [but('triggered by: there is one board only', 'triggered by: the day begins'), /step 2, "a member makes a board": "triggered by": "the day begins" has no formaldef: nothing would check that CreateBoard is triggered$/m],
    // A step has no name of its own: what a step after it needs of it is read in the state.
    [but('    as: member\n    call: CreateBoard\n    triggered', '    name: made\n    as: member\n    call: CreateBoard\n    triggered'), /step 2, "a member makes a board": a step: "name" is not something a specification says/m],
    // What Elo cannot read, and an input that is not what the operation takes.
    [but('formaldef: count(output) == 3', 'formaldef: count(bords) == 3'), /step 5, "a member reads the boards": "the three are told": Undefined variable: 'bords'$/],
    [but('formaldef: count(output) == 3', 'formaldef: first(output).nam == 3'), /step 5, .*"the three are told": "nam" is not a member of what it is read of, which has: id, name$/],
    [but('input: { name: Suppliers }', 'input: { name: 3 }'), /step 2, "a member makes a board": the input is not a BoardGiven: \.name: expected String, got number$/m],
    [but("input: { name: '  ' }", 'input: { title: x }'), /step 4, "the name is blank": the input is not a BoardGiven: the case violates more than what it is for/],
    [but('    as: member\n    call: ListBoards', '    as: member\n    by: hand\n    call: ListBoards'), /step 5, "a member reads the boards": a step: "by" is not something a specification says \(when, as, call, input, then, for, triggered by, within\)$/m],
  ];
  // The last but one: the entries in another order than the journey, which is read all the same.
  for (const [scenario, problem] of cases) assert.match(told(scenario), problem.source === '^$' ? problem : new RegExp(`^${FILE}${problem.source}`, problem.flags.includes('m') ? 'm' : 'ms'), problem.source);
  // What is filed with the scenarios and is none, a name two files say, and two names that are one address.
  assert.match(told(SCENARIO, { 'specification/scenarios/notes.txt': 'later\n' }), /^scenarios\/notes\.txt is not read: what is filed in scenarios\/ is a file each, <name>\.yml$/m);
  assert.match(told(SCENARIO, { 'specification/scenarios/again.yml': SCENARIO }), /^two files say the scenario "A board is made, then counted"$/m);
  assert.match(told(SCENARIO, { 'specification/scenarios/again.yml': SCENARIO.replace('name: A board is made, then counted', 'name: A board is made; then counted') }), /^the scenarios "A board is made, then counted" \(scenarios\/a-board-is-made-then-counted\.yml:1\) and "A board is made; then counted" \(scenarios\/again\.yml:1\) are at the same address: name one otherwise$/m);
  // A sentence a condition of the suite says is decided by it, as a clause is: the journey says it alone.
  const conditions = { 'specification/shared/conditions.yml': `${said('specification/shared/conditions.yml')}- description: the three are told\n  formaldef: count(boards) == 3\n` };
  assert.match(told(SCENARIO, conditions), /step 5, "a member reads the boards": and "the three are told" has a formaldef here and another as a condition: keep one$/m);
  const shared = readSuite(suiteWith(but('  - then: the three are told\n    formaldef: count(output) == 3\n', ''), conditions));
  assert.deepEqual([shared.problems, shared.scenarios[0]!.steps[4]!.kase.and.map((one) => [one.formaldef, one.from])], [[], [['count(boards) == 3', 'shared']]]);
});

test('what waits is said in a scenario alone: a case that says "eventually" is told', () => {
  const waits = readSuite(boardsSuite({ 'specification/boards/operations/CreateBoard.yml': said('specification/boards/operations/CreateBoard.yml').replace('    then: 201\n', '    then: 201\n    eventually:\n      - it is counted\n') }));
  assert.deepEqual(waits.problems, ['boards/operations/CreateBoard.yml: example "a member makes a board": "eventually" is said in a scenario alone: a case is of the state right after its call, and waits for nothing']);
  assert.deepEqual([withinOf('15s'), withinOf('500ms'), withinOf('2m'), withinOf(' 1.5 s ')], [15_000, 500, 120_000, 1500]);
  for (const one of ['', '15', 'soon', '0s', 15]) assert.throws(() => withinOf(one), /within: expected how long/);
});

test('the scenarios are run after the cases of a whole suite, alone when asked, all or by name, and not in a run narrowed to some cases', () => {
  const { scenarios } = readSuite(suiteWith(SCENARIO, { 'specification/scenarios/another.yml': SCENARIO.replace('name: A board is made, then counted', 'name: Another') }));
  const names = (env: Record<string, string>, flags: string[] = []): string[] => scenariosAsked(scenarios, askedOf(env, flags).asked).map((one) => one.name);
  assert.deepEqual(names({}), ['A board is made, then counted', 'Another']);
  assert.deepEqual(names({ FAST: 'yes', FAILFAST: 'yes', FUZZED: 'yes' }), ['A board is made, then counted', 'Another']);
  assert.deepEqual([names({ O: 'CreateBoard' }), names({ CASE: 'blank' }), names({ ROBUST: 'no' }), names({ METHOD: 'GET' })], [[], [], [], []]);
  assert.deepEqual(names({}, ['--scenarios']), ['A board is made, then counted', 'Another']);
  assert.deepEqual([names({ SCENARIO: 'counted' }), names({ SCENARIO: 'another.yml' }), names({ SCENARIO: 'nothing' })], [['A board is made, then counted'], ['Another'], []]);
  assert.deepEqual([narrowed(askedOf({}, ['--scenarios']).asked), narrowed(askedOf({ SCENARIO: 'counted' }).asked)], [['--scenarios'], ['SCENARIO=counted']]);
});

test('a scenario is run from its Background, each step from the state the one before left, which is all a step reads of those before it, and what holds a moment later is waited for', async () => {
  const suite = suiteWith(SCENARIO);
  const seeded = keeper.seeded();
  const { code, out } = await opspicy([suite, '--scenarios'], env);
  assert.equal(code, 0, out);
  // The Background is set once, for the five steps.
  assert.equal(keeper.seeded(), seeded + 1);
  assert.match(out, /\nA board is made, then counted — a scenario · from test\/base · scenarios\/a-board-is-made-then-counted\.yml\n {2}✓ step: a visitor enters as the member they are {2}— visitor · Enter\n {2}✓ step: a member makes a board {2}— member · CreateBoard, triggered {2}eventually, after \d+ ms\n {2}✓ step: a member makes another, named after the first {2}— member · CreateBoard\n {2}✓ step: the name is blank {2}— member · CreateBoard, refused for "it has a name"\n {2}✓ step: a member reads the boards {2}— member · ListBoards\n\n1 scenarios: 1 pass; 5 steps, 5 pass, in \d+ s\nAsked: --scenarios\. The rest of the suite was not run\.\n$/);
});

test('in a run of the whole suite the scenarios come after the cases, and are kept in its report; a run narrowed to some cases runs none', async () => {
  const suite = suiteWith(SCENARIO);
  const report = join(suite, 'last.json');
  const { code, out } = await opspicy([suite, `--report=${report}`], env);
  assert.equal(code, 1, out);
  assert.match(out, /3 operations, 1 observations, 10 cases: 9 pass, 1 fail, in \d+ s\n.*\n.*\n1 scenarios: 1 pass; 5 steps, 5 pass, in \d+ s\n$/);
  assert.ok(out.indexOf('— a scenario') > out.indexOf('ListBoards — Member'));
  const kept = parseReport(readFileSync(report, 'utf8'))!;
  assert.deepEqual(kept.scenarios.map((one) => [one.file, one.name, one.findings, one.steps.map((step) => [step.when, step.call, step.ran, step.findings])]), [
    ['scenarios/a-board-is-made-then-counted.yml', 'A board is made, then counted', [], [['a visitor enters as the member they are', 'Enter', true, []], ['a member makes a board', 'CreateBoard', true, []], ['a member makes another, named after the first', 'CreateBoard', true, []], ['the name is blank', 'CreateBoard', true, []], ['a member reads the boards', 'ListBoards', true, []]]],
  ]);
  const narrow = await opspicy([suite], { ...env, O: 'CreateBoard' });
  assert.equal(narrow.code, 0, narrow.out);
  assert.doesNotMatch(narrow.out, /scenario/);
  const none = await opspicy([suite], { ...env, SCENARIO: 'nothing' });
  assert.deepEqual([none.code, none.err], [2, 'Nothing of the suite is what was asked for: no scenario was run.\n']);
});

test('a step that fails ends its scenario: what does not hold is told, what was last seen of what never held, and the steps after it are not run', async () => {
  const never = suiteWith(but('    within: 2s', '    within: 300ms', but('formaldef: tally.boards == count(old.boards) + 1', 'formaldef: tally.boards == count(old.boards) + 2')));
  const waited = await opspicy([never], { ...env, SCENARIO: 'counted' });
  assert.equal(waited.code, 1, waited.out);
  assert.match(waited.out, /✗ step: a member makes a board {2}— member · CreateBoard, triggered\n +eventually "it is counted" does not hold within 300 ms: last seen, \{"boards":\[.*\],"tally":\{"boards":2\},"seenBy":\{\},"db":\{\}\}\n {2}· step: a member makes another, named after the first {2}\(not run\)\n {2}· step: the name is blank {2}\(not run\)\n {2}· step: a member reads the boards {2}\(not run\)\n\n1 scenarios: 0 pass, 1 fail; 5 steps, 1 pass, 1 fail, 3 not run, in \d+ s\n/);
  // A step is a case: what its operation says of the state after its call is held to, where the chain has arrived.
  const wrong = await opspicy([suiteWith(but('formaldef: count(output) == 3', 'formaldef: count(output) == 2'))], { ...env, SCENARIO: 'counted' });
  assert.match(wrong.out, /✗ step: a member reads the boards {2}— member · ListBoards\n +and "the three are told" does not hold after the call\n\n1 scenarios: 0 pass, 1 fail; 5 steps, 4 pass, 1 fail, in/);
  const refused = await opspicy([suiteWith(but('input: { name: Suppliers }', "input: \"{ name: '' }\""))], { ...env, SCENARIO: 'counted' });
  assert.match(refused.out, /✗ step: a member makes a board .*\n +ReqPre "it has a name" does not hold before the call\n +answered 400 where 201 is said: \{"code":"boards\.nameRequired"\}\n/);
});

test('what triggers an operation is checked of the state the step before left: where it does not hold, the operation is not called', async () => {
  const again = but('    as: member\n    call: CreateBoard\n    input: "{ name: first(', '    as: member\n    call: CreateBoard\n    triggered by: there is one board only\n    input: "{ name: first(');
  const { code, out } = await opspicy([suiteWith(again), '--scenarios'], { ...env, LOG_LEVEL: 'DEBUG' });
  assert.equal(code, 1, out);
  assert.match(out, /✗ step: a member makes another, named after the first {2}— member · CreateBoard, triggered\n +ReqTrig "there is one board only" does not hold before the call: nothing triggers CreateBoard in the state the scenario has reached\n {2}· step: the name is blank/);
  // The first board was made, and no other: the second step sent nothing.
  assert.equal(out.match(/→ POST \/api\/boards /g)?.length, 1);
  assert.match(out, /a scenario · .*\n +\d+ ms {2}· the Background test\/base is set\n/);
});

test('a scenario that cannot start is told so, and none of its steps is run; what the configuration says of the wait is a time, or nothing is run', async () => {
  const unknown = suiteWith(SCENARIO, { 'specification/world.yml': said('specification/world.yml').replace('pass: s3cret-of-member', 'pass: wrong') });
  const { code, out } = await opspicy([unknown, '--scenarios'], env);
  assert.equal(code, 1, out);
  assert.match(out, /a scenario · .*\n {2}✗ the scenario could not be run: "member" could not be signed in\n {2}· step: a visitor enters as the member they are {2}\(not run\)\n/);
  assert.match(out, /1 scenarios: 0 pass, 1 fail; 5 steps, 0 pass, 5 not run, in/);
  const soon = suiteWith(but('    within: 2s\n', ''), { 'config.ts': CONFIG.replace('refusal:', "eventually: { within: '1ms' },\n  refusal:") });
  const short = await opspicy([soon, '--scenarios'], env);
  assert.match(short.out, /eventually "it is counted" does not hold within 1 ms: last seen/);
  const never = await opspicy([suiteWith(SCENARIO, { 'config.ts': CONFIG.replace('refusal:', "eventually: { within: 'soon' },\n  refusal:") }), '--scenarios'], env);
  assert.deepEqual([never.code, never.err], [2, 'The configuration says that what holds eventually is waited for "soon", which is no time: as in "10s", "500ms" or "2m".\n']);
});

test('the fast run leaves out what a step says that is kept for the complete run, right after its call and a moment later', () => {
  const conditions = `${said('specification/shared/conditions.yml')}- description: it is counted, for whoever looks\n  formaldef: tally.boards > 0\n`;
  const marked = but('  Then eventually it is counted\n', '  Then eventually (+) it is counted, for whoever looks\n', but('  Then the three are told\n', '  Then (+) it is counted, for whoever looks\n', but('  - then: it is counted\n    formaldef: tally.boards == count(old.boards) + 1\n\n', '', but('  - then: the three are told\n    formaldef: count(output) == 3\n', ''))));
  const suite = readSuite(suiteWith(marked, { 'specification/shared/conditions.yml': conditions }));
  assert.deepEqual(suite.problems, []);
  const fast = mustOnlySteps(suite.scenarios[0]!);
  assert.deepEqual([suite.scenarios[0]!.steps[1]!.eventually.map((one) => one.formaldef), fast.steps[1]!.eventually.map((one) => one.formaldef)], [['tally.boards > 0'], [undefined]]);
  assert.deepEqual([suite.scenarios[0]!.steps[4]!.kase.and.map((one) => one.formaldef), fast.steps[4]!.kase.and.map((one) => one.formaldef), fast.steps[1]!.kase.and.length], [['tally.boards > 0'], [undefined], 1]);
});

test('the explorer has the scenarios under The tests, a page each with its steps and what the last run decided of them, and each operation leads to the scenarios that call it', async () => {
  const at = suiteWith(but('formaldef: count(output) == 3', 'formaldef: count(output) == 2'));
  const suite = readSuite(at);
  const bare = wikiOf(suite, null);
  assert.deepEqual(scenarioPagesOf(bare).map((page) => [page.id, page.kind, page.nav]), [['scenarios', 'Scenarios', undefined], ['scenario-A-board-is-made--then-counted', 'Scenario', 'scenarios']]);
  const [list, page] = scenarioPagesOf(bare).map((one) => one.body);
  assert.match(list!, /<a href="#scenario-A-board-is-made--then-counted">A board is made, then counted<\/a>.*<a href="#background-test-base">test\/base<\/a>.*<a class="mono" href="#op-Enter">Enter<\/a>, <a class="mono" href="#op-CreateBoard">CreateBoard<\/a>, <a class="mono" href="#op-ListBoards">ListBoards<\/a><\/td><td>5<\/td><td><span class="res nr">○ not run<\/span>/s);
  // The journey, a row each line, in its words: where it starts, what somebody does, what is found. Whether what is found is checked is in a column of its own, after the word.
  const rows = [...page!.matchAll(/<tr(?: id="([^"]*)")? class="citizen"[^>]*><td><span class="gk">(\w+)<\/span><\/td><td>(.*?)<\/td><td>(.*?)<\/td>/g)].map(([, id, word, mark, says]) => [word, id, says!.replace(/<[^>]+>/g, ''), /class="mk (\w+)"/.exec(mark!)?.[1]]);
  assert.deepEqual(rows, [
    ['Given', undefined, 'One board, Invoices. test/base', undefined],
    ['When', 'step-A-board-is-made--then-counted-steps-1', 'a visitor enters as the member they are', undefined],
    ['When', 'step-A-board-is-made--then-counted-steps-2', 'a member makes a board', undefined],
    ['Then', 'clause-A-board-is-made--then-counted-steps-2-and-1', 'it is not counted yet', 'checked'],
    ['Then', 'clause-A-board-is-made--then-counted-steps-2-eventually-1', 'eventually it is counted', 'checked'],
    ['When', 'step-A-board-is-made--then-counted-steps-3', 'a member makes another, named after the first', undefined],
    ['Then', 'clause-A-board-is-made--then-counted-steps-3-and-1', 'it is the board after the one the first step made', 'checked'],
    ['When', 'step-A-board-is-made--then-counted-steps-4', 'the name is blank', undefined],
    ['Then', 'clause-A-board-is-made--then-counted-steps-4-and-1', 'the member is refused', 'told'],
    ['When', 'step-A-board-is-made--then-counted-steps-5', 'a member reads the boards', undefined],
    ['Then', 'clause-A-board-is-made--then-counted-steps-5-and-1', 'the three are told', 'checked'],
  ]);
  // What a line is, formally, is under it, folded as a formaldef is: the operation called and with what, and what decides a Then.
  assert.match(page!, /<tr id="step-A-board-is-made--then-counted-steps-2" class="citizen" data-source="scenarios\/a-board-is-made-then-counted\.yml:8"><td><span class="gk">When<\/span><\/td><td><\/td><td>a member makes a board<\/td><td><a class="mono" href="#op-CreateBoard">CreateBoard<\/a><\/td><td><span class="res nr">○ not run<\/span> <\/td><\/tr><tr class="formal-row"><td colspan="5"><div class="formaldef"><dl class="meta"><dt>Caller<\/dt><dd><a href="#actor-member">member<\/a><\/dd><dt>Calls<\/dt><dd><a class="mono" href="#op-CreateBoard">CreateBoard<\/a><\/dd><dt>Triggered by<\/dt><dd>there is one board only<pre class="elo">.*?<\/pre><\/dd><dt>Sends<\/dt><dd>.*?Suppliers.*?<\/dd><dt>Answers<\/dt><dd><span class="mono">201<\/span><\/dd><dt>Waits<\/dt><dd>2 s at most<\/dd><\/dl><\/div><\/td><\/tr>/);
  assert.match(page!, /<td><a class="mono" href="#op-CreateBoard">CreateBoard<\/a><br><span class="m s">refused<\/span><\/td>/);
  assert.match(page!, /<dt>Answers<\/dt><dd><span class="mono">400 boards\.nameRequired<\/span><\/dd><dt>Refused for<\/dt><dd>it has a name<\/dd>/);
  assert.match(page!, /<td><span class="mk checked"[^>]*>[^<]*<\/span><\/td><td><span class="m">eventually<\/span> it is counted<\/td><td><\/td><td><\/td><\/tr><tr class="formal-row"><td colspan="5"><div class="formaldef"><pre class="elo">/);
  // An operation leads to the scenarios that call it, and one no scenario calls says nothing of them.
  const operation = (name: string): string => specPagesOf(bare).find((one) => one.id === `op-${name}`)!.body;
  assert.match(operation('CreateBoard'), /<dt>Scenarios<\/dt><dd><a href="#scenario-A-board-is-made--then-counted">A board is made, then counted<\/a><\/dd>/);
  const html = documentOf(bare, { css: '', script: '' }, { name: 'boards', generated: 'now', runner: 'opspicy .' });
  assert.match(html, /<a href="#scenarios">Scenarios<span>1<\/span><\/a>/);
  assert.match(html, /<section class="page" id="scenario-A-board-is-made--then-counted" data-kind="Scenario" data-nav="scenarios"/);
  // A suite that says no scenario has no page of them, and no entry in the menu.
  const none = wikiOf(readSuite(boardsSuite()), null);
  assert.deepEqual(scenarioPagesOf(none), []);
  assert.doesNotMatch(documentOf(none, { css: '', script: '' }, { name: 'boards', generated: 'now', runner: 'opspicy .' }), /#scenarios/);
  assert.doesNotMatch(specPagesOf(none).find((one) => one.id === 'op-CreateBoard')!.body, /<dt>Scenarios<\/dt>/);
  // What the last run decided: the steps that passed, the one that failed with what did not hold.
  const report = join(at, 'last.json');
  await opspicy([at, '--scenarios', `--report=${report}`], env);
  const ran = wikiOf(suite, parseReport(readFileSync(report, 'utf8')));
  assert.deepEqual([ran.scenarios[0]!.result, ran.scenarios[0]!.steps.map((step) => step.result)], ['failed', ['passed', 'passed', 'passed', 'passed', 'failed']]);
  const told = scenarioPagesOf(ran)[1]!.body;
  assert.match(told, /a member reads the boards<div class="fail"><ul class="list "><li>and &quot;the three are told&quot; does not hold after the call<\/li><\/ul><\/div>/);
  assert.match(told, /<dt>Last run<\/dt><dd><span class="res ko">✗ failed<\/span><\/dd>/);
  // A scenario rewritten since the run is not the one that was run.
  const since = wikiOf(readSuite(suiteWith(but('  When a member reads the boards', '  When a member reads them', but('  - when: a member reads the boards', '  - when: a member reads them')))), parseReport(readFileSync(report, 'utf8')));
  assert.deepEqual([since.scenarios[0]!.result, since.scenarios[0]!.steps.map((step) => step.result)], ['notrun', ['notrun', 'notrun', 'notrun', 'notrun', 'notrun']]);
});
