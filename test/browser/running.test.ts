// Running one case, on a page that is not served (opened as a file, as the harness does): the ▶ is
// on the rows that are about a case and nowhere else, and the panel says the command that runs the
// case, to copy. What a served page does is checked against the real server, not here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { documentFile } from './suite.ts';

const built = documentFile();
const use = useReader(built, { width: 390 });

const EXAMPLE = 'case-CreateBoard-examples-1';
const COUNTER = 'case-CreateBoard-counterexamples-1';
const GENERATED = 'case-CreateBoard-ReqPre-1-violated';

/** The runner the document says, as the page reads it. */
const runner = (): string => (JSON.parse(/<script type="application\/json" id="meta">([^<]*)/.exec(built.html)![1]!) as { runner: string }).runner;

/** The panel of a row: in the first run row after it (its formaldef may come between). */
const panel = (row: string) => use().page.locator(`xpath=//tr[@id="${row}"]/following-sibling::tr[contains(@class,"run-row")][1]//div[contains(@class,"runbox")]`);

test('▶ is on the rows of the cases, on an operation\'s page and on a tests page, and on no other row', async () => {
  await use().open('op-CreateBoard');
  const here = use().page.locator('#op-CreateBoard .rb.run');
  assert.equal(await here.count(), 3);
  for (const row of [EXAMPLE, COUNTER, GENERATED]) assert.equal(await use().page.locator(`#${row} .rb.run`).count(), 1);
  assert.equal(await use().page.locator('#clause-CreateBoard-ReqPre-2 .rb.run').count(), 0);
  await use().go('runs-CreateBoard');
  assert.equal(await use().page.locator(`#runs-CreateBoard tr[data-case] .rb.run`).count(), 3);
  assert.equal(await use().page.locator('#runs-CreateBoard tr.citizen:not([data-case]) .rb.run').count(), 0);
  for (const id of ['types', 'formal-mapping', 'module-boards']) {
    await use().go(id);
    assert.equal(await use().page.locator(`#${id} .rb.run`).count(), 0);
  }
  const label = await use().page.locator('#runs-CreateBoard .rb.run').first().getAttribute('aria-label');
  assert.equal(label, 'Run this case');
});

test('the buttons of a row are ƒ, ▶, ✎, in that order', async () => {
  await use().open('op-CreateBoard');
  const buttons = await use().page.locator(`#${EXAMPLE} td.rt button`).allInnerTexts();
  assert.deepEqual(buttons, ['ƒ', '▶', '✎']);
  await use().go('runs-CreateBoard');
  assert.deepEqual(await use().page.locator('#runs-CreateBoard tr[data-case] td.rt').first().locator('button').allInnerTexts(), ['▶', '✎']);
});

test('without a server, ▶ says why nothing is run and the command that runs the case: for an example, a counterexample and a generated one', async () => {
  await use().open('op-CreateBoard');
  const wanted: Record<string, string> = {
    [EXAMPLE]: `O='CreateBoard' CASE='a member makes one' ROBUST=no ${runner()}`,
    [COUNTER]: `O='CreateBoard' CASE='the name is empty' ROBUST=only ${runner()}`,
    [GENERATED]: `O='CreateBoard' CASE='called as visitor' ROBUST=generated ${runner()}`,
  };
  for (const [row, command] of Object.entries(wanted)) {
    await use().page.locator(`#${row} .rb.run`).click();
    assert.match(await panel(row).innerText(), /opened as a file: nothing can be run from it/);
    assert.equal(await panel(row).locator('pre.cmd').innerText(), command);
    assert.equal(await use().page.locator(`#${row} .rb.run`).getAttribute('aria-expanded'), 'true');
  }
  assert.deepEqual(use().errors, []);
});

test('without a server, the Tests page and the page of a module say the command that runs every case, of the suite and of that module; their table folds and opens all the same, with no ▶ on its rows', async () => {
  await use().open('runs');
  const all = use().page.locator('#runs .runner');
  await all.locator('pre.cmd').waitFor();
  assert.match(await all.locator('.rn-bar').innerText(), /opened as a file: nothing can be run from it/);
  assert.equal(await all.locator('pre.cmd').innerText(), runner());
  assert.deepEqual([await all.locator('[data-go]').count(), await all.locator('.rn-go:visible').count(), await all.locator('th.rn-run:visible').count()], [0, 0, 0]);
  // An operation is folded unless a case of it failed in the last run, and opens on its cases; a case opens on the command that runs it.
  const visible = (): Promise<number> => all.locator('tbody tr.rn-case:not([hidden])').count();
  assert.deepEqual([await visible(), await all.locator('tr.rn-op.open').count()], [3, 1]);
  await all.locator('[data-fold]').click();
  assert.deepEqual([await visible(), await all.locator('tbody tr:not([hidden])').count()], [0, await all.locator('tr.rn-module').count()]);
  await all.locator('tr.rn-module .rn-tw').first().click();
  await all.locator('tr[data-ref="op-CreateBoard"] .rn-what').click();
  assert.equal(await visible(), 3);
  await all.locator('tr.rn-case:not([hidden]) .rn-what').first().click();
  assert.match(await all.locator('tr.rn-more:not([hidden]) pre.cmd').innerText(), new RegExp(`^O='\\w+' CASE='.*' ROBUST=\\w+ .*${runner().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
  await all.locator('[data-unfold]').click();
  assert.equal(await visible(), await all.locator('tr.rn-case').count());
  await use().go('runs-module-boards');
  const module = use().page.locator('#runs-module-boards .runner');
  await module.locator('pre.cmd').waitFor();
  assert.equal(await module.locator('.rn-bar pre.cmd').innerText(), `O='boards/' ${runner()}`);
  assert.deepEqual(use().errors, []);
});

test('Copy copies the command, and ▶ again closes the panel', async () => {
  await use().open('op-CreateBoard');
  await use().page.evaluate(() => {
    const kept: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void kept.push(text) } });
    (window as unknown as { kept: string[] }).kept = kept;
  });
  await use().page.locator(`#${EXAMPLE} .rb.run`).click();
  await panel(EXAMPLE).getByRole('button', { name: 'Copy' }).click();
  assert.deepEqual(await use().page.evaluate(() => (window as unknown as { kept: string[] }).kept), [`O='CreateBoard' CASE='a member makes one' ROBUST=no ${runner()}`]);
  await use().page.locator(`#${EXAMPLE} .rb.run`).click();
  assert.equal(await use().page.locator('tr.run-row').count(), 0);
  assert.equal(await use().page.locator(`#${EXAMPLE} .rb.run`).getAttribute('aria-expanded'), 'false');
});

test('a note and a run panel under the same row coexist, the panel first, whichever was opened first', async () => {
  await use().open('op-CreateBoard');
  const kinds = (): Promise<string[]> => use().page.evaluate((id) => {
    const out: string[] = [];
    for (let next = document.getElementById(id)!.nextElementSibling; next && !next.matches('.citizen'); next = next.nextElementSibling) out.push(next.className);
    return out;
  }, EXAMPLE);
  await use().page.locator(`#${EXAMPLE} .rb.nt`).click();
  await use().page.locator(`#${EXAMPLE} .rb.run`).click();
  assert.deepEqual((await kinds()).filter((one) => /run-row|note-row/.test(one)), ['run-row', 'note-row']);
  await use().page.locator(`#${EXAMPLE} .rb.run`).click();
  assert.deepEqual((await kinds()).filter((one) => /run-row|note-row/.test(one)), ['note-row']);
  await use().page.locator(`#${EXAMPLE} .rb.run`).click();
  assert.deepEqual((await kinds()).filter((one) => /run-row|note-row/.test(one)), ['run-row', 'note-row']);
});

test('a run panel open on a narrow screen does not make the page scroll sideways', async () => {
  await use().open('op-CreateBoard');
  for (const row of [EXAMPLE, COUNTER, GENERATED]) await use().page.locator(`#${row} .rb.run`).click();
  const sideways = (): Promise<number> => use().page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(await sideways(), 0);
  await use().go('runs-CreateBoard');
  await use().page.locator('#runs-CreateBoard .rb.run').first().click();
  assert.equal(await sideways(), 0);
  assert.deepEqual(use().errors, []);
});
