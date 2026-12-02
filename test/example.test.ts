// The example of the README, as a reader runs it: the suite of example/ against its splitter of
// shared expenses, which runs in this process and is called over the wire. It reads, it is
// complete, and a run of it finds the one fault the splitter has, and nothing else.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { splitter } from '../example/splitter.ts';
import { documentAt, optionsOf } from '../src/explorer/site.ts';
import { opspicy } from './command.ts';

const SUITE = fileURLToPath(new URL('../example/suite', import.meta.url));
/** The explorer of the example, as one document. */
const readSuiteHtml = (): string => documentAt(optionsOf([SUITE]));
let running: Awaited<ReturnType<typeof splitter>>;
let env: Record<string, string>;

// The splitter of these tests has its fault, as the reader of the README starts it: it is what a run is shown to find.
before(async () => {
  running = await splitter(0, { faulty: true });
  env = { SPLITTER_API: running.origin, SPLITTER_MAY_BE_EMPTIED: 'yes' };
});
after(() => running.close());

test('started without its fault, the splitter does what its suite says: a run of it, complete or fast, finds nothing', async () => {
  const sound = await splitter();
  try {
    for (const flags of [[], ['--fast']]) {
      const { code, out } = await opspicy([SUITE, ...flags], { SPLITTER_API: sound.origin, SPLITTER_MAY_BE_EMPTIED: 'yes' });
      assert.equal(code, 0, out);
      assert.match(out, /5 operations, 1 observations, 24 cases: 24 pass, in /);
      assert.doesNotMatch(out, /✗/);
    }
  } finally {
    await sound.close();
  }
});

test('the suite of the example reads, and nothing is called', async () => {
  const seeded = running.seeded();
  const { code, out } = await opspicy([SUITE, '--check']);
  assert.deepEqual([code, out.trim()], [0, '6 specifications read, 2 conditions, 8 predicates and functions, 1 scenarios']);
  assert.equal(running.seeded(), seeded);
});

test('a run finds the cent an uneven split loses, and only there: every clause is checked, and nothing is left unshown', async () => {
  const { code, out } = await opspicy([SUITE], env);
  assert.equal(code, 1, out);
  assert.deepEqual(out.match(/^ {2}✗ .*$/gm), ['  ✗ example: Ann pays a dinner for the three, which leaves a cent over']);
  assert.match(out, /✗ example: Ann pays a dinner .*\n +ReqPost "the balances still sum to zero" does not hold after the call\n/);
  assert.match(out, /✓ counterexample: the amount is nothing {2}— for its type, ExpenseGiven\n/);
  assert.match(out, /5 operations, 1 observations, 24 cases: 23 pass, 1 fail/);
  assert.match(out, /30 clauses: 29 checked, 1 told and not checked/);
  assert.match(out, /\n0 gaps: /);
});

test('the fast run finds it too: the fault is seen through the front door', async () => {
  const { code, out } = await opspicy([SUITE, '--fast'], env);
  assert.equal(code, 1, out);
  assert.match(out, /24 cases: 23 pass, 1 fail/);
});

test('its explorer is named after the system, says what it is first, and every link of what it says leads to a page', async () => {
  const out = join(mkdtempSync(join(tmpdir(), 'opspicy-')), 'explorer.html');
  const { code } = await opspicy(['explorer', SUITE, `--out=${out}`]);
  const html = readFileSync(out, 'utf8');
  assert.equal(code, 0);
  assert.match(html, /<title>Splitter · specification<\/title>/);
  assert.match(html, /<h1>Splitter<\/h1>\s*<p class="lead">A group&#39;s shared expenses, and who owes whom\.<\/p>/);
  const linked = [...html.matchAll(/<div class="prose[^"]*">[\s\S]*?<\/div>/g)].flatMap((block) => [...block[0].matchAll(/href="#([^"]+)"/g)].map((link) => link[1]));
  assert.deepEqual(linked, ['op-SignIn', 'op-SignOut', 'op-AddExpense', 'op-SettleUp', 'op-RemoveExpense', 'op-ListBalances']);
  for (const id of linked) assert.match(html, new RegExp(`<section class="page" id="${id}"`), id);
});

/** A state variable, as a page names it and leads to it. */
const linked = (state: string, said: string): string => `<a class="mono" href="#state-${state}">${said.replace(/[()*.]/g, '\\$&')}</a>`;

test('a page of an operation or of the state says what it reads and what it changes by nothing of the file: monitors and controls are removed, so none is shown', () => {
  const page = (id: string): string => readSuiteHtml().split(`<section class="page" id="${id}"`)[1]?.split('</section>')[0] ?? '';
  assert.doesNotMatch(page('op-SettleUp'), /<dt>(Monitors|Controls)<\/dt>/);
  assert.doesNotMatch(readSuiteHtml(), /Monitored by|Controlled by/);
});

test('the fast run observes, for each case, what its clauses read, an item by the route that tells it alone; the complete run, what its (+) clauses read too, and the database', async () => {
  const observed = (out: string, when: string): string[] => [...new Set([...out.matchAll(new RegExp(` observes, ${when}: GET (\\S+) ← (\\d+)`, 'g'))].map((match) => `${match[1]} ${match[2]}`))];
  const run = async (flags: string[], narrowed: Record<string, string>) => {
    const { code, out } = await opspicy([SUITE, ...flags], { ...env, ...narrowed, LOG_LEVEL: 'TRACE' });
    assert.equal(code, 0, out);
    return [observed(out, 'before'), observed(out, 'after')];
  };
  // Whoever reads the balances must be signed in: the session is looked at too, and first, as `members` is listed before `expenses`.
  const listing = { O: 'ListBalances', CASE: 'Cy reads' };
  assert.deepEqual([await run(['--fast'], listing), await run([], listing)], [[['/api/me 200', '/api/balances 200'], ['/api/me 200', '/api/balances 200']], [['/api/me 200', '/api/balances 200'], ['/api/me 200', '/api/balances 200']]]);
  // Taking an expense back reads that expense and the balances: the one is asked alone, and is no more.
  const removing = { O: 'RemoveExpense', CASE: 'groceries' };
  assert.deepEqual(await run(['--fast'], removing), [['/api/me 200', '/api/expenses/1 200', '/api/balances 200'], ['/api/me 200', '/api/expenses/1 404', '/api/balances 200']]);
  // What is made is known by what the answer names: it is looked at once it is answered.
  const adding = { O: 'AddExpense', CASE: 'lunch' };
  assert.deepEqual(await run(['--fast'], adding), [['/api/me 200', '/api/balances 200'], ['/api/me 200', '/api/expenses/3 200', '/api/balances 200']]);
  // Signing in is seen in the session, which a visitor has none of, and in the balances a visitor is not told.
  const signingIn = { O: 'SignIn', CASE: 'Bob signs in' };
  assert.deepEqual(await run(['--fast'], signingIn), [['/api/me 401', '/api/balances 401'], ['/api/me 200', '/api/balances 200']]);
});
