// How the page looks, at the widths a reader has and in both colour schemes: it never scrolls
// sideways, the theme is the system's unless one is chosen, and no page raises an error.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Browser } from 'playwright-core';
import { launch, readerOf } from './browser.ts';
import type { Reader } from './browser.ts';
import { documentFile, pagesOf } from './suite.ts';

const built = documentFile();
let browser: Browser;
const readers: Reader[] = [];

before(async () => {
  browser = await launch();
});
after(async () => {
  for (const reader of readers) await reader.close();
  await browser?.close();
});

const reader = async (options: Parameters<typeof readerOf>[2]): Promise<Reader> => {
  const made = await readerOf(browser, built, options);
  readers.push(made);
  return made;
};

/** The pages of every kind, the overview and the Review page among them. */
const KINDS = ['home', 'area-boards', 'op-CreateBoard', 'agents', 'agent-Member', 'words', 'types', 'state', 'tests', 'test-area-boards', 'test-CreateBoard', 'review'];
const sideways = (r: Reader): Promise<number> => r.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1360, 760, 390]) {
    test(`no page scrolls sideways at ${width} pixels, in ${colorScheme}, with every formaldef open and a note open`, async () => {
      const r = await reader({ width, colorScheme });
      await r.open();
      await r.press('d');
      await r.go('op-CreateBoard');
      await r.page.locator('#clause-CreateBoard-ReqPre-2 .rb.nt').click();
      await r.page.locator('#op-CreateBoard tr.note-row').first().waitFor();
      const wide: string[] = [];
      for (const id of KINDS) {
        await r.go(id);
        if ((await sideways(r)) > 0) wide.push(id);
      }
      assert.deepEqual(wide, []);
      assert.deepEqual(r.errors, []);
    });
  }
}

test('no page raises an error in the console or in the page, whichever is visited', async () => {
  const r = await reader({});
  await r.open();
  for (const id of pagesOf(built)) await r.go(id);
  await r.go('review');
  await r.go('type-Board');
  assert.deepEqual(r.errors, []);
});

const background = (r: Reader): Promise<number[]> => r.page.evaluate(() => (getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? []).map(Number));
const light = (rgb: number[]): boolean => (rgb[0]! + rgb[1]! + rgb[2]!) / 3 > 200;

test('the theme is the system\'s, light or dark, until one is chosen', async () => {
  const bright = await reader({ colorScheme: 'light' });
  const night = await reader({ colorScheme: 'dark' });
  await bright.open();
  await night.open();
  assert.equal(light(await background(bright)), true);
  assert.equal(light(await background(night)), false);
  assert.equal(await night.page.locator('#thm').inputValue(), '');
  assert.equal(await night.page.evaluate(() => document.documentElement.dataset.theme), undefined);
});

test('the theme chosen overrides the system\'s and is remembered after a reload', async () => {
  const r = await reader({ colorScheme: 'light' });
  await r.open();
  await r.page.locator('#thm').selectOption('dark');
  const dark = await background(r);
  assert.equal(light(dark), false);
  assert.ok(Math.max(...dark) < 60, `dark is really dark: ${dark}`);
  assert.equal(await r.stored('opspicy.theme'), '"dark"');
  await r.page.reload();
  assert.equal(await r.page.locator('#thm').inputValue(), 'dark');
  assert.equal(light(await background(r)), false);
  await r.page.locator('#thm').selectOption('');
  assert.equal(light(await background(r)), true);
  await r.page.reload();
  assert.equal(await r.page.locator('#thm').inputValue(), '');
});
