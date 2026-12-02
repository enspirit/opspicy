// The API of the served explorer, against a system that really answers: a keeper of boards, in
// this process, and the suite that specifies it, on disk (system.ts). Nothing is mocked: a case
// is run as the runner runs it, over the wire.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { configurationOf } from '../src/configuration.ts';
import { call, health, isStreamed, ran, reportAfter, review, run, runs } from '../src/explorer/api.ts';
import type { Bench } from '../src/explorer/api.ts';
import { parseReport } from '../src/report-file.ts';
import { serverOf } from '../src/explorer/server.ts';
import { documentAt, optionsOf } from '../src/explorer/site.ts';
import { readSuite } from '../src/files.ts';
import { operationLines } from '../src/report.ts';
import { boardKeeper, boardsSuite } from './system.ts';
import { listening, over } from './wire.ts';

type Body = Record<string, any>;

const root = boardsSuite();
let keeper: Awaited<ReturnType<typeof boardKeeper>>;
let bench: Bench;
let guarded: Bench;
const everything: string[] = [];
const asked = async (told: ReturnType<typeof run> | ReturnType<typeof health>): Promise<{ status: number; body: Body }> => {
  const { status, body } = await told;
  everything.push(JSON.stringify(body));
  return { status, body: body as Body };
};

before(async () => {
  keeper = await boardKeeper();
  process.env.BOARDS_API = keeper.origin;
  process.env.BOARDS_MAY_BE_EMPTIED = 'yes';
  const config = await configurationOf(root);
  bench = { root, config, name: 'boards', version: '4f2c1ab', lastMode: () => null };
  guarded = { ...bench, config: { ...config, mayEmptyTheDatabase: false }, lastMode: () => 'complete' };
});
after(() => keeper.close());

test('the suite the API is shown on reads', () => assert.deepEqual(readSuite(root).problems, []));

test('it says what it serves: the specification, the system it runs against, whether its database is somebody\'s, and the runs it can make', async () => {
  assert.deepEqual(await asked(health(bench)), { status: 200, body: { name: 'boards', version: '4f2c1ab', target: keeper.origin, protected: false, modes: ['fast', 'complete'], mode: 'fast' } });
  assert.deepEqual((await asked(health(guarded))).body, { name: 'boards', version: '4f2c1ab', target: keeper.origin, protected: true, modes: ['fast', 'complete'], mode: 'complete' });
});

/**
 * As on a terminal, where the runner colours what it says. A test is run with no terminal, where
 * it colours nothing: the page being told no colour is held here, where there is some to take off.
 */
async function onTerminal<T>(work: () => T | Promise<T>): Promise<T> {
  const was = Object.getOwnPropertyDescriptor(process.stdout, 'isTTY');
  Object.defineProperty(process.stdout, 'isTTY', { value: true, configurable: true });
  try {
    return await work();
  } finally {
    if (was) Object.defineProperty(process.stdout, 'isTTY', was);
    else Reflect.deleteProperty(process.stdout, 'isTTY');
  }
}

test('a case that passes is run from its Background and told: its call, its answer, and the whole log, as text with no colour of a terminal', async () => {
  const seeded = keeper.seeded();
  const coloured = await onTerminal(() => operationLines({ operation: readSuite(root).operations[0]!, outcomes: [], gaps: [] }));
  assert.ok(coloured.some((line) => /\u001b\[\d+m/.test(line)));
  const { status, body } = await onTerminal(() => asked(run(bench, { case: 'case-CreateBoard-counterexamples-1' })));
  assert.equal(status, 200);
  assert.deepEqual({ ...body, seconds: 0, log: [] }, { result: 'passed', mode: 'fast', seconds: 0, background: 'test/base', request: { actor: 'member', method: 'POST', path: '/api/boards', sent: { name: '  ' } }, answer: { status: 400, body: { code: 'boards.nameRequired' } }, failed: [], log: [] });
  assert.equal(keeper.seeded(), seeded + 1);
  assert.equal(typeof body.seconds, 'number');
  assert.match(body.log[0], /^CreateBoard — Member · POST \/api\/boards · boards\/operations\/CreateBoard\.yml$/);
  assert.ok(body.log.some((line: string) => /✓ counterexample: the name is blank/.test(line)));
  assert.ok(body.log.some((line: string) => /member signs in: POST \/login ← 200$/.test(line)));
  const at = (told: RegExp): number => body.log.findIndex((line: string) => told.test(line));
  assert.ok(at(/^ +\d+ ms {2}· the Background test\/base is set$/) > 0 && at(/· the Background test\/base is set/) < at(/member signs in/));
  assert.ok(at(/^ +\d+ ms {2}· member signs in: POST \/login ← 200$/) > 0 && at(/^ +\d+ ms {2}→ POST \/api\/boards {2}as member$/) > 0);
  assert.ok(body.log.some((line: string) => /→ POST \/api\/boards/.test(line)));
  assert.deepEqual(body.log.filter((line: string) => /\u001b/.test(line)), []);
});

test('an example and a counterexample a condition gives are run the same way, in the mode asked', async () => {
  const made = (await asked(run(bench, { case: 'case-CreateBoard-examples-1', mode: 'complete' }))).body;
  assert.deepEqual([made.result, made.mode, made.answer], ['passed', 'complete', { status: 201, body: { id: 2, name: 'Suppliers' } }]);
  const refusedAs = (await asked(run(bench, { case: 'case-CreateBoard-ReqPre-1-violated' }))).body;
  assert.deepEqual([refusedAs.result, refusedAs.request, refusedAs.answer], ['passed', { actor: 'visitor', method: 'POST', path: '/api/boards', sent: { name: 'Suppliers' } }, { status: 401, body: { code: 'auth.signedOut' } }]);
});

test('a case that fails says what did not hold, with the clause it is said of', async () => {
  const { body } = await asked(run(bench, { case: 'case-RenameBoard-examples-1' }));
  assert.equal(body.result, 'failed');
  assert.deepEqual(body.request, { actor: 'member', method: 'PUT', path: '/api/boards/1', sent: { name: 'Bills' } });
  assert.deepEqual(body.failed, [{ ref: 'clause-RenameBoard-DomPost-1', says: 'DomPost "the board has the name given" does not hold after the call' }]);
  assert.ok(body.log.some((line: string) => /✗ example: a member renames a board/.test(line)));
});

test('what an example alone also shows is a clause with an address: when it does not hold, the page is told where it is', async () => {
  const other = boardsSuite();
  const file = join(other, 'specification/boards/observations/ListBoards.yml');
  writeFileSync(file, readFileSync(file, 'utf8').replace("== 'Invoices'", "== 'Bills'"));
  const { body } = await asked(run({ ...bench, root: other }, { case: 'case-ListBoards-examples-1' }));
  assert.deepEqual([body.result, body.failed], ['failed', [{ ref: 'clause-ListBoards-examples-1-and-1', says: 'and "it is the one board of the seed" does not hold after the call' }]]);
  assert.match(documentAt(optionsOf([other])), /<span class="also" id="clause-ListBoards-examples-1-and-1" data-source="boards\/observations\/ListBoards\.yml:\d+">/);
});

test('what did not hold is told in the suite\'s own words, with nothing of what was answered: that is in the log, as the runner tells it', async () => {
  const other = boardsSuite();
  const file = join(other, 'specification/boards/operations/CreateBoard.yml');
  writeFileSync(file, readFileSync(file, 'utf8').replace('then: 201', 'then: 200'));
  const { body } = await asked(run({ ...bench, root: other }, { case: 'case-CreateBoard-examples-1' }));
  assert.deepEqual([body.result, body.failed], ['failed', [{ says: 'answered 201 where 200 is said' }]]);
  assert.ok(body.log.some((line: string) => /^ +answered 201 where 200 is said: \{"id":2,"name":"Suppliers"\}$/.test(line)));
});

test('a case that sends what the world holds is told without it: what was sent, what was answered, and the log', async () => {
  const { body } = await asked(run(bench, { case: 'case-Enter-examples-1' }));
  assert.deepEqual([body.result, body.request], ['passed', { actor: 'visitor', method: 'POST', path: '/login', sent: { name: '•••', password: '•••' } }]);
  assert.deepEqual(body.answer, { status: 200, body: { name: '•••' } });
  assert.ok(body.log.some((line: string) => /^ +"password": "•••"$/.test(line)));
  assert.deepEqual(body.log.filter((line: string) => line.includes('s3cret-of-member')), []);
  const literal = (await asked(run(bench, { case: 'case-Enter-counterexamples-1' }))).body;
  assert.deepEqual(literal.request.sent, { name: '•••', password: 'wrong' });
});

test('a sign-in that fails is told without what it was tried with, whatever the configuration says of it', async () => {
  const signIn: Bench['config']['signIn'] = async (_browser, { pass }, who) => {
    throw new Error(`${who} cannot sign in with ${String(pass)}`);
  };
  const failing: Bench = { ...bench, config: { ...bench.config, signIn } };
  const { body } = await asked(run(failing, { case: 'case-CreateBoard-examples-1' }));
  assert.deepEqual([body.result, body.failed.length, /^the case could not be run/.test(body.failed[0].says)], ['error', 1, true]);
  assert.equal(JSON.stringify(body).includes('s3cret-of-member'), false);
  assert.deepEqual(await asked(call(failing, { operation: 'op-CreateBoard', input: { name: 'x' } })), { status: 400, body: { refused: '"member" could not be signed in.' } });
});

test('what is not a case, or not asked as one, is refused with why', async () => {
  assert.deepEqual(await asked(run(bench, { case: 'case-Nothing-examples-1' })), { status: 404, body: { refused: 'The specification has no case at "case-Nothing-examples-1".' } });
  assert.equal((await asked(run(bench, { case: 'case-CreateBoard-examples-1', mode: 'thorough' }))).status, 400);
  assert.equal((await asked(run(bench, 'case-CreateBoard-examples-1'))).status, 400);
});

test('where the database is somebody\'s, no case is run, and only what is entered by GET is called', async () => {
  const seeded = keeper.seeded();
  const refusedRun = await asked(run(guarded, { case: 'case-CreateBoard-examples-1' }));
  assert.deepEqual([refusedRun.status, /may be emptied.*sets its Background/.test(refusedRun.body.refused)], [403, true]);
  const refusedCall = await asked(call(guarded, { operation: 'op-CreateBoard', input: { name: 'x' } }));
  assert.deepEqual([refusedCall.status, /only what is entered by GET/.test(refusedCall.body.refused)], [403, true]);
  const read = await asked(call(guarded, { operation: 'op-ListBoards' }));
  assert.deepEqual([read.status, read.body.status, read.body.actor, read.body.body.map((board: Body) => typeof board.name)], [200, 200, 'member', read.body.body.map(() => 'string')]);
  assert.ok(read.body.body.length > 0);
  const refusedRead = await asked(call(guarded, { operation: 'op-ListBoards', actor: 'visitor' }));
  assert.deepEqual([refusedRead.body.status, refusedRead.body.body], [401, { code: 'auth.signedOut' }]);
  assert.equal(keeper.seeded(), seeded);
});

test('an operation is called once as an actor of the world, the route filled from the input, and nothing is put back in a seed', async () => {
  const seeded = keeper.seeded();
  const made = await asked(call(bench, { operation: 'op-CreateBoard', input: { name: 'By hand' } }));
  assert.deepEqual([made.status, made.body.status, made.body.body.name, made.body.actor, typeof made.body.seconds], [200, 201, 'By hand', 'member', 'number']);
  const asVisitor = await asked(call(bench, { operation: 'op-CreateBoard', input: { name: 'x' }, actor: 'visitor' }));
  assert.deepEqual([asVisitor.body.status, asVisitor.body.body, asVisitor.body.actor], [401, { code: 'auth.signedOut' }, 'visitor']);
  const renamed = await asked(call(bench, { operation: 'op-RenameBoard', input: { id: made.body.body.id, name: 'Other' }, actor: 'member' }));
  assert.deepEqual([renamed.body.status, renamed.body.body.name], [200, 'By hand']);
  assert.equal(keeper.seeded(), seeded);
  assert.deepEqual(await asked(call(bench, { operation: 'op-RenameBoard', input: { name: 'x' } })), { status: 400, body: { refused: 'the input gives no "id" for /api/boards/:id' } });
  assert.deepEqual((await asked(call(bench, { operation: 'op-CreateBoard', input: {}, actor: 'nobody' }))).body, { refused: 'Nobody is called "nobody" in the world.' });
  assert.equal((await asked(call(bench, { operation: 'op-Nothing', input: {} }))).status, 404);
});

test('nothing is run from the page of a suite that cannot be read, as the runner runs nothing of it; the file of another operation does not stop a case', async () => {
  const other = boardsSuite();
  const there: Bench = { ...bench, root: other };
  const [notes, renaming, entering] = ['notes.txt', 'boards/operations/RenameBoard.yml', 'boards/operations/Enter.yml'].map((file) => join(other, 'specification', file)) as [string, string, string];
  const seeded = keeper.seeded();
  writeFileSync(notes, 'What the suite does not read.');
  const unread = await asked(run(there, { case: 'case-CreateBoard-examples-1' }));
  assert.deepEqual([unread.status, /^The specification cannot be read, and nothing of it is run until it is: notes\.txt is not read/.test(unread.body.refused), keeper.seeded()], [400, true, seeded]);
  rmSync(notes);
  writeFileSync(renaming, `${readFileSync(renaming, 'utf8')}nonsense: true\n`);
  writeFileSync(entering, 'name: [Enter\n');
  assert.deepEqual(readSuite(other).problems.map((problem) => problem.slice(0, problem.indexOf(': '))).filter((file, at, all) => all.indexOf(file) === at), ['boards/operations/Enter.yml', 'boards/operations/RenameBoard.yml']);
  const own = await asked(run(there, { case: 'case-RenameBoard-examples-1' }));
  assert.deepEqual([own.status, /RenameBoard\.yml: the operation: "nonsense" is not something a specification says/.test(own.body.refused), keeper.seeded()], [400, true, seeded]);
  assert.deepEqual((await asked(run(there, { case: 'case-CreateBoard-examples-1' }))).body.result, 'passed');
  assert.equal(keeper.seeded(), seeded + 1);
});

test('two cases named to one address are run from the page no more than by the runner, neither of them; two operations at one are not called', async () => {
  const other = boardsSuite();
  const at = (file: string): string => join(other, 'specification', file);
  for (const file of ['boards/operations/CreateBoard.yml', 'boards/operations/RenameBoard.yml']) writeFileSync(at(file), readFileSync(at(file), 'utf8').replace(/^( +)- when: (a member .*)$/m, '$1- name: happy path\n$1  when: $2'));
  const seeded = keeper.seeded();
  const told = await asked(run({ ...bench, root: other }, { case: 'case-happy-path' }));
  assert.deepEqual([told.status, /^The specification cannot be read, and nothing of it is run until it is: the cases "happy path" .* are at the same address/.test(told.body.refused), keeper.seeded()], [400, true, seeded]);
  writeFileSync(at('boards/operations/Again.yml'), readFileSync(at('boards/observations/ListBoards.yml'), 'utf8').replace('name: ListBoards', 'name: List Boards'));
  writeFileSync(at('boards/observations/ListBoards.yml'), readFileSync(at('boards/observations/ListBoards.yml'), 'utf8').replace('name: ListBoards', 'name: List/Boards'));
  const called = await asked(call({ ...bench, root: other }, { operation: 'op-List-Boards' }));
  assert.deepEqual([called.status, /^The specification has 2 operations at "op-List-Boards"/.test(called.body.refused)], [409, true]);
});

test('a database that is not there keeps a case from being run, in a sentence that says nothing of its address: nothing is set, and the server did not fail', async () => {
  const seeded = keeper.seeded();
  const unreached: Bench = { ...bench, config: { ...bench.config, database: 'postgres://reader:a-password-of-the-database@127.0.0.1:1/boards' } };
  for (const mode of ['fast', 'complete']) {
    const told = await asked(run(unreached, { case: 'case-CreateBoard-examples-1', mode }));
    assert.deepEqual([told.status, /^The database cannot be reached: /.test(told.body.refused), /a-password-of-the-database|reader:/.test(told.body.refused)], [503, true, false], mode);
  }
  assert.equal(keeper.seeded(), seeded);
});

test('the database may be emptied where the configuration says so in so many words, and nowhere it only seems to', async () => {
  const seeded = keeper.seeded();
  for (const said of ['yes', 'true', 1, {}, undefined, null]) {
    const seeming: Bench = { ...bench, config: { ...bench.config, mayEmptyTheDatabase: said as unknown as boolean } };
    assert.equal((await asked(health(seeming))).body.protected, true, String(said));
    assert.equal((await asked(run(seeming, { case: 'case-CreateBoard-examples-1' }))).status, 403, String(said));
    assert.equal((await asked(call(seeming, { operation: 'op-CreateBoard', input: { name: 'x' } }))).status, 403, String(said));
  }
  assert.equal(keeper.seeded(), seeded);
});

test('who calls is somebody of the world, by their name: what every record has is nobody, and nothing is called', async () => {
  const boards = async (): Promise<number> => (await call(bench, { operation: 'op-ListBoards' }).then((told) => told.body as Body)).body.length;
  const before = await boards();
  for (const actor of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.deepEqual(await asked(call(bench, { operation: 'op-CreateBoard', input: { name: 'Nobody\'s' }, actor })), { status: 400, body: { refused: `Nobody is called "${actor}" in the world.` } });
  }
  assert.equal(await boards(), before);
});

test('the review is written beside the specification, which still reads, and nothing else is', async () => {
  const told = await asked(Promise.resolve(review(bench, '# Specification review\n\n- specification: boards\n')));
  assert.deepEqual(told, { status: 200, body: { path: join(root, 'review.md') } });
  assert.equal(readFileSync(join(root, 'review.md'), 'utf8'), '# Specification review\n\n- specification: boards\n');
  assert.deepEqual(readSuite(root).problems, []);
  assert.equal(review(bench, 'rm -rf').status, 400);
  assert.equal(existsSync(join(root, 'specification', 'review.md')), false);
  assert.deepEqual(readdirSync(root).filter((name) => name.startsWith('review')), ['review.md']);
});

test('the review is not written through what is no file of its own: a link to a file elsewhere, a directory', () => {
  const elsewhere = join(root, 'elsewhere.txt');
  const place = join(root, 'review.md');
  writeFileSync(elsewhere, 'somebody else\'s');
  for (const taken of [() => symlinkSync(elsewhere, place), () => symlinkSync(join(root, 'nowhere.txt'), place), () => mkdirSync(place)]) {
    rmSync(place, { recursive: true, force: true });
    taken();
    const told = review(bench, '# Specification review\n\nthrough a link\n');
    assert.deepEqual([told.status, /is not a file of its own/.test((told.body as Body).refused)], [409, true]);
    assert.deepEqual([readFileSync(elsewhere, 'utf8'), existsSync(join(root, 'nowhere.txt'))], ['somebody else\'s', false]);
  }
  rmSync(place, { recursive: true, force: true });
  assert.equal(review(bench, '# Specification review\n\nagain\n').status, 200);
  assert.deepEqual([readFileSync(place, 'utf8'), readdirSync(root).filter((name) => name.startsWith('review'))], ['# Specification review\n\nagain\n', ['review.md']]);
});

/** What a run of many cases told, a message at a time, to somebody who stays until its end, or leaves after so many cases were run. */
async function toldBy(on: Bench, asked: unknown, leavesAfter = Infinity): Promise<Body[]> {
  const answer = await runs(on, asked);
  assert.ok(isStreamed(answer), JSON.stringify(answer));
  const messages: Body[] = [];
  await answer.stream(
    (message) => messages.push(message),
    () => messages.filter((one) => one.is === 'ran').length >= leavesAfter,
  );
  everything.push(JSON.stringify(messages));
  return messages;
}

test('every case of the suite is run when it is asked, and each is told as it is run: what is to be run, then each case before and after, then the counts', async () => {
  const messages = await toldBy(bench, {});
  const [started, ended] = [messages[0]!, messages.at(-1)!];
  assert.deepEqual([started.is, started.mode, started.module, started.cases], ['started', 'fast', undefined, 10]);
  assert.deepEqual(started.operations.map((one: Body) => [one.ref, one.name, one.cases.length]), [['op-CreateBoard', 'CreateBoard', 3], ['op-Enter', 'Enter', 2], ['op-RenameBoard', 'RenameBoard', 3], ['op-ListBoards', 'ListBoards', 2]]);
  // Each case is said before it is run, then told: in the order of what was to be run, one at a time.
  const during = messages.slice(1, -1);
  assert.deepEqual(during.map((one) => one.is), Array.from({ length: 10 }, () => ['running', 'ran']).flat());
  assert.deepEqual(during.filter((one) => one.is === 'running').map((one) => one.ref), started.operations.flatMap((one: Body) => one.cases));
  assert.deepEqual(during.filter((one) => one.is === 'ran').map((one) => one.ref), started.operations.flatMap((one: Body) => one.cases));
  // The keeper of boards has its fault: one case fails, and says what did not hold, with the clause it is said of.
  assert.deepEqual(during.filter((one) => one.is === 'ran' && one.result !== 'passed').map((one) => [one.ref, one.operation, one.result, one.failed]), [
    ['case-RenameBoard-examples-1', 'RenameBoard', 'failed', [{ ref: 'clause-RenameBoard-DomPost-1', says: 'DomPost "the board has the name given" does not hold after the call' }]],
  ]);
  assert.deepEqual([ended.is, ended.passed, ended.failed, ended.errors, ended.stopped, ended.report], ['ended', 9, 1, 0, false, null]);
  assert.ok(typeof ended.seconds === 'number' && during.every((one) => one.is === 'running' || typeof one.seconds === 'number'));
});

test('the cases of one module are run when its anchor is given, in the mode asked; a run that ended is written as the report of the explorer, as the runner writes it', async () => {
  const report = join(root, 'last.json');
  const reporting: Bench = { ...bench, report };
  try {
    const messages = await toldBy(reporting, { module: 'module-boards', mode: 'complete' });
    assert.deepEqual([messages[0]!.mode, messages[0]!.module, messages[0]!.cases], ['complete', 'module-boards', 10]);
    assert.deepEqual([messages.at(-1)!.report, messages.at(-1)!.stopped], [report, false]);
    const written = parseReport(readFileSync(report, 'utf8'))!;
    assert.deepEqual([written.narrowed, written.fast, written.stopped, written.operations.map((one) => `${one.name}: ${one.cases.length}, ${one.cases.filter((kase) => kase.findings.length).length} failing`)], [
      ['module boards'],
      false,
      false,
      ['CreateBoard: 3, 0 failing', 'Enter: 2, 0 failing', 'RenameBoard: 3, 1 failing', 'ListBoards: 2, 0 failing'],
    ]);
    // The whole suite, run again: the report says so, and nothing is left beside it.
    await toldBy(reporting, {});
    assert.deepEqual([parseReport(readFileSync(report, 'utf8'))!.narrowed, readdirSync(root).filter((file) => file.startsWith('last.json'))], [[], ['last.json']]);
    // Where the report cannot be written, the run is told all the same, with why it is not kept.
    const nowhere = await toldBy({ ...bench, report: join(root, 'no-such-directory', 'last.json') }, {});
    assert.deepEqual([nowhere.at(-1)!.passed, nowhere.at(-1)!.report, /^The report could not be written to .*no-such-directory/.test(nowhere.at(-1)!.unwritten)], [9, null, true]);
  } finally {
    rmSync(report, { force: true });
  }
});

test('one operation, and one case, are run the same way; less than the suite is added to the report there was, which still tells what was run before', async () => {
  const report = join(root, 'added.json');
  const reporting: Bench = { ...bench, report };
  const told = (): string[] => parseReport(readFileSync(report, 'utf8'))!.operations.map((one) => `${one.name}: ${one.cases.length}`);
  try {
    // With no report yet, the report is of what was asked, and says so.
    const one = await toldBy(reporting, { operation: 'op-RenameBoard' });
    assert.deepEqual([one[0]!.cases, one[0]!.operations.map((each: Body) => each.name), one.at(-1)!.passed, one.at(-1)!.failed], [3, ['RenameBoard'], 2, 1]);
    assert.deepEqual([parseReport(readFileSync(report, 'utf8'))!.narrowed, told()], [['operation RenameBoard'], ['RenameBoard: 3']]);
    // A case alone is added to it: its operation is told with that one case, and the report is of several runs.
    const alone = await toldBy(reporting, { case: 'case-CreateBoard-counterexamples-1' });
    assert.deepEqual([alone.map((each) => each.is), alone[2]!.ref, alone.at(-1)!.passed], [['started', 'running', 'ran', 'ended'], 'case-CreateBoard-counterexamples-1', 1]);
    assert.deepEqual([parseReport(readFileSync(report, 'utf8'))!.narrowed, told()], [['several runs from the explorer'], ['RenameBoard: 3', 'CreateBoard: 1']]);
    // The whole suite is the report, as the runner writes it; an operation run after it takes its place there, and the report is still of the suite.
    await toldBy(reporting, {});
    assert.deepEqual([parseReport(readFileSync(report, 'utf8'))!.narrowed, told()], [[], ['CreateBoard: 3', 'Enter: 2', 'RenameBoard: 3', 'ListBoards: 2']]);
    await toldBy(reporting, { operation: 'op-Enter', mode: 'complete' });
    const after = parseReport(readFileSync(report, 'utf8'))!;
    assert.deepEqual([after.narrowed, after.fast, told()], [[], false, ['CreateBoard: 3', 'Enter: 2', 'RenameBoard: 3', 'ListBoards: 2']]);
  } finally {
    rmSync(report, { force: true });
  }
});

test('a case run alone takes the place of that case in the report, by what it is, and of no other', () => {
  const kase = (when: string, findings: string[] = [], kind: 'example' | 'counterexample' = 'example') => ({ kind, when, generated: false, findings, ms: 1 });
  const before = { format: 'opspicy-report/1' as const, when: '2026-11-01T00:00:00.000Z', narrowed: [], fast: true, stopped: false, operations: [{ file: 'boards/operations/RenameBoard.yml', name: 'RenameBoard', cases: [kase('a member renames a board', ['it failed']), kase('the name is empty', [], 'counterexample')], gaps: ['a gap'] }], scenarios: [] };
  const suite = readSuite(root);
  const operation = suite.operations.find((one) => one.name === 'RenameBoard')!;
  const outcome = { kase: operation.cases[0]!, findings: [], kept: [], wire: [], ms: 9 };
  const after = reportAfter(before, [{ operation, outcomes: [outcome], gaps: [] }], { when: '2026-11-30T00:00:00.000Z', narrowed: [], fast: false, stopped: false }, { of: 'case', operation: 'RenameBoard', kase: 'a member renames a board' });
  assert.deepEqual([after.when, after.fast, after.narrowed, after.operations[0]!.cases.map((one) => [one.when, one.findings, one.ms]), after.operations[0]!.gaps], ['2026-11-30T00:00:00.000Z', false, [], [['a member renames a board', [], 9], ['the name is empty', [], 1]], ['a gap']]);
});

test('the whole telling of a case is kept once it is run, alone or among others, and told when it is asked for: its call, its answer and its log', async () => {
  const fresh: Bench = { ...bench, root: boardsSuite() };
  assert.deepEqual(ran(fresh, 'case-CreateBoard-examples-1'), { status: 200, body: null });
  assert.equal(ran(fresh, null).status, 400);
  await toldBy(fresh, { operation: 'op-RenameBoard' });
  const kept = (await asked(Promise.resolve(ran(fresh, 'case-RenameBoard-examples-1')))).body;
  assert.deepEqual([kept.result, kept.mode, kept.background, kept.request.method, kept.answer.status, kept.failed.map((one: Body) => one.ref)], ['failed', 'fast', 'test/base', 'PUT', 200, ['clause-RenameBoard-DomPost-1']]);
  assert.match(kept.log.join('\n'), /^RenameBoard — Member · PUT \/api\/boards\/:id · [\s\S]*✗ example: a member renames a board[\s\S]*→ PUT \/api\/boards\/1 {2}as member/);
  // The others of the suite were not run, and none of them is kept; one run alone then is.
  assert.equal(ran(fresh, 'case-CreateBoard-examples-1').body, null);
  await asked(run(fresh, { case: 'case-CreateBoard-examples-1' }));
  assert.equal((ran(fresh, 'case-CreateBoard-examples-1').body as Body).result, 'passed');
});

test('a run nobody waits for stops before its next case, says so, and writes no report', async () => {
  const report = join(root, 'left.json');
  const messages = await toldBy({ ...bench, report }, {}, 3);
  assert.deepEqual(messages.map((one) => one.is), ['started', 'running', 'ran', 'running', 'ran', 'running', 'ran', 'ended']);
  assert.deepEqual([messages.at(-1)!.passed, messages.at(-1)!.stopped, messages.at(-1)!.report, existsSync(report)], [3, true, null, false]);
});

test('no run of many cases is made where none of one is: a module the suite has not, a mode that is none, a database that is somebody\'s', async () => {
  const refusedAs = async (on: Bench, asked: unknown): Promise<unknown[]> => {
    const answer = await runs(on, asked);
    return isStreamed(answer) ? ['streamed'] : [answer.status, (answer.body as Body).refused];
  };
  assert.deepEqual(await refusedAs(bench, { module: 'module-nowhere' }), [404, 'The specification has no module at "module-nowhere".']);
  assert.deepEqual((await refusedAs(bench, { mode: 'slow' }))[0], 400);
  assert.deepEqual(await refusedAs(guarded, {}), [403, 'This stack does not say that its database may be emptied, and running a case sets its Background, which empties it.']);
});

test('over HTTP, a run of many cases is told a line at a time, as JSON, while it is under way; nothing else is run or called until its last word', async () => {
  const server = serverOf(optionsOf([root, '--name=boards']), bench);
  const port = await listening(server);
  const json = { 'content-type': 'application/json' };
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/runs`, { method: 'POST', headers: json, body: '{"module":"module-boards"}' });
    assert.deepEqual([response.status, response.headers.get('content-type'), response.headers.get('x-frame-options')], [200, 'application/x-ndjson; charset=utf-8', 'DENY']);
    // While it is told, a case asked alone is refused: one at a time.
    const reader = response.body!.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    assert.match(first, /^\{"is":"started","mode":"fast","module":"module-boards","cases":10,/);
    assert.deepEqual((await over(port, 'POST', '/api/run', json, '{"case":"case-CreateBoard-examples-1"}')).body, { refused: 'A case is being run, or an operation called: one at a time.' });
    let rest = '';
    for (let read = await reader.read(); !read.done; read = await reader.read()) rest += new TextDecoder().decode(read.value);
    const lines = (first + rest).trimEnd().split('\n').map((line) => JSON.parse(line) as Body);
    everything.push(first + rest);
    assert.deepEqual([lines.length, lines.at(-1)!.is, lines.at(-1)!.passed, lines.at(-1)!.failed], [22, 'ended', 9, 1]);
    // Its last word said, the next is run; and what is not the page's own, or not asked as JSON, is refused as any run is.
    assert.equal((await over(port, 'POST', '/api/run', json, '{"case":"case-CreateBoard-examples-1"}')).status, 200);
    assert.equal((await over(port, 'POST', '/api/runs', { ...json, origin: 'http://evil.example' }, '{}')).status, 403);
    assert.equal((await over(port, 'POST', '/api/runs', { 'content-type': 'text/plain' }, '{}')).status, 400);
    assert.deepEqual((await over(port, 'POST', '/api/runs', json, '{"module":"module-nowhere"}')).body, { refused: 'The specification has no module at "module-nowhere".' });
    // What a case told is asked for by its anchor, by the page and by nobody else.
    const kept = await over(port, 'GET', '/api/ran?case=case-RenameBoard-examples-1');
    everything.push(JSON.stringify(kept.body));
    assert.deepEqual([kept.status, kept.body.result, kept.body.failed.length, Array.isArray(kept.body.log)], [200, 'failed', 1, true]);
    const none = await over(port, 'GET', '/api/ran?case=case-Nothing-examples-1');
    assert.deepEqual([none.status, none.body], [200, null]);
    assert.equal((await over(port, 'GET', '/api/ran')).status, 400);
    assert.equal((await over(port, 'GET', '/api/ran?case=case-RenameBoard-examples-1', { origin: 'http://evil.example' })).status, 403);
  } finally {
    server.close();
  }
});

test('over HTTP, a run whose asker leaves stops: the next one is not kept waiting for cases nobody reads', async () => {
  const server = serverOf(optionsOf([root, '--name=boards']), bench);
  const port = await listening(server);
  const seeded = keeper.seeded();
  try {
    const leaving = new AbortController();
    const response = await fetch(`http://127.0.0.1:${port}/api/runs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: leaving.signal });
    await response.body!.getReader().read();
    leaving.abort();
    // The run sees it at its next case, and its server is free again: asked until it is.
    let status = 409;
    for (let tries = 0; status === 409 && tries < 200; tries++) {
      await new Promise((later) => setTimeout(later, 10));
      status = (await over(port, 'POST', '/api/call', { 'content-type': 'application/json' }, '{"operation":"op-ListBoards"}')).status;
    }
    assert.equal(status, 200);
    assert.ok(keeper.seeded() - seeded < 10, `${keeper.seeded() - seeded} cases were run`);
  } finally {
    server.close();
  }
});

test('over HTTP, the API answers the page its server gave and nobody else, a run at a time; without it the explorer is read and runs nothing', async () => {
  const options = optionsOf([root, '--name=boards']);
  const server = serverOf(options, bench);
  const reading = serverOf(options, null);
  const [port, readingPort] = [await listening(server), await listening(reading)];
  const json = { 'content-type': 'application/json' };
  try {
    const page = await over(port, 'GET', '/');
    assert.equal(page.status, 200);
    assert.match(String(page.headers['content-security-policy']), /default-src 'none'.*connect-src 'self'/);
    assert.match(page.body.text, /<section class="page" id="op-CreateBoard"/);
    assert.equal((await over(port, 'GET', '/api/health')).body.target, keeper.origin);
    assert.equal((await over(port, 'GET', '/api/health', { origin: `http://127.0.0.1:${port}` })).status, 200);
    assert.equal((await over(port, 'GET', '/api/health', { origin: 'http://evil.example' })).status, 403);
    assert.equal((await over(port, 'GET', '/api/health', { host: 'evil.example' })).status, 403);
    assert.equal((await over(port, 'POST', '/api/run', { 'content-type': 'text/plain' }, '{"case":"case-CreateBoard-examples-1"}')).status, 400);
    assert.equal((await over(port, 'POST', '/api/run', { ...json, origin: 'http://evil.example' }, '{"case":"case-CreateBoard-examples-1"}')).status, 403);
    assert.equal((await over(port, 'DELETE', '/api/run')).status, 404);
    const both = await Promise.all([1, 2].map(() => over(port, 'POST', '/api/run', json, '{"case":"case-CreateBoard-examples-1"}')));
    assert.deepEqual(both.map((one) => one.status).sort(), [200, 409]);
    assert.equal((await over(port, 'POST', '/api/call', json, '{"operation":"op-CreateBoard","input":{"name":"Over HTTP"}}')).body.status, 201);
    const calling = '{"operation":"op-CreateBoard","input":{"name":"Meanwhile"}}';
    const mixed = await Promise.all([over(port, 'POST', '/api/run', json, '{"case":"case-CreateBoard-examples-1"}'), over(port, 'POST', '/api/call', json, calling)]);
    assert.deepEqual(mixed.map((one) => one.status).sort(), [200, 409]);
    assert.deepEqual(mixed.find((one) => one.status === 409)!.body, { refused: 'A case is being run, or an operation called: one at a time.' });
    assert.deepEqual((await Promise.all([1, 2].map(() => over(port, 'POST', '/api/call', json, calling)))).map((one) => one.status).sort(), [200, 409]);
    assert.equal((await over(port, 'POST', '/api/call', json, calling)).body.status, 201);
    for (const one of mixed) everything.push(JSON.stringify(one.body));
    assert.equal((await over(port, 'PUT', '/api/review', { 'content-type': 'text/markdown' }, '# Specification review\n\nover HTTP\n')).body.path, join(root, 'review.md'));
    assert.deepEqual(await over(readingPort, 'GET', '/api/health').then((one) => [one.status, /served to be read/.test(one.body.refused)]), [404, true]);
    assert.equal((await over(readingPort, 'GET', '/')).status, 200);
    assert.equal((await over(readingPort, 'POST', '/')).status, 405);
    for (const one of both) everything.push(JSON.stringify(one.body));
  } finally {
    server.close();
    reading.close();
  }
});

test('from a container, with --allow-api-on-any-host, a case is run by the API asked through the port the host reaches, and a page of another site is still refused', async () => {
  const server = serverOf(optionsOf([root, '--name=boards', '--api', '--host=0.0.0.0', '--allow-api-on-any-host']), bench);
  await new Promise<void>((started) => server.listen(0, '0.0.0.0', started));
  const port = (server.address() as AddressInfo).port;
  const json = { 'content-type': 'application/json' };
  try {
    const ran = await over(port, 'POST', '/api/run', json, '{"case":"case-CreateBoard-examples-1"}');
    assert.deepEqual([ran.status, ran.body.result], [200, 'passed']);
    everything.push(JSON.stringify(ran.body));
    const foreign = { origin: 'http://evil.example' };
    const rebinding = { host: `evil.example:${port}`, origin: `http://evil.example:${port}` };
    for (const headers of [foreign, rebinding]) {
      const refused = await over(port, 'POST', '/api/run', { ...json, ...headers }, '{"case":"case-CreateBoard-examples-1"}');
      assert.deepEqual([refused.status, refused.body], [403, { refused: 'The API answers the page this server gave, on this machine, and nobody else.' }], JSON.stringify(headers));
    }
  } finally {
    server.close();
  }
});

test('nothing the API told holds what an actor signs in with', () => {
  assert.ok(everything.length > 15);
  assert.deepEqual(everything.filter((told) => told.includes('s3cret-of-member')), []);
});
