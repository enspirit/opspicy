// The explorer served with its API, in a real browser, against a system that really answers: the
// keeper of boards of ../system.ts, in this process, and the suite that specifies it. Nothing is
// stubbed: the page asks the server, the server runs the case over the wire, the page tells it.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Browser } from 'playwright-core';
import { configurationOf } from '../../src/configuration.ts';
import { serverOf } from '../../src/explorer/server.ts';
import { optionsOf } from '../../src/explorer/site.ts';
import { boardKeeper, boardsSuite } from '../system.ts';
import { launch, readerOf } from './browser.ts';
import type { Reader } from './browser.ts';

const root = boardsSuite();
let keeper: Awaited<ReturnType<typeof boardKeeper>>;
let server: Server;
let browser: Browser;
let reader: Reader;

before(async () => {
  keeper = await boardKeeper();
  process.env.BOARDS_API = keeper.origin;
  process.env.BOARDS_MAY_BE_EMPTIED = 'yes';
  const options = optionsOf([root, '--name=boards', '--api']);
  server = serverOf(options, { root, config: await configurationOf(root), name: 'boards', lastMode: () => null });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  browser = await launch();
  reader = await readerOf(browser, { file: '', url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, html: '' });
});
after(async () => {
  await reader?.close();
  await browser?.close();
  server?.close();
  await keeper?.close();
});

/** Opens the page at an address, and returns once it knows it is served: what it says of a run or of a call waits for that. */
async function open(hash: string): Promise<void> {
  await reader.open(hash);
  await reader.page.waitForFunction((host) => document.querySelector('#conf-state')?.textContent === host, new URL(keeper.origin).host);
}

/** Opens the run panel of a row, runs the case, and gives the panel once the server has answered. */
async function ran(row: string) {
  await reader.page.click(`${row} .rb.run`);
  const box = reader.page.locator(`${row} ~ tr.run-row .runbox`).first();
  await box.locator('[data-go]').click();
  await box.locator('.outcome .res').waitFor();
  return box;
}

test('a page that is served knows it, and says the system its calls and its runs go to', async () => {
  await open('op-CreateBoard');
  assert.equal(await reader.page.innerText('#conf-state'), new URL(keeper.origin).host);
});

test('▶ on a counterexample runs it from its Background, and tells that it passed, what was answered, and the whole log', async () => {
  await open('op-CreateBoard');
  const seeded = keeper.seeded();
  await reader.page.click('#case-CreateBoard-counterexamples-1 .rb.run');
  const box = reader.page.locator('#case-CreateBoard-counterexamples-1 ~ tr.run-row .runbox').first();
  assert.match(await box.innerText(), /It starts from the Background test\/base: its seed replaces what the database of 127\.0\.0\.1:\d+ holds\./);
  await box.locator('[data-go]').click();
  await box.locator('.outcome .res').waitFor();
  assert.match(await box.locator('.outcome').innerText(), /^✓ passed \d+(\.\d+)? s · fast mode\s+400\s+\{\s+"code": "boards\.nameRequired"\s+\}/);
  assert.equal(keeper.seeded(), seeded + 1);
  await box.locator('details summary').click();
  const log = await box.locator('details pre').innerText();
  assert.match(log, /^CreateBoard — Member · POST \/api\/boards/);
  assert.match(log, /✓ counterexample: the name is blank/);
  assert.match(log, /member signs in: POST \/login ← 200\n/);
});

test('a case that fails says so in a word, and leads to the clause that did not hold', async () => {
  await open('op-RenameBoard');
  const box = await ran('#case-RenameBoard-examples-1');
  assert.match(await box.locator('.outcome .res').innerText(), /^✗ failed$/);
  const link = box.locator('.outcome a[href="#clause-RenameBoard-DomPost-1"]');
  assert.equal(await link.innerText(), 'RenameBoard · DomPost 1');
  assert.match(await box.locator('.outcome li').innerText(), /DomPost "the board has the name given" does not hold after the call/);
  await link.click();
  assert.equal(await reader.page.evaluate(() => document.querySelector('tr:target')?.id), 'clause-RenameBoard-DomPost-1');
});

test('a case is run from its row of the tests too, in the mode chosen', async () => {
  await open('test-CreateBoard');
  const row = '#test-CreateBoard tr[data-case="case-CreateBoard-examples-1"]';
  await reader.page.click(`${row} .rb.run`);
  const box = reader.page.locator(`${row} ~ tr.run-row .runbox`).first();
  await box.locator('[data-mode]').selectOption('complete');
  await box.locator('[data-go]').click();
  await box.locator('.outcome .res').waitFor();
  assert.match(await box.locator('.outcome').innerText(), /^✓ passed \d+(\.\d+)? s · complete mode\s+201\s+\{\s+"id": 2,\s+"name": "Suppliers"\s+\}/);
});

/** The rows a runner shows, each as what it is, what it names and how it stands: `rn-op RenameBoard | 1 failed · 3 / 3`. What a case told is a row too, said as `rn-more`. */
const shown = (box: string): Promise<string[]> =>
  reader.page.locator(`${box} tbody tr:not([hidden])`).evaluateAll((rows) =>
    rows.map((row) => {
      const kind = row.className.split(' ')[0];
      return kind === 'rn-more' || kind === 'rn-none' ? kind! : `${kind} ${row.querySelector('.rn-what')!.textContent!.trim()} | ${row.querySelector('.rn-res')!.textContent!.trim()}`;
    }),
  );

/** A runner of the page, once it knows that the page is served and may run. */
async function runnerAt(hash: string): Promise<string> {
  await open(hash);
  const box = `#${hash} .runner`;
  await reader.page.locator(`${box}.runs`).waitFor();
  return box;
}

const FOLDED = ['rn-op CreateBoard | 0 / 3', 'rn-op Enter | 0 / 2', 'rn-op ListBoards | 0 / 2', 'rn-op RenameBoard | 0 / 3'];

test('the Tests page is one table of every case under its operation and its module, each operation folded; a case opens on what the server keeps of its run, says so when it keeps nothing, and is run alone from its row', async () => {
  const box = await runnerAt('tests');
  assert.match(await reader.page.locator(`${box} .rn-bar`).innerText(), /Each case starts from its Background, whose seed replaces what the database of 127\.0\.0\.1:\d+ holds\./);
  assert.deepEqual(await shown(box), ['rn-module Boards | 0 / 10', ...FOLDED]);
  // An operation opens at a click on its row: its cases are under it, as the last run left them.
  await reader.page.click(`${box} tr[data-ref="op-ListBoards"] .rn-tw`);
  assert.deepEqual((await shown(box)).slice(4, 6), ['rn-case a member reads the boards of the seed | ○ not run', 'rn-case called as visitor | ○ not run']);
  assert.equal(await reader.page.getAttribute(`${box} tr[data-ref="op-ListBoards"] .rn-tw`, 'aria-expanded'), 'true');
  // No case of that operation was run by this server: one of them opens on that, and on the way to the case itself.
  const kase = `${box} tr[data-ref="case-ListBoards-examples-1"]`;
  const more = reader.page.locator(`${kase} + tr.rn-more`);
  await reader.page.click(`${kase} .rn-what`);
  await more.getByText('The server keeps no log of this case: it did not run it since it started.').waitFor();
  assert.deepEqual(await more.locator('a').evaluateAll((all) => all.map((one) => one.getAttribute('href'))), ['#case-ListBoards-examples-1']);
  // Its ▶ runs it, and it alone: its row says so, the rows above it count it, and what is open tells its run.
  const [asked] = await Promise.all([reader.page.waitForRequest((request) => request.url().endsWith('/api/runs')), reader.page.click(`${kase} .rn-go`)]);
  assert.deepEqual([asked.method(), asked.postDataJSON()], ['POST', { case: 'case-ListBoards-examples-1', mode: 'fast' }]);
  await more.locator('.rn-log').waitFor();
  assert.match(await reader.page.locator(`${box} .outcome`).innerText(), /^✓ 1 passed\s+\d+(\.\d+)? s · fast mode/);
  assert.deepEqual(await shown(box), ['rn-module Boards | 1 / 10', ...FOLDED.slice(0, 2), 'rn-op ListBoards | 1 / 2', 'rn-case a member reads the boards of the seed | ✓ passed', 'rn-more', 'rn-case called as visitor | ○ not run', FOLDED[3]]);
  assert.match(await reader.page.locator(`${kase} .rn-time`).innerText(), /^\d+ ms$/);
  assert.deepEqual(await reader.page.locator('#tests .tile').evaluateAll((all) => all.map((one) => one.textContent)), ['1cases run', '1passing', '0failing', '9not run']);
  assert.deepEqual(await more.locator('p.mono').allTextContents(), ['GET /api/boards as member', '200']);
  assert.match(await more.locator('.rn-log').innerText(), /^ListBoards — Member · GET \/api\/boards[\s\S]*✓ example: a member reads the boards of the seed[\s\S]*→ GET \/api\/boards {2}as member/);
  assert.match(await more.innerText(), /Run in the fast mode, from the Background test\/base, in /);
  // The row closes as it opened.
  await reader.page.click(`${kase} .rn-what`);
  assert.deepEqual([await more.count(), await reader.page.getAttribute(`${kase} .rn-tw`, 'aria-expanded')], [0, 'false']);
});

test('an operation is run from its row, and opens as soon as a case of it fails; the failures alone can be shown, and the failing case opens on the clause that did not hold', async () => {
  const box = await runnerAt('tests');
  const [asked] = await Promise.all([reader.page.waitForRequest((request) => request.url().endsWith('/api/runs')), reader.page.click(`${box} tr[data-ref="op-RenameBoard"] .rn-go`)]);
  await reader.page.locator(`${box} .outcome .res`).waitFor();
  assert.deepEqual([asked.postDataJSON(), /^✗ 1 failed, 2 passed/.test(await reader.page.locator(`${box} .outcome`).innerText())], [{ operation: 'op-RenameBoard', mode: 'fast' }, true]);
  const failing = ['rn-module Boards | 1 failed · 3 / 10', 'rn-op RenameBoard | 1 failed · 3 / 3', 'rn-case a member renames a board | ✗ failed'];
  assert.deepEqual(await shown(box), [failing[0], ...FOLDED.slice(0, 3), failing[1], failing[2], 'rn-case the board is unknown | ✓ passed', 'rn-case called as visitor | ✓ passed']);
  await reader.page.check(`${box} [data-bad]`);
  assert.deepEqual(await shown(box), failing);
  // What did not hold leads to its clause, beside the call and what the system answered.
  const kase = `${box} tr[data-ref="case-RenameBoard-examples-1"]`;
  await reader.page.click(`${kase} .rn-what`);
  const more = reader.page.locator(`${kase} + tr.rn-more`);
  await more.locator('.rn-log').waitFor();
  assert.deepEqual(await more.locator('.fail a').evaluateAll((all) => all.map((one) => one.getAttribute('href'))), ['#clause-RenameBoard-DomPost-1']);
  assert.deepEqual(await more.locator('p.mono').allTextContents(), ['PUT /api/boards/1 as member', '200']);
  // Folded, the table is its modules; unfolded, every case of it.
  await reader.page.uncheck(`${box} [data-bad]`);
  await reader.page.click(`${box} [data-fold]`);
  assert.deepEqual(await shown(box), [failing[0]]);
  await reader.page.click(`${box} [data-unfold]`);
  assert.deepEqual((await shown(box)).map((row) => row.split(' ')[0]).join(' '), 'rn-module rn-op rn-case rn-case rn-case rn-op rn-case rn-case rn-op rn-case rn-case rn-op rn-case rn-more rn-case rn-case');
});

test('every case of the suite is run from the bar of the Tests page, and its rows say the run as it goes: each case waits, is run, then says its result, and the rows above count them', async () => {
  const box = await runnerAt('tests');
  // What the bar and the row of the last case said while the cases were run is written down, each time it was something else.
  await reader.page.evaluate(() => {
    const said: { bar: string[]; last: string[] } = { bar: [], last: [] };
    Object.assign(window, { said });
    const note = (all: string[], text: string | null | undefined): void => {
      if (text && all.at(-1) !== text) all.push(text);
    };
    new MutationObserver(() => {
      note(said.bar, document.querySelector('#tests .runner .prog')?.textContent);
      note(said.last, document.querySelector('#tests tr[data-ref="case-ListBoards-ReqPre-1-violated"] .rn-res')?.textContent);
    }).observe(document.querySelector('#tests .runner')!, { childList: true, subtree: true, characterData: true });
  });
  const [asked] = await Promise.all([reader.page.waitForRequest((request) => request.url().endsWith('/api/runs')), reader.page.click(`${box} [data-go]`)]);
  await reader.page.locator(`${box} .outcome .res`).waitFor();
  assert.deepEqual([asked.method(), asked.postDataJSON()], ['POST', { mode: 'fast' }]);
  const said = await reader.page.evaluate(() => (window as unknown as { said: { bar: string[]; last: string[] } }).said);
  // The page says each state it is given time to show: they only go forward, to the last case.
  const progress = said.bar.filter((line) => line !== 'Starting…');
  assert.ok(progress.length >= 2 && progress.every((line) => /^\d+ of 10 run · \d+ passed · \d+ failed$/.test(line)), JSON.stringify(said.bar));
  assert.deepEqual(progress.map((line) => Number(line.split(' ')[0])), [...progress.map((line) => Number(line.split(' ')[0]))].sort((one, other) => one - other));
  const order = ['○ not run', '· queued', '◌ running…', '✓ passed'];
  assert.deepEqual([said.last.includes('· queued'), said.last.at(-1), said.last.map((state) => order.indexOf(state)).every((at, index, all) => at >= 0 && (index === 0 || at > all[index - 1]!))], [true, '✓ passed', true], JSON.stringify(said.last));
  assert.match(await reader.page.locator(`${box} .outcome`).innerText(), /^✗ 1 failed, 9 passed\s+\d+(\.\d+)? s · fast mode/);
  // The operation whose case failed is open, and the others are as they were: folded.
  assert.deepEqual(await shown(box), ['rn-module Boards | 1 failed · 10 / 10', 'rn-op CreateBoard | 3 / 3', 'rn-op Enter | 2 / 2', 'rn-op ListBoards | 2 / 2', 'rn-op RenameBoard | 1 failed · 3 / 3', 'rn-case a member renames a board | ✗ failed', 'rn-case the board is unknown | ✓ passed', 'rn-case called as visitor | ✓ passed']);
  assert.deepEqual(await reader.page.locator('#tests .tile').evaluateAll((all) => all.map((one) => one.textContent)), ['10cases run', '9passing', '1failing', '0not run']);
  assert.match(await reader.page.locator('#tests > .lead').innerText(), /^Run .*, the fast run\.$/);
  // No report was given to this server: the run is told, and nothing keeps it.
  assert.match(await reader.page.locator(`${box} .outcome`).innerText(), /Nothing keeps this run: serve the explorer with --report=/);
  assert.deepEqual([await reader.page.locator(`${box} [data-go]`).isEnabled(), await reader.page.locator(`${box} [data-stop]`).isHidden(), await reader.page.locator(`${box} .rn-go[disabled]`).count()], [true, true, 0]);
  // The table of the module, on its own page, was told the same run.
  await reader.go('test-module-boards');
  assert.deepEqual((await shown('#test-module-boards .runner')).slice(2, 5), ['rn-op ListBoards | 2 / 2', 'rn-op RenameBoard | 1 failed · 3 / 3', 'rn-case a member renames a board | ✗ failed']);
});

test('the cases of one module are run from its page of tests; a run can be stopped, says how far it went, and leaves the cases it did not get to as they were', async () => {
  const box = await runnerAt('test-module-boards');
  assert.deepEqual(await shown(box), FOLDED);
  const [asked] = await Promise.all([reader.page.waitForRequest((request) => request.url().endsWith('/api/runs')), reader.page.click(`${box} [data-go]`)]);
  await reader.page.locator(`${box} .outcome .res`).waitFor();
  assert.deepEqual([asked.postDataJSON(), /^✗ 1 failed, 9 passed/.test(await reader.page.locator(`${box} .outcome`).innerText())], [{ module: 'module-boards', mode: 'fast' }, true]);
  // Stopped as soon as a case is being run: the page says so, with how many were run, and another run may start.
  await reader.page.evaluate(() => {
    const table = document.querySelector('#test-module-boards .runner')!;
    const stopping = new MutationObserver(() => table.querySelector('tr[data-state="running"]') && table.querySelector<HTMLButtonElement>('[data-stop]')!.click());
    stopping.observe(table, { attributes: true, subtree: true, attributeFilter: ['data-state'] });
    Object.assign(window, { stopping });
  });
  await reader.page.click(`${box} [data-go]`);
  await reader.page.waitForFunction(() => /^Stopped\. \d+ of 10 were run\./.test((document.querySelector('#test-module-boards .runner .outcome') as HTMLElement).innerText));
  await reader.page.evaluate(() => (window as unknown as { stopping: MutationObserver }).stopping.disconnect());
  // No case waits any more: each says what the last run that got to it decided.
  assert.deepEqual([await reader.page.locator(`${box} tr[data-state]`).count(), (await reader.page.locator(`${box} tr.rn-case .rn-res`).allTextContents()).filter((text) => !/^(✓ passed|✗ failed)$/.test(text))], [0, []]);
  // The server ends the case it had begun, and is then free: asked again until it is, the module is run to its end.
  for (let tries = 0, done = false; !done; tries++) {
    assert.ok(tries < 100, 'the server never took another run');
    await reader.page.click(`${box} [data-go]`);
    await reader.page.locator(`${box} .outcome :is(.res, .err)`).first().waitFor();
    done = (await reader.page.locator(`${box} .outcome .res`).count()) > 0;
    if (!done) await reader.page.waitForTimeout(50);
  }
  assert.match(await reader.page.locator(`${box} .outcome`).innerText(), /^✗ 1 failed, 9 passed/);
});

test('a server that was given a report writes a run of every case there: the page offers to show it, and its pages then tell that run; an operation run again takes its place in that report', async () => {
  const report = join(root, 'last.json');
  const options = optionsOf([root, '--name=boards', '--api', `--report=${report}`]);
  const reporting = serverOf(options, { root, config: await configurationOf(root), name: 'boards', lastMode: () => null, report });
  await new Promise<void>((listening) => reporting.listen(0, '127.0.0.1', listening));
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const written = (): { narrowed: string[]; operations: { name: string; cases: unknown[] }[] } => JSON.parse(readFileSync(report, 'utf8'));
  try {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${(reporting.address() as AddressInfo).port}/#tests`);
    assert.match(await page.locator('#tests .lead').innerText(), /^No run of this specification is known\./);
    await page.locator('#tests .runner.runs [data-go]').click();
    await page.getByText('It is in the report of the explorer now.').waitFor();
    await Promise.all([page.waitForEvent('load'), page.locator('#tests .runner [data-show]').click()]);
    await page.locator('#tests .runner.runs').waitFor();
    // The document was written again from the report: it tells the run with no script to say it, the failing operation open.
    assert.match(await page.locator('#tests .lead').innerText(), /^Run .*, the fast run\.$/);
    assert.deepEqual(await page.locator('#tests .tile').evaluateAll((all) => all.map((one) => one.textContent)), ['10cases run', '9passing', '1failing', '0not run']);
    assert.deepEqual(await page.locator('#tests tr.rn-case:not([hidden]) .rn-res').allTextContents(), ['✗ failed', '✓ passed', '✓ passed']);
    assert.deepEqual([written().narrowed, written().operations.map((one) => `${one.name}: ${one.cases.length}`)], [[], ['CreateBoard: 3', 'Enter: 2', 'RenameBoard: 3', 'ListBoards: 2']]);
    // One operation, run again from its row, is put in that report: the rest of it stands.
    await page.locator('#tests tr[data-ref="op-Enter"] .rn-go').click();
    await page.getByText('It is in the report of the explorer now.').waitFor();
    assert.match(await page.locator('#tests .runner .outcome').innerText(), /^✓ 2 passed/);
    assert.deepEqual([written().narrowed, written().operations.map((one) => `${one.name}: ${one.cases.length}`)], [[], ['CreateBoard: 3', 'Enter: 2', 'RenameBoard: 3', 'ListBoards: 2']]);
  } finally {
    await context.close();
    reporting.close();
    rmSync(report, { force: true });
  }
});

test('a call goes through the server, as the actor chosen, whom the server signs in', async () => {
  await open('op-CreateBoard');
  await reader.page.locator('#op-CreateBoard details.try > summary').click();
  const panel = reader.page.locator('#op-CreateBoard details.try');
  await panel.locator('.elo-form').waitFor();
  assert.match(await panel.locator('.conf').innerText(), new RegExp(`^Calls go through this server to ${keeper.origin.replace(/\./g, '\\.')}, signed in as the actor chosen\\.`));
  assert.deepEqual(await panel.locator('[data-actor] option').allInnerTexts(), ['as member']);
  await panel.locator('.json textarea').fill('{ "name": "Typed" }');
  await panel.locator('[data-send]').click();
  await panel.locator('.result .status').waitFor();
  assert.match(await panel.locator('.result').innerText(), /^201\s+\d+(\.\d+)? s · as member\s+\{\s+"id": \d+,\s+"name": "Typed"\s+\}/);
});

test('the review is written beside the specification, and the page says where', async () => {
  rmSync(join(root, 'review.md'), { force: true });
  await open('op-CreateBoard');
  await reader.page.click('#clause-CreateBoard-ReqPre-2 .rb.nt');
  await reader.page.keyboard.type('What of a name of 300 characters?');
  await reader.go('review');
  await reader.page.click('#save-md');
  await reader.page.waitForFunction(() => /Review written to .*review\.md/.test(document.querySelector('#toast')?.textContent ?? ''));
  assert.equal(existsSync(join(root, 'specification', 'review.md')), false);
  assert.match(readFileSync(join(root, 'review.md'), 'utf8'), /^# Specification review\n\n- specification: boards\n[\s\S]*## 1\. comment · CreateBoard · ReqPre 2\n\n- ref: `clause-CreateBoard-ReqPre-2`\n[\s\S]*- source: `boards\/operations\/CreateBoard\.yml:13`\n[\s\S]*What of a name of 300 characters\?\n$/);
});

test('nothing went wrong in the page, and it never held what an actor signs in with', async () => {
  assert.deepEqual(reader.errors, []);
  assert.equal(await reader.page.evaluate(() => document.documentElement.innerHTML.includes('s3cret-of-member')), false);
});
