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
  assert.deepEqual([code, out.trim()], [0, '4 specifications read, 1 conditions, 4 predicates and functions']);
  assert.equal(running.seeded(), seeded);
});

test('a run finds the cent an uneven split loses, and only there: every clause is checked, and nothing is left unshown', async () => {
  const { code, out } = await opspicy([SUITE], env);
  assert.equal(code, 1, out);
  assert.deepEqual(out.match(/^ {2}✗ .*$/gm), ['  ✗ example: Ann pays a dinner for the three, which leaves a cent over']);
  assert.match(out, /✗ example: Ann pays a dinner .*\n +ReqPost "the balances still sum to zero" does not hold after the call\n/);
  assert.match(out, /✓ counterexample: the amount is nothing {2}— for its type, ExpenseGiven\n/);
  assert.match(out, /3 operations, 1 observations, 16 cases: 15 pass, 1 fail/);
  assert.match(out, /25 clauses: 24 checked, 1 told and not checked/);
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

/** A state variable, as a page names it and leads to it. */
const linked = (state: string, said: string): string => `<a class="mono" href="#state-${state}">${said.replace(/[()*.]/g, '\\$&')}</a>`;

test('its operations say what they control, as narrowly as they do: SettleUp moves two balances, and what each monitors is derived from its clauses', () => {
  const page = (id: string): string => readSuiteHtml().split(`<section class="page" id="${id}"`)[1]?.split('</section>')[0] ?? '';
  const derived = ' <span class="m s"[^>]*>· derived</span>';
  assert.match(page('op-SettleUp'), new RegExp(`<dt>Monitors</dt><dd>${linked('balances', 'balances')}, ${linked('balances', 'balances(*).balance')}${derived}</dd><dt>Controls</dt><dd>${linked('balances', 'balance(me).balance')}, ${linked('balances', 'balance(input.to).balance')}</dd>`));
  assert.match(page('op-RemoveExpense'), new RegExp(`<dt>Controls</dt><dd>${linked('expenses', 'expense(input.id)')}, ${linked('balances', 'balances(*).balance')}</dd>`));
  // An observation controls nothing, and says so derived.
  assert.match(page('op-ListBalances'), new RegExp(`<dt>Controls</dt><dd><span class="m">none</span>${derived}</dd>`));
});

test('the fast run observes, for each case, what it reads and what its operation controls, an item by the route that tells it alone; the complete run, every state', async () => {
  const observed = (out: string, when: string): string[] => [...new Set([...out.matchAll(new RegExp(` observes, ${when}: GET (\\S+) ← (\\d+)`, 'g'))].map((match) => `${match[1]} ${match[2]}`))];
  const run = async (flags: string[], narrowed: Record<string, string>) => {
    const { code, out } = await opspicy([SUITE, ...flags], { ...env, ...narrowed, LOG_LEVEL: 'TRACE' });
    assert.equal(code, 0, out);
    return [observed(out, 'before'), observed(out, 'after')];
  };
  const listing = { O: 'ListBalances', CASE: 'Cy reads' };
  assert.deepEqual([await run(['--fast'], listing), await run([], listing)], [[['/api/balances 200'], ['/api/balances 200']], [['/api/expenses 200', '/api/balances 200'], ['/api/expenses 200', '/api/balances 200']]]);
  // Taking an expense back reads that expense and the balances: the one is asked alone, and is no more.
  const removing = { O: 'RemoveExpense', CASE: 'groceries' };
  assert.deepEqual(await run(['--fast'], removing), [['/api/expenses/1 200', '/api/balances 200'], ['/api/expenses/1 404', '/api/balances 200']]);
  // What is made is known by what the answer names: it is looked at once it is answered.
  const adding = { O: 'AddExpense', CASE: 'lunch' };
  assert.deepEqual(await run(['--fast'], adding), [['/api/balances 200'], ['/api/expenses/3 200', '/api/balances 200']]);
});
