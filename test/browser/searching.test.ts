// The search of the sidebar: what it takes the place of the page with, and how the keys move in it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { documentFile } from './suite.ts';

const use = useReader(documentFile());

const typeIn = async (text: string): Promise<void> => {
  await use().open('area-boards');
  await use().press('/');
  await use().page.keyboard.type(text);
};
const title = (): Promise<string> => use().page.locator('#results h1').innerText();
const groups = (): Promise<string[]> => use().page.locator('#results h3').evaluateAll((all) => all.map((one) => one.firstChild!.textContent!.trim()));
const hits = (): Promise<string[]> => use().page.locator('#results a.hit').evaluateAll((all) => all.map((one) => one.getAttribute('href')!));
const total = async (): Promise<number> => Number((await title()).match(/^(\d+) results?/)?.[1] ?? 0);
const searching = (): Promise<boolean> => use().page.evaluate(() => document.body.classList.contains('searching'));

test('"/" puts the cursor in the search field, and what is typed replaces the page with its results', async () => {
  await use().open('area-boards');
  await use().press('/');
  assert.equal(await use().page.evaluate(() => document.activeElement?.id), 'q');
  await use().page.keyboard.type('board');
  assert.equal(await searching(), true);
  assert.equal(await use().page.locator('#results').isVisible(), true);
  assert.equal(await use().page.locator('#area-boards').isVisible(), false);
});

test('every word must be found: more words, fewer results, and a word nothing has finds nothing', async () => {
  await typeIn('board');
  const one = await total();
  await use().page.keyboard.type(' member');
  const two = await total();
  assert.ok(two > 0 && two < one, `${two} of ${one}`);
  await use().page.keyboard.type(' zzzzzz');
  assert.equal(await title(), 'Nothing for “board member zzzzzz”');
  assert.equal(await use().page.locator('#results .empty').isVisible(), true);
});

test('the results are grouped by kind, the kinds in their order', async () => {
  await typeIn('board');
  const kinds = await groups();
  const order = ['Operations', 'Areas', 'Types', 'Predicates', 'Functions', 'Conditions', 'Clauses', 'Cases', 'States', 'Relations', 'Agents', 'Actors', 'Backgrounds', 'Tests'];
  assert.ok(kinds.length >= 4 && kinds.includes('Types') && kinds.includes('Clauses'), kinds.join());
  assert.deepEqual(kinds, [...kinds].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
});

test('a scope narrows the results to a kind, and each scope says how many it holds', async () => {
  await typeIn('board');
  const counts = await use().page.locator('#results [data-scope]').evaluateAll((all) => all.map((one) => [one.getAttribute('data-scope'), one.querySelector('.m')!.textContent]));
  assert.equal(counts[0]![0], 'All');
  assert.equal(Number(counts[0]![1]), await total());
  const types = Number(counts.find(([name]) => name === 'Types')![1]);
  assert.ok(types > 1);
  await use().page.locator('#results [data-scope=Types]').click();
  assert.deepEqual(await groups(), ['Types']);
  assert.equal((await hits()).length, types);
  assert.equal(await use().page.locator('#results [data-scope=Types]').getAttribute('aria-pressed'), 'true');
});

test('"ƒ in formaldefs" off drops what only a formaldef says', async () => {
  await typeIn('find');
  assert.deepEqual(await hits(), ['#function-board']);
  await use().page.locator('#results [data-code]').click();
  assert.equal(await title(), 'Nothing for “find”');
  await use().page.locator('#results [data-code]').click();
  assert.deepEqual(await hits(), ['#function-board']);
});

test('the arrows move through the results, Enter opens the one the cursor is on: the search is cleared and its row is the target', async () => {
  await typeIn('ownsboard');
  const all = await hits();
  assert.ok(all.length >= 2, all.join());
  const current = (): Promise<string | null> => use().page.locator('#results a.hit.cur').getAttribute('href');
  await use().press('ArrowDown');
  assert.equal(await current(), all[0]);
  await use().press('ArrowDown');
  assert.equal(await current(), all[1]);
  await use().press('ArrowUp');
  assert.equal(await current(), all[0]);
  await use().press('Enter');
  assert.equal(await use().page.evaluate(() => location.hash), all[0]);
  assert.equal(await searching(), false);
  assert.equal(await use().page.locator('#q').inputValue(), '');
  assert.equal(await use().page.evaluate(() => `#${document.querySelector(':target')?.id}`), all[0]);
});

test('the field says which result the arrows are on, to who does not see its tint: the cursor never leaves it', async () => {
  await typeIn('ownsboard');
  const all = await hits();
  /** Where the cursor is, what the field controls, and the result it names as the one it is on: its address, whether it says it is the current one, and how many say so. */
  const told = (): Promise<(string | null | undefined)[]> =>
    use().page.evaluate(() => {
      const field = document.querySelector('#q')!;
      const on = document.getElementById(field.getAttribute('aria-activedescendant') ?? '');
      return [document.activeElement?.id, field.getAttribute('aria-controls'), on?.getAttribute('href'), on?.getAttribute('aria-current'), String(document.querySelectorAll('#results [aria-current]').length)];
    });
  assert.deepEqual(await told(), ['q', 'results', undefined, undefined, '0']);
  await use().press('ArrowDown');
  assert.deepEqual(await told(), ['q', 'results', all[0], 'true', '1']);
  await use().press('ArrowDown');
  assert.deepEqual(await told(), ['q', 'results', all[1], 'true', '1']);
  // What is typed writes the results again: the field is on none of them, until an arrow.
  await use().page.keyboard.type('x');
  assert.deepEqual(await told(), ['q', 'results', undefined, undefined, '0']);
  await use().press('Backspace');
  await use().press('ArrowDown');
  assert.deepEqual(await told(), ['q', 'results', all[0], 'true', '1']);
  await use().press('Escape');
  assert.equal(await use().page.locator('#q').getAttribute('aria-activedescendant'), null);
});

test('Esc clears the search and gives the page back', async () => {
  await typeIn('board');
  await use().press('Escape');
  assert.equal(await use().page.locator('#q').inputValue(), '');
  assert.equal(await searching(), false);
  assert.equal(await use().page.evaluate(() => document.activeElement?.id === 'q'), false);
  assert.equal(await use().page.locator('#area-boards').isVisible(), true);
});
