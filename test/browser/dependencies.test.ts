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

/** The menu of the heading over the drawings of a page, opened: its switch and its boxes can then be reached. */
const menuOf = async (reader: ReturnType<typeof use>, page: string): Promise<void> => {
  const menu = reader.page.locator(`#${page} .dep-menu`).first();
  if (!(await menu.evaluate((one) => (one as HTMLDetailsElement).open))) await menu.locator('summary').click();
};
/** The switch of a page, clicked in its menu. */
const switched = async (reader: ReturnType<typeof use>, page: string): Promise<void> => {
  await menuOf(reader, page);
  await reader.page.locator(`#${page} .dep-switch`).click();
};

/** Which of the two drawings of a module are shown: the modules, in detail. */
const drawings = (reader: ReturnType<typeof use>, module: string): Promise<boolean[]> => Promise.all(['.dep-plain', '.dep-detailed'].map((part) => reader.page.locator(`#module-${module} ${part}`).isVisible()));

test('the switch of a module shows its drawing in detail, on every module, and it is remembered', async () => {
  await use().open('module-boards');
  assert.deepEqual(await drawings(use(), 'boards'), [true, false]);
  await switched(use(), 'module-boards');
  assert.deepEqual(await drawings(use(), 'boards'), [false, true]);
  // What it joins is lit as on any drawing.
  await use().page.locator('#module-boards svg.dep-detail [data-dep="op-CreateBoard"]').hover();
  assert.ok((await use().page.locator('#module-boards svg.dep-detail .dep-wire.lit').count()) > 0);
  await use().go('module-members');
  assert.deepEqual(await drawings(use(), 'members'), [false, true]);
  await use().page.reload();
  await use().page.waitForSelector('html.js');
  assert.deepEqual(await drawings(use(), 'members'), [false, true]);
  await switched(use(), 'module-members');
  await use().go('module-boards');
  assert.deepEqual(await drawings(use(), 'boards'), [true, false]);
});

test('with no script, the switch shows the drawing in detail all the same', async () => {
  await bare().open('module-boards');
  assert.deepEqual(await drawings(bare(), 'boards'), [true, false]);
  await switched(bare(), 'module-boards');
  assert.deepEqual(await drawings(bare(), 'boards'), [false, true]);
});

/** What a drawing shows now: its size, where every wire goes, and the rows and wires that are left. */
const shown = (reader: ReturnType<typeof use>, drawing: string): Promise<{ drawn: string; rows: string[]; wires: number }> =>
  reader.page.locator(drawing).evaluate((svg) => ({
    drawn: `${svg.getAttribute('viewBox')} ${[...svg.querySelectorAll('.wire, .tip')].map((one) => one.getAttribute('d')).join(' ')} ${[...svg.querySelectorAll('[transform]')].length}`,
    rows: [...svg.querySelectorAll('.dep-row:not(.gone)')].map((one) => (one as HTMLElement).dataset.dep ?? ''),
    wires: svg.querySelectorAll('.dep-wire:not(.gone)').length,
  }));

test('a kind that is not ticked is hidden with what it alone joins, the rest is placed again, and ticked again the drawing is as it was written', async () => {
  const detail = '#module-boards svg.dep-detail';
  await use().open('module-boards');
  await use().page.evaluate(() => localStorage.setItem('opspicy.detailed', 'true'));
  await use().page.reload();
  await use().page.waitForSelector('html.js');
  const kinds = use().page.locator('#module-boards .dep-kinds');
  // A box for each part the drawing has, and no other; each says how many citizens it is.
  const before = await shown(use(), detail);
  // They are in the menu of the heading, under its switch, and take no room until it is opened.
  assert.equal(await kinds.isVisible(), false);
  await menuOf(use(), 'module-boards');
  assert.match(await kinds.innerText(), /^Show\s*State\s*\d+/i);
  assert.ok(before.rows.some((one) => one.startsWith('state-')));
  await kinds.locator('input[value=state]').uncheck();
  const without = await shown(use(), detail);
  assert.deepEqual(without.rows.filter((one) => one.startsWith('state-')), []);
  assert.ok(without.wires < before.wires);
  assert.ok(Number(without.drawn.split(' ')[3]) < Number(before.drawn.split(' ')[3]), 'the drawing is shorter');
  // A wire that is left ends at two rows that are shown.
  assert.equal(await use().page.locator(detail).evaluate((svg) => [...svg.querySelectorAll('.dep-wire:not(.gone)')].every((wire) => ['from', 'to'].every((end) => svg.querySelector(`.dep-row:not(.gone)[data-dep="${(wire as HTMLElement).dataset[end]}"]`)))), true);
  // The choice is that of every drawing, and is remembered.
  await use().go('dependency-analysis');
  assert.equal(await use().page.locator('#dependency-analysis .dep-menu .dep-switch + .dep-kinds input[value=state]').isChecked(), false);
  assert.equal(await use().page.locator('#dependency-analysis svg.dep-detail .dep-partition[data-kind=state]:not(.gone)').count(), 0);
  await use().page.reload();
  await use().page.waitForSelector('html.js');
  assert.equal(await use().page.locator('#dependency-analysis .dep-menu .dep-switch + .dep-kinds input[value=state]').isChecked(), false);
  await use().go('module-boards');
  await menuOf(use(), 'module-boards');
  await kinds.locator('input[value=state]').check();
  // A click beside the menu closes it.
  await use().page.locator('#module-boards h1').click();
  assert.equal(await kinds.isVisible(), false);
  assert.deepEqual(await shown(use(), detail), before);
  await use().page.evaluate(() => localStorage.removeItem('opspicy.detailed'));
});

test('the page of all the modules has the switch too, and with no script no drawing has a box to tick', async () => {
  await bare().open('dependency-analysis');
  assert.equal(await bare().page.locator('.dep-kinds').count(), 0);
  // The drawing by name has no switch: with no script it has no menu, which would hold nothing.
  assert.equal(await bare().page.locator('#dependency-analysis .dep-menu').count(), 1);
  assert.equal(await bare().page.locator('#dependency-analysis svg.dep-detail').isVisible(), false);
  await switched(bare(), 'dependency-analysis');
  assert.equal(await bare().page.locator('#dependency-analysis svg.dep-detail').isVisible(), true);
});

test('the ⇄ of a row says where its citizen is used and what it uses, each name leads there, and its own ⇄ tells its uses in turn', async () => {
  await use().open('module-boards');
  await use().page.locator('#predicate-ownsBoard .rb.us').click();
  const dialog = use().page.locator('#usage');
  assert.equal(await dialog.evaluate((one) => (one as HTMLDialogElement).open), true);
  assert.equal(await dialog.locator('h2 a').innerText(), 'ownsBoard');
  assert.match(await dialog.locator('section').first().innerText(), /^Used by \d+/);
  const first = dialog.locator('section li').first();
  const name = await first.locator('a').first().innerText();
  await first.locator('button[data-usage]').click();
  assert.equal(await dialog.locator('h2 a').innerText(), name);
  // What uses the one is used by it, told from the other end.
  assert.ok((await dialog.locator('section').nth(1).locator('li a').allInnerTexts()).some((one) => one.startsWith('ownsBoard')));
  const href = await dialog.locator('h2 a').getAttribute('href');
  await dialog.locator('h2 a').click();
  assert.equal(await dialog.evaluate((one) => (one as HTMLDialogElement).open), false);
  await use().page.waitForFunction((hash) => location.hash === hash, href);
});

test('with no script, no row has a ⇄', async () => {
  await bare().open('module-boards');
  assert.equal(await bare().page.locator('.rb.us').count(), 0);
});
