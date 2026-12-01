// The explorer's document on a host that is not the explorer's server, and that answers 200 at
// `/api/health` as many hosts do: the page is not served, runs nothing, and sends that host
// nothing of its reader.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { Browser } from 'playwright-core';
import { launch, readerOf } from './browser.ts';
import type { Reader } from './browser.ts';
import { documentFile } from './suite.ts';

const built = documentFile();
/** What the host was asked under `/api/`, but for its health: what a page that took it for the explorer would ask. */
const asked: string[] = [];
let host: Server;
let browser: Browser;
let reader: Reader;

before(async () => {
  host = createServer((request, response) => {
    if (request.url === '/api/health') return response.writeHead(200, { 'content-type': 'application/json' }).end('{"status":"ok"}');
    if (request.url?.startsWith('/api/')) asked.push(`${request.method} ${request.url}`);
    response.writeHead(request.url === '/' ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }).end(request.url === '/' ? built.html : '');
  });
  await new Promise<void>((listening) => host.listen(0, '127.0.0.1', listening));
  browser = await launch();
  reader = await readerOf(browser, { file: '', url: `http://127.0.0.1:${(host.address() as AddressInfo).port}/`, html: '' });
});
after(async () => {
  await reader?.close();
  await browser?.close();
  host?.close();
});

test('a host that answers 200 at /api/health is not taken for the explorer: ▶ says the command to copy, and offers no run', async () => {
  await reader.open('op-CreateBoard');
  await reader.page.click('#case-CreateBoard-examples-1 .rb.run');
  const box = reader.page.locator('#case-CreateBoard-examples-1 ~ tr.run-row .runbox').first();
  await box.locator('pre.cmd').waitFor();
  assert.match(await box.innerText(), /^This page is not served by the explorer, so nothing can be run from it\. From a terminal:/);
  assert.match(await box.locator('pre.cmd').innerText(), /^O='CreateBoard' CASE='a member makes one' ROBUST=no /);
  assert.equal(await box.locator('[data-go]').count(), 0);
  assert.equal(await reader.page.innerText('#conf-state'), '');
});

test('the review of a reader is downloaded, and nothing of it is sent to the host', async () => {
  await reader.open('op-CreateBoard');
  await reader.page.click('#clause-CreateBoard-ReqPre-2 .rb.nt');
  await reader.page.keyboard.type('A note that is nobody else\'s.');
  await reader.go('review-comments');
  const download = reader.page.waitForEvent('download');
  await reader.page.click('#save-md');
  assert.equal((await download).suggestedFilename(), 'review.md');
  assert.deepEqual(asked, []);
});
