// What the page does while its server has not answered, when it never does, and when it says
// it runs no case: it says it is asking, stops waiting, lets go of what it held, and offers no
// run that would be refused. The host here is a stand-in that answers what the test tells it to,
// or nothing at all; the real server is in served.test.ts.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { Browser } from 'playwright-core';
import { launch, readerOf } from './browser.ts';
import type { Reader } from './browser.ts';
import { NAME, documentFile } from './suite.ts';

const built = documentFile();
const HEALTH = { name: NAME, target: 'http://127.0.0.1:4000', protected: false, modes: ['fast'], mode: 'fast' };
/** What the host answers, by its path: a record is sent as JSON, and a path that has none here is never answered. */
let answers: Record<string, object> = {};
const waiting: ServerResponse[] = [];
let host: Server;
let browser: Browser;
/** A reader who waits as long as the page does, and one for whom every wait of the page is a third of a second. */
let patient: Reader;
let reader: Reader;

before(async () => {
  host = createServer((request, response) => {
    if (request.url === '/') return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(built.html);
    const answer = answers[request.url ?? ''];
    if (answer) response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
    else waiting.push(response);
  });
  await new Promise<void>((listening) => host.listen(0, '127.0.0.1', listening));
  browser = await launch();
  const served = { file: '', url: `http://127.0.0.1:${(host.address() as AddressInfo).port}/`, html: '' };
  patient = await readerOf(browser, served);
  reader = await readerOf(browser, served);
  // The page gives a run ten minutes: for this reader every wait is a third of a second, so that what follows one is seen.
  await reader.context.addInitScript(() => {
    const within = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => within(Math.min(ms, 350));
  });
});
after(async () => {
  for (const response of waiting) response.destroy();
  await patient?.close();
  await reader?.close();
  await browser?.close();
  host?.closeAllConnections();
  host?.close();
});

const CASE = '#case-CreateBoard-examples-1';
const box = (of = reader) => of.page.locator(`${CASE} ~ tr.run-row .runbox`).first();

test('a run panel says it is asking for as long as the server has not said whether it runs cases', async () => {
  answers = {};
  await patient.open('op-CreateBoard');
  await patient.page.click(`${CASE} .rb.run`);
  assert.equal(await box(patient).innerText(), 'Asking whether this page is served by the explorer…');
  for (const response of waiting.splice(0)) response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(HEALTH));
  await box(patient).locator('[data-go]').waitFor();
  assert.match(await box(patient).innerText(), /^It starts from the Background test\/base/);
});

test('a server that never says whether it runs cases is not waited for: the panel gives the command', async () => {
  answers = {};
  await reader.open('op-CreateBoard');
  await reader.page.click(`${CASE} .rb.run`);
  await box().locator('pre.cmd').waitFor();
  assert.match(await box().innerText(), /^This page is not served by the explorer, so nothing can be run from it\. From a terminal:/);
});

test('a run the server never answers is told as one, and lets another run start', async () => {
  answers = { '/api/health': HEALTH };
  await reader.open('op-CreateBoard');
  await reader.page.click(`${CASE} .rb.run`);
  await box().locator('[data-go]').click();
  await box().locator('.outcome .err').waitFor();
  assert.equal(await box().locator('.outcome').innerText(), 'No answer from the server: it may have stopped.');
  assert.equal(await box().locator('[data-go]').isEnabled(), true);
  answers = { ...answers, '/api/run': { result: 'passed', mode: 'fast', seconds: 0.2, background: 'test/base', failed: [], log: ['done'] } };
  await box().locator('[data-go]').click();
  await box().locator('.outcome .res').waitFor();
  assert.match(await box().locator('.outcome').innerText(), /^✓ passed 0\.2 s · fast mode/);
  assert.equal(await box().locator('.line .err').innerText(), '');
});

test('an answer that is not the telling of a run is told as such, and lets another run start', async () => {
  answers = { '/api/health': HEALTH, '/api/run': { result: 'passed', failed: 'nothing', log: 'none' } };
  await reader.open('op-CreateBoard');
  await reader.page.click(`${CASE} .rb.run`);
  await box().locator('[data-go]').click();
  await box().locator('.outcome .err').waitFor();
  assert.equal(await box().locator('.outcome').innerText(), 'What the server answered is not the telling of a run.');
  assert.equal(await box().locator('[data-go]').isEnabled(), true);
});

test('a server whose database is not one that may be emptied runs no case: the panel says so, with the command, and no button that would be refused', async () => {
  answers = { '/api/health': { ...HEALTH, protected: true } };
  await reader.open('op-CreateBoard');
  await reader.page.click(`${CASE} .rb.run`);
  await box().locator('pre.cmd').waitFor();
  assert.match(await box().innerText(), /^This server runs no case: its configuration does not say that the database of 127\.0\.0\.1:4000 may be emptied, and a run begins by replacing what it holds\. From a terminal, where it may be:/);
  assert.match(await box().locator('pre.cmd').innerText(), /^O='CreateBoard' CASE='a member makes one' ROBUST=no /);
  assert.equal(await box().locator('[data-go]').count(), 0);
});
