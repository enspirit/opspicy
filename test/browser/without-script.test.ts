// The explorer's document read with no script at all (JavaScript off in the browser): every page
// opens from its address, every formaldef shows, and nothing that needs the script is offered.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { documentFile, pageOfRow, pagesOf } from './suite.ts';

const built = documentFile();
const use = useReader(built, { script: false });

/** The ids of the pages that are visible: one, whatever the address. */
const shown = (): Promise<string[]> => use().page.locator('section.page:visible').evaluateAll((pages) => pages.map((page) => page.id));

test('every page opens from its address, and it alone is shown', async () => {
  const pages = pagesOf(built);
  assert.ok(pages.length > 15);
  for (const id of pages) {
    await use().open(id);
    assert.deepEqual(await shown(), [id], id);
  }
});

test('the overview is shown when the address names no page', async () => {
  await use().open();
  assert.deepEqual(await shown(), ['home']);
  await use().open('nothing-has-this-address');
  assert.deepEqual(await shown(), ['home']);
});

test('the address of a row shows the page the row is on', async () => {
  for (const row of ['type-Board', 'types-type-Board', 'clause-CreateBoard-ReqPre-2', 'case-CreateBoard-ReqPre-1-violated', 'actor-member', 'function-board']) {
    await use().open(row);
    assert.deepEqual(await shown(), [pageOfRow(built, row)], row);
  }
});

test('every formaldef is shown, with no click to open it', async () => {
  let seen = 0;
  for (const id of pagesOf(built)) {
    await use().open(id);
    for (const formaldef of await use().page.locator(`#${id} .formaldef`).all()) {
      assert.equal(await formaldef.isVisible(), true, id);
      seen += 1;
    }
  }
  assert.ok(seen > 10);
});

test('what needs the script is not offered: the search, the bar of tools, the theme, the connection and the review', async () => {
  await use().open('module-boards');
  for (const selector of ['#q', '#tools', '#filter', '#formal', '#pnote', '#thm', '.work', '.fd-toggle', '.fold-all']) {
    for (const element of await use().page.locator(selector).all()) assert.equal(await element.isVisible(), false, selector);
  }
  for (const selector of ['#q', '#tools', '#thm', '.work']) assert.ok(await use().page.locator(selector).count(), `${selector} is in the document, and hidden`);
  assert.equal(await use().page.locator('.rb').count(), 0, 'no button of a row is made');
});

test('the document asks for nothing but itself: its style and its font are inside it', async () => {
  const asked: string[] = [];
  const failed: string[] = [];
  use().page.on('request', (request) => asked.push(request.url().replace(/#.*$/, '')));
  use().page.on('requestfailed', (request) => failed.push(request.url()));
  await use().open('module-boards');
  assert.deepEqual([...new Set(asked.filter((url) => !/^(data|about):/.test(url)))], [built.url]);
  assert.deepEqual(failed, []);
  assert.equal(await use().page.evaluate(() => document.fonts.check('16px "DM Sans"')), true, 'the font the style names is the one it carries');
  assert.deepEqual(use().errors, []);
});
