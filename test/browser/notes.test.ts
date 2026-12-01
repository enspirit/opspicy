// Notes, taken while reading: where they are written, what they belong to, what the browser keeps of them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { NAME, documentFile } from './suite.ts';

const use = useReader(documentFile());

const KEY = `opspicy.notes:${NAME}`;
const CLAUSE = 'clause-CreateBoard-ReqPre-2';
const CASE = 'case-CreateBoard-counterexamples-1';

interface Kept {
  kind: string;
  text: string;
  item?: { ref: string; kind: string };
}
const kept = async (): Promise<Record<string, Kept>> => JSON.parse((await use().stored(KEY)) ?? '{}');
const count = (): Promise<string> => use().page.locator('#note-count').innerText();

/** The note of an anchor, in the page shown. */
const box = (ref: string) => use().page.locator(`.note[data-ref="${ref}"]:visible`);

/** Writes a note on the row of a page, from its ✎, and says what kind it is. */
async function noteOnRow(row: string, text: string, kind = 'comment', about = row): Promise<void> {
  await use().page.locator(`#${row} .rb.nt`).click();
  assert.equal(await use().page.evaluate(() => document.activeElement?.tagName), 'TEXTAREA');
  await use().page.keyboard.type(text);
  await box(about).locator('select').selectOption(kind);
}

test('the ✎ of a clause writes a note under it, kept as it is typed, and the sidebar counts it', async () => {
  await use().open('op-CreateBoard');
  assert.equal(await count(), '');
  await noteOnRow(CLAUSE, 'Why only blank?', 'question');
  assert.equal(await box(CLAUSE).locator('textarea').inputValue(), 'Why only blank?');
  assert.deepEqual(Object.keys(await kept()), [CLAUSE]);
  assert.deepEqual([(await kept())[CLAUSE]!.kind, (await kept())[CLAUSE]!.text], ['question', 'Why only blank?']);
  assert.equal(await count(), '1');
});

test('"n" writes a note on the page', async () => {
  await use().open('op-CreateBoard');
  await use().press('n');
  assert.equal(await use().page.evaluate(() => document.activeElement?.closest('.note')?.getAttribute('data-ref')), 'op-CreateBoard');
  await use().page.keyboard.type('Who may call it?');
  assert.equal((await kept())['op-CreateBoard']!.text, 'Who may call it?');
  assert.equal(await use().page.locator('#op-CreateBoard > .pagenote').count(), 1);
});

test('a note on a row of a listing belongs to the citizen, and one on a row of the tests, to the case', async () => {
  await use().open('types');
  await noteOnRow('types-type-Board', 'Say what shared is.', 'comment', 'type-Board');
  await use().go('runs-CreateBoard');
  await use().page.locator(`#runs-CreateBoard tr[data-case="${CASE}"] .rb.nt`).click();
  await use().page.keyboard.type('Is 400 right?');
  assert.deepEqual(Object.keys(await kept()).sort(), [CASE, 'type-Board']);
  assert.equal((await kept())['type-Board']!.item!.kind, 'type');
  // They are shown wherever their item is: at home, and on the page of the operation.
  await use().go('module-boards');
  assert.equal(await box('type-Board').locator('textarea').inputValue(), 'Say what shared is.');
  await use().go('op-CreateBoard');
  assert.equal(await box(CASE).locator('textarea').inputValue(), 'Is 400 right?');
  assert.equal(await count(), '2');
});

test('a note taken on a listing is under the row of its item at once, on a page that was shown before it was taken', async () => {
  await use().open('module-boards');
  assert.equal(await use().page.locator('#module-boards .note').count(), 0);
  await use().go('types');
  await noteOnRow('types-type-Board', 'Say what shared is.', 'question', 'type-Board');
  await use().go('module-boards');
  assert.equal(await box('type-Board').locator('textarea').inputValue(), 'Say what shared is.');
  assert.equal(await box('type-Board').locator('select').inputValue(), 'question');
  assert.equal(await use().page.locator('#type-Board .rb.nt.on').count(), 1);
  // And one edited there is the same note on the listing, which shows it once.
  await box('type-Board').locator('textarea').fill('Say what shared is, and to whom.');
  await use().go('types');
  assert.equal(await use().page.locator('#types .note[data-ref="type-Board"]').count(), 1);
  assert.equal(await box('type-Board').locator('textarea').inputValue(), 'Say what shared is, and to whom.');
});

test('the ✎ of a row says whether its note is open as a button that is pressed, and a note that is deleted gives the focus back to what opened it', async () => {
  await use().open('op-CreateBoard');
  const pencil = use().page.locator(`#${CLAUSE} .rb.nt`);
  const focused = (): Promise<string> => use().page.evaluate(() => `${document.activeElement?.closest('tr')?.id ?? ''} ${document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName}`);
  assert.equal(await pencil.getAttribute('aria-pressed'), 'false');
  await noteOnRow(CLAUSE, 'Why only blank?');
  assert.equal(await pencil.getAttribute('aria-pressed'), 'true');
  await use().page.reload();
  assert.equal(await pencil.getAttribute('aria-pressed'), 'true');
  assert.equal(await use().page.locator(`#${CASE} .rb.nt`).getAttribute('aria-pressed'), 'false');
  await box(CLAUSE).locator('[data-del]').click();
  assert.deepEqual([await pencil.getAttribute('aria-pressed'), await focused()], ['false', `${CLAUSE} rb nt`]);
  // Opened and closed with nothing written, the same.
  await pencil.click();
  assert.equal(await pencil.getAttribute('aria-pressed'), 'true');
  await pencil.click();
  assert.equal(await pencil.getAttribute('aria-pressed'), 'false');
  // The note of a page was opened from "Note" in the bar.
  await use().press('n');
  await use().page.keyboard.type('A note on the page.');
  await use().page.locator('#op-CreateBoard > .pagenote [data-del]').click();
  assert.equal(await focused(), ' pnote');
});

test('the notes are there after a reload: counted, and written under their rows', async () => {
  await use().open('op-CreateBoard');
  await noteOnRow(CLAUSE, 'Why only blank?');
  await use().press('Escape');
  await use().press('n');
  await use().page.keyboard.type('A note on the page.');
  await use().page.reload();
  assert.equal(await count(), '2');
  assert.equal(await box(CLAUSE).locator('textarea').inputValue(), 'Why only blank?');
  assert.equal(await use().page.locator('#op-CreateBoard > .pagenote textarea').inputValue(), 'A note on the page.');
  assert.equal(await use().page.locator(`#${CLAUSE} .rb.nt.on`).count(), 1);
});

test('nothing went wrong in the page', () => assert.deepEqual(use().errors, []));
