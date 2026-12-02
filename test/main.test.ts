// The command, end to end: what it answers (0, 1, 2) and what it says, on the suite of test/boards/
// and against its keeper of boards, which runs in this process and is called over the wire.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { parseReport } from '../src/report-file.ts';
import { opspicy } from './command.ts';
import { CONFIG, boardKeeper, boardsSuite } from './system.ts';

const root = boardsSuite();
let keeper: Awaited<ReturnType<typeof boardKeeper>>;
let env: Record<string, string>;

before(async () => {
  keeper = await boardKeeper();
  env = { BOARDS_API: keeper.origin, BOARDS_MAY_BE_EMPTIED: 'yes' };
});
after(() => keeper.close());

/** A port of this machine where nothing listens: one that was just let go. */
async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  const { port } = server.address() as AddressInfo;
  await new Promise((closed) => server.close(closed));
  return port;
}

/** A sentence, and no trace of where the runner was when it gave up. */
const sentence = (err: string): boolean => err.trim().split('\n').length === 1 && !/^\s+at /m.test(err) && !/node:internal/.test(err);

test('a suite that reads is told so, and nothing is called: 0', async () => {
  const seeded = keeper.seeded();
  const { code, out } = await opspicy([root, '--check']);
  assert.deepEqual([code, out.trim()], [0, '4 specifications read, 1 conditions, 0 predicates and functions']);
  assert.equal(keeper.seeded(), seeded);
});

test('every case that was run passes: 0, and the run says it was narrowed', async () => {
  const { code, out } = await opspicy([root], { ...env, O: 'CreateBoard' });
  assert.equal(code, 0, out);
  assert.match(out, /1 operations, 0 observations, 3 cases: 3 pass, in \d+ s/);
  assert.match(out, /Asked: O=CreateBoard\. The rest of the suite was not run\./);
});

test('a case that does not pass: 1, with what did not hold', async () => {
  const { code, out } = await opspicy([root], env);
  assert.equal(code, 1, out);
  assert.match(out, /✗ example: a member renames a board\n +DomPost "the board has the name given" does not hold after the call/);
  assert.match(out, /3 operations, 1 observations, 10 cases: 9 pass, 1 fail/);
  assert.match(out, /\n0 gaps: /);
  assert.deepEqual(out.match(/^ {2}✗ .*$/gm), ['  ✗ example: a member renames a board']);
});

test('what is asked and not understood, or names no case, stops before anything is called: 2', async () => {
  const seeded = keeper.seeded();
  const cases: [Record<string, string>, string[], RegExp][] = [
    [{ ROBUST: 'maybe' }, [], /What is asked of the run is not understood:\n {2}ROBUST=maybe: one of no, only, generated, fuzzed/],
    [{ O: 'Nothing' }, [], /Nothing of the suite is what was asked for: no case was run\./],
    [{}, ['--chek'], /What is asked of the run is not understood:\n {2}--chek: one of --check, --fast, --fuzzed, --scenarios, --report=<file>/],
    [{}, ['--report', 'last.json'], /--report: one of --check, --fast, --fuzzed, --scenarios, --report=<file>/],
  ];
  for (const [asked, flags, told] of cases) {
    const { code, err } = await opspicy([...flags, root], { ...env, ...asked });
    assert.deepEqual([code, told.test(err)], [2, true], err);
  }
  assert.equal(keeper.seeded(), seeded);
});

test('asked for, the counterexamples the types give are made and run, each told by what it changes, and the others are run as they were', async () => {
  const fuzzed = await opspicy([root], { ...env, ROBUST: 'fuzzed' });
  assert.equal(fuzzed.code, 0, fuzzed.out);
  assert.match(fuzzed.out, /3 operations, 0 observations, 13 cases: 13 pass, in \d+ s/);
  // Of an input said as data, of one the state gives, and of one that fills the route.
  assert.match(fuzzed.out, /✓ counterexample: \.name: a list for a String {2}— for its type, BoardGiven {2}\[from the type\]\n/);
  assert.match(fuzzed.out, /✓ counterexample: \.password: left out {2}— for its type, Entering {2}\[from the type\]\n/);
  assert.match(fuzzed.out, /✓ counterexample: \.id: a text for an Int {2}— for its type, BoardRenamed {2}\[from the type\]\n/);
  assert.match(fuzzed.out, /\nAsked: the counterexamples made from the type of each input, 13 of the cases, told \[from the type\]\.\nAsked: ROBUST=fuzzed\. The rest of the suite was not run\.\n$/);
  // With the others, by the flag: the suite is as long as it says, and thirteen more.
  const all = await opspicy([root, '--fuzzed'], env);
  assert.equal(all.code, 1, all.out);
  assert.match(all.out, /3 operations, 1 observations, 23 cases: 22 pass, 1 fail/);
  assert.deepEqual(all.out.match(/^ {2}✗ .*$/gm), ['  ✗ example: a member renames a board']);
  // What was sent is the input of the example, changed: asked to see it, it is told.
  const sent = await opspicy([root], { ...env, ROBUST: 'fuzzed', CASE: '.id', LOG_LEVEL: 'DEBUG' });
  assert.match(sent.out, /→ PUT \/api\/boards\/x {2}as member\n\s+\{\n\s+"name": "Bills"\n\s+\}\n\s+← 400\n/);
});

test('a type the system does not hold an input to is found by the counterexample that breaks it, and by no other', async () => {
  const types = join('specification', 'boards', 'types.elo');
  const short = boardsSuite({ [types]: readFileSync(join(root, types), 'utf8').replace('BoardGiven = { name :? String }', "BoardGiven = { name :? String(s | 'boards.nameTooLong': length(s) <= 20) }") });
  const { code, out } = await opspicy([short], { ...env, ROBUST: 'fuzzed', O: 'CreateBoard' });
  assert.equal(code, 1, out);
  assert.deepEqual(out.match(/^ {2}[✓✗] .*$/gm)?.map((line) => line.replace(/ {2}— .*$/, '')), ['  ✓ counterexample: .: a text for a BoardGiven', '  ✓ counterexample: .name: a list for a String', '  ✗ counterexample: .name: a text of 21 characters (boards.nameTooLong)', '  ✓ counterexample: .extra: an attribute the type does not name']);
  assert.match(out, /✗ counterexample: \.name: a text of 21 characters .*\n +answered 201 where 400 is said: /);
});

test('the counterexamples of the types are asked for where the configuration does not say how what is not of its type is refused, or says no refusal: 2, and nothing is called', async () => {
  const seeded = keeper.seeded();
  const was = ", notOfItsType: '400 request.invalid'";
  const cases: [string, RegExp][] = [
    ['', /^The counterexamples made from the types are asked for, and the configuration does not say how what is not of its type is refused: its refusal says "notOfItsType", a status, and optionally a code, as in "400" or "400 request\.invalid"\.\n$/],
    [", notOfItsType: '200'", /^The configuration says that what is not of its type is refused as "200", which is no refusal: a status of 400 or more, and, if it says one, its code, as in "400" or "400 request\.invalid"\.\n$/],
    [", notOfItsType: 'refused'", /^The configuration says that what is not of its type is refused as "refused", which is no refusal: /],
  ];
  for (const [says, told] of cases) {
    const suite = boardsSuite({ 'config.ts': CONFIG.replace(was, says) });
    const { code, err } = await opspicy([suite, '--fuzzed'], env);
    assert.deepEqual([code, told.test(err)], [2, true], err);
  }
  assert.equal(keeper.seeded(), seeded);
  // Not asked for, a suite that does not say it runs as it did: what it does not say is not missed.
  assert.equal((await opspicy([boardsSuite({ 'config.ts': CONFIG.replace(was, '') })], { ...env, O: 'CreateBoard' })).code, 0);
});

test('where the configuration does not say the database may be emptied, nothing is run: 2', async () => {
  const seeded = keeper.seeded();
  // Said as a text, "no" would be a yes to who only asks whether something is said.
  const asText = boardsSuite({ 'config.ts': CONFIG.replace("process.env.BOARDS_MAY_BE_EMPTIED === 'yes'", 'process.env.BOARDS_MAY_BE_EMPTIED as unknown as boolean') });
  for (const suite of [root, asText]) {
    const { code, err } = await opspicy([suite], { ...env, BOARDS_MAY_BE_EMPTIED: 'no' });
    assert.deepEqual([code, /does not say that its database may be emptied/.test(err)], [2, true], err);
  }
  assert.equal(keeper.seeded(), seeded);
});

test('a suite that is not configured is told in a sentence, and nothing is run: 2', async () => {
  const cases: [string | null, RegExp][] = [
    [null, /config\.ts is not there: a suite says how it meets its system in its config\.ts/],
    ['export default {', /config\.ts cannot be read: /],
    ["throw new Error('no such thing as BOARDS');", /config\.ts cannot be read: no such thing as BOARDS/],
    ['export const configure = 1;', /config\.ts exports no configuration/],
    ["export default () => { throw new Error('it was not told where'); };", /config\.ts gives no configuration: it was not told where/],
    [CONFIG, /BOARDS_API is not set: the suite does not guess where the stack is/],
  ];
  for (const [config, told] of cases) {
    const { code, err } = await opspicy([boardsSuite({ 'config.ts': config })], {});
    assert.deepEqual([code, told.test(err), sentence(err)], [2, true, true], err);
  }
});

test('a suite is run where its directory is, whatever its name holds', async () => {
  const odd = join(mkdtempSync(join(tmpdir(), 'opspicy-')), 'a suite #1, 100%');
  cpSync(root, odd, { recursive: true });
  const { code, out, err } = await opspicy([odd], { ...env, O: 'CreateBoard' });
  assert.equal(code, 0, out + err);
});

test('a database or a system that cannot be reached is told in a sentence, before any case: 2', async () => {
  const seeded = keeper.seeded();
  const nowhere = `127.0.0.1:${await closedPort()}`;
  const withDatabase = boardsSuite({ 'config.ts': CONFIG.replace('refusal:', `database: 'postgres://reader:s3cret-of-the-database@${nowhere}/boards',\n  refusal:`) });
  const unreached = await opspicy([withDatabase], env);
  assert.deepEqual([unreached.code, /^The database cannot be reached: .*ECONNREFUSED/.test(unreached.err), sentence(unreached.err)], [2, true, true], unreached.err);
  assert.doesNotMatch(unreached.out + unreached.err, /s3cret-of-the-database/);
  const silent = await opspicy([root], { ...env, BOARDS_API: `http://${nowhere}` });
  assert.deepEqual([silent.code, silent.err.startsWith(`The system does not answer at http://${nowhere}: `), sentence(silent.err)], [2, true, true], silent.err);
  assert.equal(keeper.seeded(), seeded);
});

test('a report is written where it is asked, and one that cannot be is told before any case is run: 2', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'opspicy-')), 'last.json');
  const { code } = await opspicy([root, `--report=${file}`], { ...env, O: 'CreateBoard' });
  const report = parseReport(readFileSync(file, 'utf8'));
  assert.deepEqual([code, report?.narrowed, report?.operations.map((one) => [one.name, one.cases.length])], [0, ['O=CreateBoard'], [['CreateBoard', 3]]]);
  const seeded = keeper.seeded();
  const nowhere = join(tmpdir(), 'opspicy-no-such-directory', 'last.json');
  const refused = await opspicy([root, `--report=${nowhere}`], env);
  assert.deepEqual([refused.code, refused.err.startsWith(`The report cannot be written to ${nowhere}: ENOENT`), sentence(refused.err)], [2, true, true], refused.err);
  assert.deepEqual([keeper.seeded(), existsSync(nowhere)], [seeded, false]);
});

const UNSHOWN = 'name: ArchiveBoard\ndescription: A member puts a board away.\nagent: Member\nentry: POST /api/boards/archive\nReqPre:\n  - (x) the requester is signed in\n';

test('an operation that has no case is told, with what nothing shows of it, in the run and in its report', async () => {
  const suite = boardsSuite({ 'specification/boards/operations/ArchiveBoard.yml': UNSHOWN });
  const file = join(mkdtempSync(join(tmpdir(), 'opspicy-')), 'last.json');
  const { code, out } = await opspicy([suite, `--report=${file}`], env);
  assert.equal(code, 1, out);
  assert.match(out, /\nArchiveBoard — Member · POST \/api\/boards\/archive · boards\/operations\/ArchiveBoard\.yml\n {2}ReqPre  ✓ the requester is signed in\n {2}· no DomPre says the state it starts from\n {2}· no DomPost says the state it makes\n {2}· no example shows it succeed\n {2}· no counterexample violates "the requester is signed in"\n/);
  assert.match(out, /4 operations, 1 observations, 10 cases: 9 pass, 1 fail/);
  // The gaps are those of the operation that says no transition and that nothing shows: the others have none.
  assert.match(out, /\n4 gaps: /);
  const gaps = ['no DomPre says the state it starts from', 'no DomPost says the state it makes', 'no example shows it succeed', 'no counterexample violates "the requester is signed in"'];
  assert.deepEqual(parseReport(readFileSync(file, 'utf8'))?.operations.map((one) => [one.name, one.cases.length, one.gaps]).at(0), ['ArchiveBoard', 0, gaps]);
  const narrowed = await opspicy([suite], { ...env, CASE: 'blank' });
  assert.deepEqual([narrowed.code, /ArchiveBoard/.test(narrowed.out)], [0, false], narrowed.out);
});
