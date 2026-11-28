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
import { opspicy } from './command.ts';

const SUITE = fileURLToPath(new URL('../example/suite', import.meta.url));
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
