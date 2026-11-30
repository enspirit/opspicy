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

test('every case of the suite is run from the Tests page, and told as it is run: how far the run is, then its result, and each case that failed with the clause that did not hold', async () => {
  await open('tests');
  const panel = reader.page.locator('#tests .runs');
  assert.match(await panel.innerText(), /^Every case of the suite is run, one after the other\. Each starts from its Background, whose seed replaces what the database of 127\.0\.0\.1:\d+ holds\./);
  // What the panel said while the cases were run is written down, each time it said something else.
  await reader.page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    new MutationObserver(() => {
      const progress = document.querySelector('#tests .runs .prog')?.textContent;
      if (progress && said.at(-1) !== progress) said.push(progress);
    }).observe(document.querySelector('#tests .runs .outcome')!, { childList: true, subtree: true });
  });
  const [asked] = await Promise.all([reader.page.waitForRequest((request) => request.url().endsWith('/api/runs')), panel.locator('[data-go]').click()]);
  await panel.locator('.outcome .res').waitFor();
  assert.deepEqual([asked.method(), asked.postDataJSON()], ['POST', { mode: 'fast' }]);
  const said = await reader.page.evaluate(() => (window as unknown as { said: string[] }).said);
  // The page says each state it is given time to show: they only go forward, to the last case.
  assert.ok(said.length >= 2 && said.every((line) => /^\d+ of 10 run · \d+ passed · \d+ failed$/.test(line)), JSON.stringify(said));
  assert.deepEqual(said.map((line) => Number(line.split(' ')[0])), [...said.map((line) => Number(line.split(' ')[0]))].sort((a, b) => a - b));
  assert.match(await panel.locator('.outcome').innerText(), /^✗ 1 failed, 9 passed [\d.]+ s · fast mode\n/);
  assert.deepEqual(await panel.locator('.failing > li > a').evaluateAll((all) => all.map((one) => [one.getAttribute('href'), one.textContent])), [['#case-RenameBoard-examples-1', 'RenameBoard · a member renames a board']]);
  assert.deepEqual(await panel.locator('.failing ul a').evaluateAll((all) => all.map((one) => one.getAttribute('href'))), ['#clause-RenameBoard-DomPost-1']);
  // No report was given to this server: the run is told, and nothing keeps it.
  assert.match(await panel.locator('.outcome').innerText(), /Nothing keeps this run: serve the explorer with --report=/);
  assert.equal(await panel.locator('[data-go]').isEnabled(), true);
});

test('the cases of one area are run from its page of tests; a run can be stopped, and says how far it went', async () => {
  await open('test-area-boards');
  const panel = reader.page.locator('#test-area-boards .runs');
  assert.match(await panel.innerText(), /^Every case of this area is run, one after the other\./);
  const [asked] = await Promise.all([reader.page.waitForRequest((request) => request.url().endsWith('/api/runs')), panel.locator('[data-go]').click()]);
  await panel.locator('.outcome .res').waitFor();
  assert.deepEqual([asked.postDataJSON(), /^✗ 1 failed, 9 passed/.test(await panel.locator('.outcome').innerText())], [{ area: 'area-boards', mode: 'fast' }, true]);
  // Stopped as soon as it can be: the page says so, with how many were run, and another run may start.
  await reader.page.evaluate(() => {
    const outcome = document.querySelector('#test-area-boards .runs .outcome')!;
    const stopping = new MutationObserver(() => outcome.querySelector<HTMLButtonElement>('[data-stop]')?.click());
    stopping.observe(outcome, { childList: true, subtree: true });
    Object.assign(window, { stopping });
  });
  await panel.locator('[data-go]').click();
  await reader.page.waitForFunction(() => /^Stopped\. \d+ of 10 were run\./.test((document.querySelector('#test-area-boards .runs .outcome') as HTMLElement).innerText));
  await reader.page.evaluate(() => (window as unknown as { stopping: MutationObserver }).stopping.disconnect());
  // The server ends the case it had begun, and is then free: asked again until it is, the area is run to its end.
  for (let tries = 0, done = false; !done; tries++) {
    assert.ok(tries < 100, 'the server never took another run');
    await panel.locator('[data-go]').click();
    await panel.locator('.outcome :is(.res, .err)').first().waitFor();
    done = (await panel.locator('.outcome .res').count()) > 0;
    if (!done) await reader.page.waitForTimeout(50);
  }
  assert.match(await panel.locator('.outcome').innerText(), /^✗ 1 failed, 9 passed/);
});

test('a server that was given a report writes a run of every case there: the page offers to show it, and its pages then tell that run', async () => {
  const report = join(root, 'last.json');
  const options = optionsOf([root, '--name=boards', '--api', `--report=${report}`]);
  const reporting = serverOf(options, { root, config: await configurationOf(root), name: 'boards', lastMode: () => null, report });
  await new Promise<void>((listening) => reporting.listen(0, '127.0.0.1', listening));
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${(reporting.address() as AddressInfo).port}/#tests`);
    assert.match(await page.locator('#tests .lead').innerText(), /^No run of this specification is known\./);
    await page.locator('#tests .runs [data-go]').click();
    await page.locator('#tests .runs [data-show]').click();
    await page.waitForFunction(() => /^Run /.test(document.querySelector('#tests .lead')?.textContent ?? ''));
    assert.deepEqual(await page.locator('#tests .tile').evaluateAll((all) => all.map((one) => one.textContent)), ['10cases run', '9passing', '1failing', '0not run']);
    assert.equal(existsSync(report), true);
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
