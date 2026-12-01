// The formaldef at one click: of a row, of a table, of every page; and the card a link to a citizen shows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { documentFile } from './suite.ts';

const use = useReader(documentFile());

/** The rows of a page whose formaldef is shown, by their id. */
const opened = (page: string): Promise<string[]> =>
  use().page.locator(`#${page} tr.has-fd`).evaluateAll((rows) => rows.filter((row) => row.nextElementSibling!.querySelector('.formaldef')!.checkVisibility()).map((row) => row.id));
const hash = (): Promise<string> => use().page.evaluate(() => location.hash);

test('a click on a row shows its own formaldef and no other, and a second click hides it', async () => {
  await use().open('module-boards');
  assert.deepEqual(await opened('module-boards'), []);
  await use().page.locator('#function-board td').nth(1).click();
  assert.deepEqual(await opened('module-boards'), ['function-board']);
  assert.equal(await use().page.locator('#function-board').getAttribute('class'), 'citizen has-fd fd-on');
  await use().page.locator('#function-board td').nth(1).click();
  assert.deepEqual(await opened('module-boards'), []);
});

test('the ƒ of a row does the same, and its aria-expanded follows', async () => {
  await use().open('module-boards');
  const button = use().page.locator('#function-names .rb.fd');
  assert.equal(await button.getAttribute('aria-expanded'), 'false');
  await button.click();
  assert.deepEqual(await opened('module-boards'), ['function-names']);
  assert.equal(await button.getAttribute('aria-expanded'), 'true');
  await button.click();
  assert.deepEqual(await opened('module-boards'), []);
  assert.equal(await button.getAttribute('aria-expanded'), 'false');
});

test('a click on a link inside a row does not open its formaldef', async () => {
  await use().open('formal-mapping');
  // The link would lead away: it is stopped on its way, so that only what the row does with the click is seen.
  await use().page.evaluate(() => document.querySelector('#formal-mapping-function-board a')!.addEventListener('click', (event) => event.preventDefault()));
  await use().page.locator('#formal-mapping-function-board a').first().click();
  assert.deepEqual(await opened('formal-mapping'), []);
  await use().page.locator('#formal-mapping-function-board td').nth(1).click();
  assert.deepEqual(await opened('formal-mapping'), ['formal-mapping-function-board']);
});

test('the button of a table shows the formaldefs of that table only', async () => {
  await use().open('module-boards');
  const button = use().page.locator('#module-boards .fd-toggle').first();
  await button.click();
  assert.equal(await button.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await opened('module-boards'), ['predicate-ownsBoard']);
  await button.click();
  assert.deepEqual(await opened('module-boards'), []);
});

test('"Formal definitions" and "d" show every formaldef of every page, and the choice is kept after a reload', async () => {
  await use().open('module-boards');
  const total = await use().page.locator('#module-boards tr.has-fd').count();
  assert.ok(total > 5);
  await use().page.locator('#formal').click();
  assert.equal(await use().page.locator('#formal').getAttribute('aria-pressed'), 'true');
  assert.equal((await opened('module-boards')).length, total);
  await use().press('d');
  assert.deepEqual(await opened('module-boards'), []);
  await use().press('d');
  assert.equal((await opened('module-boards')).length, total);
  assert.equal(await use().stored('opspicy.formal'), 'true');
  await use().page.reload();
  assert.equal(await use().page.locator('#formal').getAttribute('aria-pressed'), 'true');
  assert.equal((await opened('module-boards')).length, total);
  await use().go('types');
  assert.equal((await opened('types')).length, 6);
  await use().press('d');
  assert.equal(await use().stored('opspicy.formal'), 'false');
  await use().page.reload();
  assert.deepEqual(await opened('types'), []);
});

test('a row of a listing (Formal mapping, Types) shows its formaldef in place, with the address unchanged', async () => {
  await use().open('types');
  await use().page.locator('#types-type-Owner td').nth(1).click();
  assert.deepEqual(await opened('types'), ['types-type-Owner']);
  await use().page.locator('#types-type-Count .rb.fd').click();
  // In the order of the page: state types, message types, then other data.
  assert.deepEqual(await opened('types'), ['types-type-Owner', 'types-type-Count']);
  assert.equal(await hash(), '#types');
  await use().go('formal-mapping');
  await use().page.locator('#formal-mapping-predicate-ownsBoard td').nth(1).click();
  assert.deepEqual(await opened('formal-mapping'), ['formal-mapping-predicate-ownsBoard']);
  assert.equal(await hash(), '#formal-mapping');
});

test('a row reached by its address is open', async () => {
  await use().open('type-Board');
  assert.deepEqual(await opened('module-boards'), ['type-Board']);
  assert.equal(await use().page.locator('#type-Board .rb.fd').getAttribute('aria-expanded'), 'true');
});

/** A link to a citizen's row, inside a formaldef shown. */
const LINK = '#predicate-ownsBoard + tr a.ref[href="#function-board"]';

/** Points at a link as a reader does: the page is scrolled to it first, and has settled, since a card closes when the page scrolls. */
const pointAt = async (selector: string): Promise<void> => {
  const link = use().page.locator(selector);
  await link.scrollIntoViewIfNeeded();
  await use().page.evaluate(() => new Promise((settled) => requestAnimationFrame(() => requestAnimationFrame(settled))));
  await link.hover();
};

test('hovering a link to a citizen shows a card: its kind, its name, what it says and its formaldef', async () => {
  await use().open('module-boards');
  await use().press('d');
  await pointAt(LINK);
  const card = use().page.locator('#peek');
  await card.waitFor({ state: 'visible' });
  assert.equal(await card.locator('.k').textContent(), 'Function');
  assert.equal(await card.locator('b').innerText(), 'board');
  assert.match(await card.innerText(), /The board of this number\./);
  assert.match(await card.locator('pre.elo').innerText(), /^find\(boards, b ~> b\.id == id\)$/);
});

test('the card never takes the pointer, and closes when the page scrolls', async () => {
  await use().open('module-boards');
  await use().press('d');
  await pointAt(LINK);
  const card = use().page.locator('#peek');
  await card.waitFor({ state: 'visible' });
  assert.equal(await card.evaluate((element) => getComputedStyle(element).pointerEvents), 'none');
  const covered = await card.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const under = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return under === element || element.contains(under);
  });
  assert.equal(covered, false);
  assert.ok(await use().page.evaluate(() => document.documentElement.scrollHeight > innerHeight), 'the page has room to scroll');
  await use().page.evaluate(() => scrollBy(0, 40));
  await card.waitFor({ state: 'hidden' });
});

test('nothing went wrong in the page', () => assert.deepEqual(use().errors, []));
