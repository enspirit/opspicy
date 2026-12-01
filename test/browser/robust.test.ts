// The page stands, whatever its address says and whatever the browser kept or refuses to keep:
// what a reader cannot repair by reloading must never break it.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { launch, readerOf, useReader } from './browser.ts';
import { documentFile } from './suite.ts';

const built = documentFile();
const use = useReader(built);

/** How the page reads: whether its script runs, how many rows have their buttons, how many formaldefs show, and its title. */
const reading = (): Promise<{ js: boolean; buttons: number; formaldefs: number; title: string }> =>
  use().page.evaluate(() => ({
    js: document.documentElement.classList.contains('js'),
    buttons: document.querySelectorAll('.rb').length,
    formaldefs: [...document.querySelectorAll<HTMLElement>('.formaldef')].filter((one) => one.checkVisibility()).length,
    title: document.title,
  }));

test('an address that cannot be read (#%) shows the overview, with its script: nothing is thrown, then or when the address changes to another', async () => {
  await use().open('%');
  assert.deepEqual(await use().page.locator('section.page:visible').evaluateAll((pages) => pages.map((page) => page.id)), ['home']);
  assert.equal((await reading()).title, 'Specification · opspicy explorer');
  await use().go('%E0%A4%A');
  await use().go('module-boards');
  assert.ok((await reading()).buttons > 5);
  assert.deepEqual(use().errors, []);
});

/** Opens a page with something kept by the browser before its script reads it, as another page of the same origin would have left it. */
async function openWith(hash: string, kept: Record<string, string>): Promise<void> {
  await use().open(hash);
  await use().page.evaluate((all) => Object.entries(all).forEach(([key, value]) => localStorage.setItem(key, value)), kept);
  await use().page.reload();
  await use().page.waitForLoadState('load');
}

test('what the browser kept is read for what it should be: a store that holds something else costs neither the page nor the notes that are notes', async () => {
  const shapes: Record<string, string>[] = [
    { 'opspicy.notes:boards': 'null' },
    { 'opspicy.notes:boards': '[1]', 'opspicy.theme': '{"a":1}', 'opspicy.formal': '"no"' },
    { 'opspicy.target:boards': '5' },
    { 'opspicy.notes:boards': 'not JSON' },
    { 'opspicy.notes:boards': JSON.stringify({ 'op-CreateBoard': { kind: 'comment' }, 'module-boards': 5, 'clause-CreateBoard-ReqPre-2': { kind: 'issue', text: 'Still here.' } }) },
  ];
  for (const kept of shapes) {
    await openWith('op-CreateBoard', kept);
    const said = JSON.stringify(kept);
    assert.deepEqual([(await reading()).js, (await reading()).title, (await reading()).formaldefs], [true, 'CreateBoard · opspicy explorer', 0], said);
    assert.ok((await reading()).buttons > 5, said);
    await use().go('review-comments');
    assert.equal(await use().page.locator('#review-comments h1').isVisible(), true, said);
  }
  assert.equal(await use().page.locator('#note-count').innerText(), '1');
  assert.match(await use().page.locator('#review-md').inputValue(), /## 1\. issue · CreateBoard · ReqPre 2\n[\s\S]*\nStill here\.\n$/);
  assert.deepEqual(use().errors, []);
});

test('a script that throws while the page loads leaves a page that reads as with no script: every formaldef shown, nothing offered that would do nothing', async () => {
  // The index is what the search reads first: one that is no JSON stops the script in its fourth part.
  const file = join(built.file, '..', 'stopped.html');
  writeFileSync(file, built.html.replace('<script type="application/json" id="index">', '<script type="application/json" id="index">no JSON '));
  const browser = await launch();
  try {
    const reader = await readerOf(browser, { file, url: pathToFileURL(file).href, html: '' });
    await reader.page.goto(`${pathToFileURL(file).href}#module-boards`);
    await reader.page.waitForLoadState('load');
    assert.equal(await reader.page.evaluate(() => document.documentElement.classList.contains('js')), false);
    const all = await reader.page.locator('#module-boards .formaldef').count();
    assert.ok(all > 5);
    assert.equal(await reader.page.locator('#module-boards .formaldef:visible').count(), all);
    for (const selector of ['#q', '#tools', '#thm', '.work', '.fd-toggle']) assert.equal(await reader.page.locator(selector).first().isVisible(), false, selector);
    assert.equal(reader.errors.length, 1, 'what was thrown is told, once');
  } finally {
    await browser.close();
  }
});

/** What a browser does when it keeps nothing for a page: it has no store to give, or the store it gives takes nothing more. */
const REFUSALS = {
  'has no store': () => {
    for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get: () => { throw new DOMException('denied', 'SecurityError'); } });
  },
  'has a store that is full': () => {
    Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  },
};

for (const [refusal, refuse] of Object.entries(REFUSALS)) {
  test(`a browser that ${refusal} breaks nothing, and the reader is told, once, that the notes will not be kept`, async () => {
    const browser = await launch();
    try {
      const reader = await readerOf(browser, built);
      await reader.context.addInitScript(refuse);
      await reader.page.goto(`${built.url}#op-CreateBoard`);
      await reader.page.click('#clause-CreateBoard-ReqPre-2 .rb.nt');
      await reader.page.keyboard.type('A');
      const toast = reader.page.locator('#toast');
      assert.equal(await toast.innerText(), 'This browser keeps nothing for this page: your notes will be gone when it is closed. Copy the review before you leave.');
      assert.equal(await reader.page.locator('#note-count').innerText(), '1');
      // Told once: the sentence is not said again at each letter.
      await toast.evaluate((said) => (said.textContent = 'said, and read'));
      await reader.page.keyboard.type(' note that is typed all the same.');
      assert.equal(await toast.innerText(), 'said, and read');
      await reader.page.evaluate(() => (location.hash = '#review-comments'));
      assert.match(await reader.page.locator('#review-md').inputValue(), /\nA note that is typed all the same\.\n$/);
      assert.deepEqual(reader.errors, []);
    } finally {
      await browser.close();
    }
  });
}
