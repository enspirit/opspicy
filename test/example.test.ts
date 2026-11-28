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

before(async () => {
  running = await splitter();
  env = { SPLITTER_API: running.origin, SPLITTER_MAY_BE_EMPTIED: 'yes' };
});
after(() => running.close());

test('the suite of the example reads, and nothing is called', async () => {
  const seeded = running.seeded();
  const { code, out } = await opspicy([SUITE, '--check']);
  assert.deepEqual([code, out.trim()], [0, '4 specifications read, 1 conditions, 5 predicates and functions']);
  assert.equal(running.seeded(), seeded);
});

test('a run finds the cent an uneven split loses, and only there: every clause is checked, and nothing is left unshown', async () => {
  const { code, out } = await opspicy([SUITE], env);
  assert.equal(code, 1, out);
  assert.deepEqual(out.match(/^ {2}✗ .*$/gm), ['  ✗ example: Ann pays a dinner for the three, which leaves a cent over']);
  assert.match(out, /✗ example: Ann pays a dinner .*\n +ReqPost "the balances still sum to zero" does not hold after the call\n/);
  assert.match(out, /✓ counterexample: the amount is nothing {2}— for its type, ExpenseGiven\n/);
  assert.match(out, /3 operations, 1 observations, 16 cases: 15 pass, 1 fail/);
  assert.match(out, /27 clauses: 26 checked, 1 told and not checked/);
  assert.match(out, /\n0 gaps: /);
});

test('the fast run finds it too: the fault is seen through the front door', async () => {
  const { code, out } = await opspicy([SUITE, '--fast'], env);
  assert.equal(code, 1, out);
  assert.match(out, /16 cases: 15 pass, 1 fail/);
});

test('its explorer is named after the system, says what it is first, and every link of what it says leads to a page', async () => {
  const out = join(mkdtempSync(join(tmpdir(), 'opspicy-')), 'explorer.html');
  const { code } = await opspicy(['explorer', SUITE, `--out=${out}`]);
  const html = readFileSync(out, 'utf8');
  assert.equal(code, 0);
  assert.match(html, /<title>Splitter · specification<\/title>/);
  assert.match(html, /<h1>Splitter<\/h1>\s*<p class="lead">A group&#39;s shared expenses, and who owes whom\.<\/p>/);
  const linked = [...html.matchAll(/<div class="prose[^"]*">[\s\S]*?<\/div>/g)].flatMap((block) => [...block[0].matchAll(/href="#([^"]+)"/g)].map((link) => link[1]));
  assert.deepEqual(linked, ['op-AddExpense', 'op-SettleUp', 'op-RemoveExpense', 'op-ListBalances']);
  for (const id of linked) assert.match(html, new RegExp(`<section class="page" id="${id}"`), id);
});

test('its operations say what they monitor and control, or it is derived: SettleUp changes the balances alone', () => {
  const page = (id: string): string => readSuiteHtml().split(`<section class="page" id="${id}"`)[1]?.split('</section>')[0] ?? '';
  assert.match(page('op-SettleUp'), /<dt>Monitors<\/dt><dd><a href="#state-balances">balances<\/a>, <a href="#state-expenses">expenses<\/a><\/dd><dt>Controls<\/dt><dd><a href="#state-balances">balances<\/a><\/dd>/);
  assert.match(page('op-AddExpense'), /<dt>Controls<\/dt><dd><a href="#state-expenses">expenses<\/a>, <a href="#state-balances">balances<\/a> <span class="m s"[^>]*>· derived<\/span><\/dd>/);
});

test('the fast run observes, for each case, the states its operation monitors and controls; the complete run, every state', async () => {
  const asked = { ...env, O: 'ListBalances', CASE: 'Cy reads', LOG_LEVEL: 'TRACE' };
  const observed = (out: string): string[] => [...new Set([...out.matchAll(/ observes, (?:before|after): GET (\S+)/g)].map((match) => match[1] ?? ''))];
  const fast = await opspicy([SUITE, '--fast'], asked);
  const complete = await opspicy([SUITE], asked);
  assert.deepEqual([fast.code, complete.code], [0, 0], fast.out + complete.out);
  assert.deepEqual([observed(fast.out), observed(complete.out)], [['/api/balances'], ['/api/expenses', '/api/balances']]);
});
