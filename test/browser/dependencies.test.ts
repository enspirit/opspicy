// The drawings of the Dependencies page, in a browser: what is pointed at, or reached by the
// keyboard, shows what it is joined to; an area leads to its page; and with no script the
// drawing is there all the same.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { documentFile } from './suite.ts';

const built = documentFile();
const use = useReader(built);
const bare = useReader(built, { script: false });

const lit = (): Promise<string[]> => use().page.locator('#dependencies svg.dep-areas .lit').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.area ?? `${(one as HTMLElement).dataset.from}>${(one as HTMLElement).dataset.to}`).sort());

test('an area that is pointed at shows what it depends on, and the rest steps back', async () => {
  await use().open('dependencies');
  const drawing = use().page.locator('#dependencies svg.dep-areas');
  assert.equal(await drawing.evaluate((one) => one.classList.contains('lighting')), false);
  await drawing.locator('[data-area="members"]').hover();
  assert.equal(await drawing.evaluate((one) => one.classList.contains('lighting')), true);
  assert.deepEqual(await lit(), ['boards', 'members', 'members>boards']);
  await use().page.locator('#dependencies h1').hover();
  assert.deepEqual(await lit(), []);
  assert.equal(await drawing.evaluate((one) => one.classList.contains('lighting')), false);
});

test('an area reached by the keyboard shows the same, and Enter opens its page', async () => {
  await use().open('dependencies');
  await use().page.locator('#dependencies svg.dep-areas [data-area="members"]').focus();
  assert.deepEqual(await lit(), ['boards', 'members', 'members>boards']);
  await use().page.keyboard.press('Enter');
  await use().page.waitForFunction(() => location.hash === '#area-members');
});

test('with no script, every arc is drawn and every area leads to its page', async () => {
  await bare().open('dependencies');
  const drawing = bare().page.locator('#dependencies svg.dep-areas');
  // Members reads the boards; boards says a condition of what every area says, which reads the boards: a cycle.
  assert.equal(await drawing.locator('.dep-arc').count(), 3);
  assert.equal(await drawing.locator('.dep-arc.against').count(), 1);
  assert.deepEqual(await drawing.locator('a.dep-node').evaluateAll((all) => all.map((one) => one.getAttribute('href'))), ['#area-members', '#area-_shared', '#area-boards']);
});
