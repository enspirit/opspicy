// The page stands, whatever its address says and whatever the browser kept or refuses to keep:
// what a reader cannot repair by reloading must never break it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { documentFile } from './suite.ts';

const use = useReader(documentFile());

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
  await use().go('area-boards');
  assert.ok((await reading()).buttons > 5);
  assert.deepEqual(use().errors, []);
});
