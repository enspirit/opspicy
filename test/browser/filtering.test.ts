// "Filter this page": the field of the bar keeps the rows of the page that hold every word, in the row or in its formaldef.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { documentFile } from './suite.ts';

const use = useReader(documentFile());

const count = (): Promise<string> => use().page.locator('#fcount').innerText();
const visibleRows = (page: string): Promise<string[]> => use().page.locator(`#${page} tr.citizen:visible`).evaluateAll((rows) => rows.map((row) => row.id));
const focused = (): Promise<string | undefined> => use().page.evaluate(() => document.activeElement?.id);
const typeInFilter = async (page: string, text: string): Promise<void> => {
  await use().open(page);
  await use().press('f');
  await use().page.keyboard.type(text);
};

test('"f" puts the cursor in the filter, and the rows without the word are hidden, with how many remain', async () => {
  await use().open('types');
  await use().press('f');
  assert.equal(await focused(), 'filter');
  await use().page.keyboard.type('member');
  assert.deepEqual(await visibleRows('types'), ['types-type-Board', 'types-type-Boards', 'types-type-Owner', 'types-type-NewBoard']);
  assert.equal(await count(), '4 of 6');
});

test('every word must be in the row', async () => {
  await typeInFilter('types', 'member sends');
  assert.deepEqual(await visibleRows('types'), ['types-type-NewBoard']);
  assert.equal(await count(), '1 of 6');
});

test('a word found only in a formaldef keeps its row', async () => {
  await typeInFilter('types', 'emails');
  assert.deepEqual(await visibleRows('types'), ['types-type-Count']);
});

test('a group left with no row is hidden', async () => {
  await typeInFilter('module-boards', 'emails');
  const total = await use().page.locator('#module-boards tr.citizen').count();
  assert.equal(await count(), `1 of ${total}`);
  assert.deepEqual(await visibleRows('module-boards'), ['type-Count']);
  assert.equal(await use().page.locator('#module-boards section.citizens:visible').count(), 1);
  assert.ok((await use().page.locator('#module-boards section.citizens').count()) > 1);
});

test('Esc clears the filter, shows every row again, and leaves the field', async () => {
  await typeInFilter('types', 'emails');
  await use().press('Escape');
  assert.equal(await use().page.locator('#filter').inputValue(), '');
  assert.equal(await count(), '');
  assert.equal((await visibleRows('types')).length, 6);
  assert.notEqual(await focused(), 'filter');
});

test('it begins again when the page changes', async () => {
  await typeInFilter('types', 'emails');
  await use().go('module-boards');
  assert.equal(await use().page.locator('#filter').inputValue(), '');
  assert.equal(await count(), '');
  await use().go('types');
  assert.equal((await visibleRows('types')).length, 6);
});

test('it is offered on a page with six rows or more, and on no page with fewer', async () => {
  await use().open('types');
  assert.equal(await use().page.locator('#filter').isVisible(), true);
  await use().go('module-members');
  assert.equal(await use().page.locator('#filter').isVisible(), false);
  await use().press('f');
  assert.notEqual(await focused(), 'filter');
  await use().go('home');
  assert.equal(await use().page.locator('#filter').isVisible(), false);
});
