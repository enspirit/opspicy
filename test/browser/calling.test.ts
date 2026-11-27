// "Call it yourself", in a real browser, on the explorer opened as a file: the form elo-form makes
// of the type of an input, the JSON beside it, the connection, a call sent straight to a system
// that really answers (the keeper of boards of ../system.ts), and the command that says the same.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import type { Browser, Locator } from 'playwright-core';
import { documentAt, optionsOf } from '../../src/explorer/site.ts';
import { boardKeeper, boardsSuite } from '../system.ts';
import { launch, readerOf } from './browser.ts';
import type { Reader } from './browser.ts';

const file = join(mkdtempSync(join(tmpdir(), 'opspicy-call-')), 'explorer.html');
writeFileSync(file, documentAt(optionsOf([boardsSuite(), '--name=boards'])));

let keeper: Awaited<ReturnType<typeof boardKeeper>>;
let browser: Browser;
let reader: Reader;
before(async () => {
  keeper = await boardKeeper();
  browser = await launch();
  reader = await readerOf(browser, { file, url: pathToFileURL(file).href, html: '' });
});
after(async () => {
  await reader?.close();
  await browser?.close();
  await keeper?.close();
});

/** The page of an operation, with its fold open and its form built; what is copied is kept where the test reads it. */
async function calling(operation: string): Promise<Locator> {
  await reader.open(`op-${operation}`);
  await reader.page.evaluate(() => {
    (window as unknown as { copied: string[] }).copied = [];
    navigator.clipboard.writeText = async (text) => void (window as unknown as { copied: string[] }).copied.push(text);
  });
  await reader.page.locator(`#op-${operation} details.try > summary`).click();
  await reader.page.locator(`#op-${operation} details.try [data-send]`).waitFor();
  return reader.page.locator(`#op-${operation} details.try`);
}
const copied = (): Promise<string | undefined> => reader.page.evaluate(() => (window as unknown as { copied: string[] }).copied.at(-1));

/** Says where calls go, through the dialog of the sidebar. */
async function connect(target: string, token = '', headers = ''): Promise<void> {
  await reader.page.click('.side button[data-conf]');
  await reader.page.fill('#c-target', target);
  await reader.page.fill('#c-token', token);
  await reader.page.fill('#c-headers', headers);
  await reader.page.click('#conf button[value=save]');
}

test('the fold of an operation is closed and holds nothing until it is opened: the form is then built from the type of the input', async () => {
  await reader.open('op-CreateBoard');
  assert.deepEqual(await reader.page.evaluate(() => [document.querySelector<HTMLDetailsElement>('#op-CreateBoard details.try')!.open, document.querySelector('#op-CreateBoard details.try .body')!.childElementCount]), [false, 0]);
  const panel = await calling('CreateBoard');
  await panel.locator('.elo-form').waitFor();
  assert.deepEqual(await panel.locator('.elo-form [data-elo-path]').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.eloPath)), ['.', '.name']);
  assert.equal(await reader.page.evaluate(() => 'EloForm' in window), false);
  assert.match(await panel.locator('.conf').innerText(), /^No target yet: say where calls go\./);
});

test('the form and the JSON follow each other; JSON that does not parse says so, and nothing is sent', async () => {
  const panel = await calling('CreateBoard');
  await panel.locator('.elo-form input').first().fill('Invoices');
  await reader.page.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('#op-CreateBoard .json textarea')!.value.includes('Invoices'));
  assert.deepEqual(JSON.parse(await panel.locator('.json textarea').inputValue()), { name: 'Invoices' });
  await panel.locator('.json textarea').fill('{ "name": "Suppliers" }');
  assert.equal(await panel.locator('.elo-form input').first().inputValue(), 'Suppliers');
  await panel.locator('.json textarea').fill('{ "name": ');
  assert.equal(await panel.locator('.err').innerText(), 'The JSON does not parse.');
  await panel.locator('[data-send]').click();
  assert.deepEqual([await panel.locator('.err').innerText(), await panel.locator('.result').innerText()], ['The JSON does not parse: nothing is sent.', '']);
});

test('a case fills the form and the JSON with what it sends', async () => {
  const panel = await calling('CreateBoard');
  assert.deepEqual(await panel.locator('.bar select option').allInnerTexts(), ['Start from a case…', 'a member makes a board', 'the name is blank', 'called as visitor']);
  await panel.locator('.bar select').selectOption({ label: 'a member makes a board' });
  assert.deepEqual(JSON.parse(await panel.locator('.json textarea').inputValue()), { name: 'Suppliers' });
  assert.equal(await panel.locator('.elo-form input').first().inputValue(), 'Suppliers');
});

test('the connection keeps the target in the browser, and the token and the headers until the tab closes and nowhere else', async () => {
  const panel = await calling('CreateBoard');
  await panel.locator('[data-send]').click();
  assert.equal(await panel.locator('.err').innerText(), 'Say where calls go first: Connection.');
  await connect(`${keeper.origin}/`, 'tok-123', 'X-Api-Key: key-456\nnot a header');
  assert.deepEqual([await reader.page.evaluate(() => document.querySelector<HTMLDialogElement>('#conf')!.open), await reader.page.innerText('#c-problem')], [true, 'Not a header, which is written "Name: value": not a header']);
  await reader.page.fill('#c-headers', 'X-Api-Key: key-456');
  await reader.page.click('#conf button[value=save]');
  assert.equal(await reader.page.innerText('#conf-state'), new URL(keeper.origin).host);
  assert.match(await panel.locator('.conf').innerText(), /, with your token and 1 header\./);
  const kept = await reader.page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
  assert.doesNotMatch(kept[0]!, /tok-123|key-456/);
  assert.match(kept[0]!, /opspicy\.target:boards/);
  assert.match(kept[1]!, /tok-123/);
  assert.match(kept[1]!, /key-456/);
});

test('Enter in a field of the connection saves it, as Save does; Cancel and Esc close it and keep nothing', async () => {
  await calling('CreateBoard');
  const kept = (): Promise<(string | null)[]> => reader.page.evaluate(() => [(document.querySelector('#conf') as HTMLDialogElement).open ? 'open' : 'closed', localStorage.getItem('opspicy.target:boards'), sessionStorage.getItem('opspicy.token:boards')]);
  for (const leave of ['Escape', 'Cancel']) {
    await reader.page.click('.side button[data-conf]');
    await reader.page.fill('#c-target', 'http://localhost:3000');
    await reader.page.fill('#c-token', 'tok-typed');
    await (leave === 'Cancel' ? reader.page.click('#conf button[value=cancel]') : reader.page.press('#c-token', leave));
    assert.deepEqual(await kept(), ['closed', null, null], leave);
  }
  await reader.page.click('.side button[data-conf]');
  await reader.page.fill('#c-token', 'tok-typed');
  await reader.page.fill('#c-target', 'http://localhost:3000');
  await reader.page.press('#c-target', 'Enter');
  assert.deepEqual(await kept(), ['closed', '"http://localhost:3000"', '"tok-typed"']);
  assert.equal(await reader.page.innerText('#conf-state'), 'localhost:3000');
});

test('the keys of the page do nothing while the connection is open over it', async () => {
  await calling('CreateBoard');
  const under = (): Promise<unknown[]> => reader.page.evaluate(() => [document.querySelectorAll('#op-CreateBoard > .pagenote').length, document.body.classList.contains('formal-all'), document.activeElement?.id === 'q']);
  await reader.page.click('.side button[data-conf]');
  await reader.page.focus('#conf button[value=cancel]');
  for (const key of ['n', 'd', '/', 'f']) await reader.press(key);
  assert.deepEqual(await under(), [0, false, false]);
  await reader.press('Escape');
  await reader.press('d');
  await reader.press('n');
  assert.deepEqual(await under(), [1, true, false]);
});

test('a target with no http:// or https:// is not kept: the connection says so, and stays open', async () => {
  await calling('CreateBoard');
  await reader.page.click('.side button[data-conf]');
  await reader.page.fill('#c-target', 'localhost:3000');
  await reader.page.click('#conf button[value=save]');
  assert.deepEqual(await reader.page.evaluate(() => [(document.querySelector('#conf') as HTMLDialogElement).open, document.querySelector('#c-problem')!.textContent, localStorage.getItem('opspicy.target:boards')]), [true, 'A target begins with http:// or https://.', null]);
  await reader.page.fill('#c-target', 'http://localhost:3000');
  await reader.page.click('#conf button[value=save]');
  assert.equal(await reader.stored('opspicy.target:boards'), '"http://localhost:3000"');
});

test('a call is sent straight to the target and its answer shown; the command copied says the same, with a variable for each secret', async () => {
  const panel = await calling('CreateBoard');
  await connect(keeper.origin, 'tok-123', 'X-Api-Key: key-456');
  await panel.locator('.json textarea').fill('{ "name": "Typed" }');
  await panel.locator('[data-send]').click();
  await panel.locator('.result .status').waitFor();
  assert.match(await panel.locator('.result').innerText(), /^401\s+Unauthorized · \d+ ms\s+\{\s+"code": "auth\.signedOut"\s+\}/);
  await panel.locator('[data-curl]').click();
  assert.equal(await copied(), [`curl -X POST '${keeper.origin}/api/boards' \\`, "  -H 'Accept: application/json' \\", `  -H 'Authorization: Bearer '"$TOKEN" \\`, `  -H 'X-Api-Key: '"$X_API_KEY" \\`, "  -H 'Content-Type: application/json' \\", `  -d '{"name":"Typed"}'`].join('\n'));
});

test('a target another page put in the browser is told at once, and gets neither the token nor the headers, which were saved for the first', async () => {
  const panel = await calling('CreateBoard');
  await connect(keeper.origin, 'tok-123', 'X-Api-Key: key-456');
  assert.equal(await reader.stored('opspicy.for:boards', 'sessionStorage'), JSON.stringify(keeper.origin));
  // Every file a Chrome opens is one origin: another document, in another tab, reads and writes what this one keeps.
  const other = await reader.context.newPage();
  await other.goto(pathToFileURL(file).href);
  await other.evaluate(() => localStorage.setItem('opspicy.target:boards', JSON.stringify('https://elsewhere.example/')));
  await other.close();
  await reader.page.waitForFunction(() => document.querySelector('#conf-state')?.textContent === 'elsewhere.example');
  assert.equal(await panel.locator('.conf').innerText(), 'Calls go to https://elsewhere.example, with nothing to say who calls: the token and the headers were saved for another target, and are not sent to this one. Connection');
  const sent: Record<string, string>[] = [];
  await reader.page.route('https://elsewhere.example/**', (route) => {
    if (route.request().method() !== 'OPTIONS') sent.push(route.request().headers());
    return route.fulfill({ status: 200, body: '{}', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  });
  await panel.locator('.json textarea').fill('{ "name": "Typed" }');
  await panel.locator('[data-send]').click();
  await panel.locator('[data-send]').click();
  await panel.locator('.result .status').waitFor();
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0]!.authorization, sent[0]!['x-api-key'], sent[0]!['content-type']], [undefined, undefined, 'application/json']);
  await reader.page.click('.side button[data-conf]');
  assert.deepEqual([await reader.page.inputValue('#c-target'), await reader.page.inputValue('#c-token'), await reader.page.inputValue('#c-headers')], ['https://elsewhere.example', '', '']);
  await reader.page.click('#conf button[value=cancel]');
  await reader.page.unroute('https://elsewhere.example/**');
});

test('a call that changes data on another machine asks a second time, naming it: nothing is sent before the second click, and a change of the input takes the question back', async () => {
  const panel = await calling('CreateBoard');
  await connect('https://boards.example');
  const sent: string[] = [];
  await reader.page.route('https://boards.example/**', (route) => {
    if (route.request().method() !== 'OPTIONS') sent.push(`${route.request().method()} ${route.request().postData()}`);
    return route.fulfill({ status: 201, body: '{"id":9}', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  });
  await panel.locator('[data-send]').click();
  assert.deepEqual([await panel.locator('[data-send]').innerText(), await panel.locator('.result').innerText(), sent], ['It changes data on boards.example: send anyway', '', []]);
  await panel.locator('.json textarea').fill('{ "name": "Other" }');
  assert.equal(await panel.locator('[data-send]').innerText(), 'Send POST');
  await panel.locator('[data-send]').click();
  assert.deepEqual([await panel.locator('[data-send]').innerText(), sent], ['It changes data on boards.example: send anyway', []]);
  await panel.locator('[data-send]').click();
  await panel.locator('.result .status').waitFor();
  assert.deepEqual([await panel.locator('.result .status').innerText(), await panel.locator('[data-send]').innerText(), sent], ['201', 'Send POST', ['POST {"name":"Other"}']]);
  await reader.page.unroute('https://boards.example/**');
});

test('a part of the route given as ".." is no call: Send says why and sends nothing, and so does the command to copy', async () => {
  const panel = await calling('RenameBoard');
  await connect(keeper.origin);
  await panel.locator('.json textarea').fill('{ "id": "..", "name": "Elsewhere" }');
  const why = 'The route cannot take "." or ".." for id: the call would go elsewhere.';
  await panel.locator('[data-send]').click();
  assert.deepEqual([await panel.locator('.err').innerText(), await panel.locator('.result').innerText()], [why, '']);
  await panel.locator('.json textarea').fill('{ "id": "..", "name": "Elsewhere again" }');
  assert.equal(await panel.locator('.err').innerText(), '');
  await panel.locator('[data-curl]').click();
  assert.deepEqual([await panel.locator('.err').innerText(), await copied()], [why, undefined]);
  await panel.locator('.json textarea').fill('{ "id": 1, "name": "Bills" }');
  await panel.locator('[data-curl]').click();
  assert.match((await copied())!, /^curl -X PUT '[^']+\/api\/boards\/1' /);
});

test('a field named as a secret is a password field: the JSON is not shown, and the command says a variable in its place', async () => {
  const panel = await calling('Enter');
  await panel.locator('.elo-form').waitFor();
  assert.equal(await panel.locator('.elo-form input[type=password]').count(), 1);
  assert.equal(await panel.locator('.json').isHidden(), true);
  await panel.locator('.elo-form input[type=text]').fill('member');
  await panel.locator('.elo-form input[type=password]').fill('a-real-password');
  await panel.locator('[data-curl]').click();
  assert.equal(await copied(), ["curl -X POST \"$TARGET\"'/login' \\", "  -H 'Accept: application/json' \\", "  -H 'Content-Type: application/json' \\", `  -d '{"name":"member","password":"'"$PASSWORD"'"}'`].join('\n'));
  assert.doesNotMatch(await reader.page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage)), /a-real-password/);
});

test('nothing scrolls sideways with a form open on a narrow screen, and nothing went wrong in the page', async () => {
  await reader.page.setViewportSize({ width: 390, height: 900 });
  const panel = await calling('CreateBoard');
  await panel.locator('.elo-form').waitFor();
  assert.deepEqual(await reader.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await reader.page.setViewportSize({ width: 1360, height: 900 });
  assert.deepEqual(reader.errors.filter((error) => !/401 \(Unauthorized\)/.test(error)), []);
});
