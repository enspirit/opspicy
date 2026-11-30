// The example at one address (example/training.ts), in a Chrome: from the page that explains to
// the app, from the app to its specification, where every case is run and told as it is, and back
// to the app, which lost nothing to the run.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { training } from '../../example/training.ts';
import { launch } from './browser.ts';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let running: Awaited<ReturnType<typeof training>>;
const errors: string[] = [];

before(async () => {
  [browser, running] = [await launch(), await training()];
  context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  // A call that is refused is no error of a page: the browser says it in the console, and it is left out.
  page.on('console', (message) => message.type() === 'error' && !message.text().startsWith('Failed to load resource') && errors.push(`console: ${message.text()}`));
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
});
after(async () => {
  await context?.close();
  await browser?.close();
  await running?.close();
});

const said = async (selector: string): Promise<string> => (await page.locator(selector).first().innerText()).replace(/\s+/g, ' ').trim();
const at = (): string => `${new URL(page.url()).pathname}${new URL(page.url()).hash}`;

test('the address of the example leads to the page that explains, which leads three ways: to the app as a user, as an analyst, and to the specification', async () => {
  await page.goto(running.origin);
  await page.waitForSelector('html.ready');
  assert.deepEqual([at(), await said('h1')], ['/app/about', 'A system, as a black box']);
  assert.deepEqual(await page.locator('.cta a').evaluateAll((all) => all.map((one) => `${one.getAttribute('href')} ${(one.firstChild?.textContent ?? '').trim()}`)), [
    './ Towards the app, as a user →',
    './#analyst Towards the app, as an analyst →',
    '../spec/ Towards the specification →',
  ]);
  assert.equal(await said('.to'), 'To the app: as a user · as an analyst · To the specification');
});

test('under /app/, the app is what it is alone: a member signs in and adds an expense, and each operation leads to its page of the specification', async () => {
  await page.click('.cta a[href="./#analyst"]');
  await page.waitForSelector('html.ready');
  assert.equal(at(), '/app/#analyst');
  await page.click('[data-fill="bob"]');
  await page.click('[data-do="SignIn"]');
  await page.waitForSelector('[data-form="AddExpense"]');
  await page.fill('[data-form="AddExpense"] [data-field="label"]', 'Tickets');
  await page.fill('[data-form="AddExpense"] [data-field="amount"]', '30');
  await page.click('[data-do="AddExpense"]');
  await page.waitForSelector('li[data-id="1"]');
  assert.deepEqual([await said('.balances'), await said('#at'), await page.locator('#log > li').count()], ['Ann owes 10.00 Bob is owed 20.00 Cy owes 10.00', 'S2', 2]);
  assert.deepEqual([await said('#spec'), await page.getAttribute('#spec', 'href')], ['The specification →', '../spec/']);
  assert.deepEqual(await page.locator('.operation .in-spec a').evaluateAll((all) => all.map((one) => one.getAttribute('href'))), ['SignIn', 'AddExpense', 'RemoveExpense', 'SettleUp', 'ListBalances', 'SignOut'].map((name) => `../spec/#op-${name}`));
  // A user is shown the app alone: the way to the specification is the analyst's.
  await page.click('[data-mode-is="user"]');
  assert.equal(await page.locator('#spec:visible').count(), 0);
  await page.click('[data-mode-is="analyst"]');
});

test('from an operation of the app, its page of the specification; from the Tests page there, every case is run, told on its row as it is, and the one fault of the splitter the cases are run against is found, with its log', async () => {
  await page.click('[data-open="AddExpense"]');
  await page.click('.operation.active .in-spec a');
  await page.waitForSelector('html.js');
  assert.deepEqual([at(), await page.title()], ['/spec/#op-AddExpense', 'AddExpense · opspicy explorer']);
  await page.evaluate(() => (location.hash = '#tests'));
  const table = page.locator('#tests .runner');
  await table.locator('[data-go]').waitFor();
  const [asked] = await Promise.all([page.waitForRequest((request) => request.method() === 'POST'), table.locator('[data-go]').click()]);
  assert.equal(new URL(asked.url()).pathname, '/spec/api/runs');
  await table.locator('.outcome .res').waitFor();
  assert.match(await table.locator('.outcome').innerText(), /^✗ 1 failed, 23 passed\s+\d+(\.\d+)? s · fast mode/);
  // The table says it on its rows: the operation of the fault is open on its failing case, which opens on its log.
  assert.deepEqual(await table.locator('tr.bad .rn-count').allTextContents(), ['1 failed · 18 / 18', '1 failed · 6 / 6']);
  const failing = table.locator('tr.rn-case:not([hidden])').filter({ hasText: '✗ failed' });
  assert.deepEqual(await failing.locator('.rn-what').allTextContents(), ['Ann pays a dinner for the three, which leaves a cent over']);
  await failing.locator('.rn-what').click();
  await table.locator('.rn-log').waitFor();
  assert.deepEqual([await table.locator('.rn-more .fail li').innerText(), await table.locator('.rn-more p.mono').allTextContents()], ['AddExpense · ReqPost 2: ReqPost "the balances still sum to zero" does not hold after the call', ['POST /api/expenses as ann', '201']]);
  // The run is in the report of the explorer: shown on every page, the Tests page tells it.
  await Promise.all([page.waitForEvent('load'), table.locator('[data-show]').click()]);
  await page.waitForSelector('#tests .runner.runs');
  assert.match(await page.locator('#tests .lead').innerText(), /^Run /);
  assert.deepEqual(await page.locator('#tests .tile').evaluateAll((all) => all.map((one) => one.textContent)), ['24cases run', '23passing', '1failing', '0not run']);
});

test('back in the app, nothing was lost to the run: who was signed in is, the expense is there, and so are the transitions', async () => {
  await page.goto(`${running.origin}/app/#analyst`);
  await page.waitForSelector('html.ready');
  assert.deepEqual([await said('.who-bar'), await said('.balances'), await said('#at'), await page.locator('#log > li').count()], ['Signed in as Bob SignOut Sign out', 'Ann owes 10.00 Bob is owed 20.00 Cy owes 10.00', 'S2', 2]);
  assert.deepEqual(errors, []);
});
