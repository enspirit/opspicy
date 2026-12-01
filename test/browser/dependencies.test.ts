// The drawings of the Dependencies page, in a browser: what is pointed at, or reached by the
// keyboard, shows what it is joined to; a module leads to its page; and with no script the
// drawing is there all the same.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { documentFile } from './suite.ts';

const built = documentFile();
const use = useReader(built);
const bare = useReader(built, { script: false });

const lit = (): Promise<string[]> => use().page.locator('#dependency-analysis svg.dep-modules .lit').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.module ?? `${(one as HTMLElement).dataset.from}>${(one as HTMLElement).dataset.to}`).sort());

test('a module that is pointed at shows what it depends on, and the rest steps back', async () => {
  await use().open('dependency-analysis');
  const drawing = use().page.locator('#dependency-analysis svg.dep-modules');
  assert.equal(await drawing.evaluate((one) => one.classList.contains('lighting')), false);
  await drawing.locator('[data-module="members"]').hover();
  assert.equal(await drawing.evaluate((one) => one.classList.contains('lighting')), true);
  assert.deepEqual(await lit(), ['boards', 'members', 'members>boards']);
  await use().page.locator('#dependency-analysis h1').hover();
  assert.deepEqual(await lit(), []);
  assert.equal(await drawing.evaluate((one) => one.classList.contains('lighting')), false);
});

test('a module reached by the keyboard shows the same, and Enter opens its page', async () => {
  await use().open('dependency-analysis');
  await use().page.locator('#dependency-analysis svg.dep-modules [data-module="members"]').focus();
  assert.deepEqual(await lit(), ['boards', 'members', 'members>boards']);
  await use().page.keyboard.press('Enter');
  await use().page.waitForFunction(() => location.hash === '#module-members');
});

test('with no script, every arc is drawn and every module leads to its page', async () => {
  await bare().open('dependency-analysis');
  const drawing = bare().page.locator('#dependency-analysis svg.dep-modules');
  // Members reads the boards; boards says a condition of what every module says, which reads the boards: a cycle.
  assert.equal(await drawing.locator('.dep-arc').count(), 3);
  assert.equal(await drawing.locator('.dep-arc.against').count(), 1);
  assert.deepEqual(await drawing.locator('a.dep-node').evaluateAll((all) => all.map((one) => one.getAttribute('href'))), ['#module-members', '#module-shared', '#module-boards']);
});

/** Which of the two drawings of a module are shown: the modules, in detail. */
const drawings = (reader: ReturnType<typeof use>, module: string): Promise<boolean[]> => Promise.all(['.dep-plain', '.dep-detailed'].map((part) => reader.page.locator(`#module-${module} ${part}`).isVisible()));

test('the switch of a module shows its drawing in detail, on every module, and it is remembered', async () => {
  await use().open('module-boards');
  assert.deepEqual(await drawings(use(), 'boards'), [true, false]);
  await use().page.locator('#module-boards .dep-switch').click();
  assert.deepEqual(await drawings(use(), 'boards'), [false, true]);
  // What it joins is lit as on any drawing.
  await use().page.locator('#module-boards svg.dep-detail [data-dep="op-CreateBoard"]').hover();
  assert.ok((await use().page.locator('#module-boards svg.dep-detail .dep-wire.lit').count()) > 0);
  await use().go('module-members');
  assert.deepEqual(await drawings(use(), 'members'), [false, true]);
  await use().page.reload();
  await use().page.waitForSelector('html.js');
  assert.deepEqual(await drawings(use(), 'members'), [false, true]);
  await use().page.locator('#module-members .dep-switch').click();
  await use().go('module-boards');
  assert.deepEqual(await drawings(use(), 'boards'), [true, false]);
});

test('with no script, the switch shows the drawing in detail all the same', async () => {
  await bare().open('module-boards');
  assert.deepEqual(await drawings(bare(), 'boards'), [true, false]);
  await bare().page.locator('#module-boards .dep-switch').click();
  assert.deepEqual(await drawings(bare(), 'boards'), [false, true]);
});
