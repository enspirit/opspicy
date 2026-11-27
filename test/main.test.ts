// The command, end to end: what it answers (0, 1, 2) and what it says, on the suite of example/
// and against its keeper of boards, which runs in this process and is called over the wire.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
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

test('a suite that reads is told so, and nothing is called: 0', async () => {
  const seeded = keeper.seeded();
  const { code, out } = await opspicy([root, '--check']);
  assert.deepEqual([code, out.trim()], [0, '3 specifications read, 1 conditions, 1 predicates and functions']);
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
  assert.match(out, /3 operations, 0 observations, 6 cases: 5 pass, 1 fail/);
});

test('what is asked and not understood, or names no case, stops before anything is called: 2', async () => {
  const seeded = keeper.seeded();
  const cases: [Record<string, string>, string[], RegExp][] = [
    [{ ROBUST: 'maybe' }, [], /What is asked of the run is not understood:\n {2}ROBUST=maybe: one of no, only, generated/],
    [{ O: 'Nothing' }, [], /Nothing of the suite is what was asked for: no case was run\./],
    [{}, ['--chek'], /What is asked of the run is not understood:\n {2}--chek: one of --check, --fast, --report=<file>/],
    [{}, ['--report', 'last.json'], /--report: one of --check, --fast, --report=<file>/],
  ];
  for (const [asked, flags, told] of cases) {
    const { code, err } = await opspicy([...flags, root], { ...env, ...asked });
    assert.deepEqual([code, told.test(err)], [2, true], err);
  }
  assert.equal(keeper.seeded(), seeded);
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
