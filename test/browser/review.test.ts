// The Review page and the review file its notes make: its shape, the notes it lists, what edits and deletes it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReader } from './browser.ts';
import { NAME, VERSION, documentFile } from './suite.ts';

const use = useReader(documentFile());
const KEY = `opspicy.notes:${NAME}`;

/** Writes a note on a row (by its selector) from its ✎ (the text may run over several lines), and says what kind it is. */
async function note(page: string, row: string, text: string, kind: string): Promise<void> {
  await use().go(page);
  await use().page.locator(`${row} .rb.nt`).click();
  const box = use().page.locator('.note:visible').filter({ has: use().page.locator(':focus') });
  await box.locator('textarea').fill(text);
  await box.locator('select').selectOption(kind);
}

/** Three notes, on what a function, a clause and a case say: the formaldef of the first runs over two lines, that of the second over one, the third has none. */
async function takeNotes(): Promise<void> {
  await use().open();
  await note('module-boards', '#function-names', 'Why one per line?', 'suggestion');
  await note('op-CreateBoard', '#clause-CreateBoard-ReqPre-2', 'Why only blank?\nWhat about 300 characters?', 'question');
  await note('runs-CreateBoard', '#runs-CreateBoard tr[data-case="case-CreateBoard-counterexamples-1"]', 'Is 400 right here?', 'issue');
}

const review = (): Promise<string> => use().page.locator('#review-md').inputValue();
/** The review file, but for the two times that change from one run to another. */
const steady = (text: string): string => text.replace(/^- exported: .+$/m, '- exported: <now>').replace(/^- tests: \d{4}-\d\d-\d\d \d\d:\d\d,/m, '- tests: <when>,');

const EXPECTED = `# Specification review

- specification: ${NAME}
- version: ${VERSION}
- tests: <when>, complete run, 2 passed, 1 failed
- exported: <now>
- notes: 3 (1 question, 1 issue, 1 suggestion)

Each note names its item three ways: \`ref\` is its anchor in explorer.html,
\`source\` is the file and line that declare it, \`quote\` is its text as written.

## 1. suggestion · names

- ref: \`function-names\`
- kind: function
- module: \`boards\`
- source: \`boards/functions.yml:4\`
- quote: "The names of the boards, one per line."
- formaldef:

  \`\`\`elo
  map(boards, b ~> b.name)
    |> join('\\n')
  \`\`\`

Why one per line?

## 2. question · CreateBoard · ReqPre 2

- ref: \`clause-CreateBoard-ReqPre-2\`
- kind: clause (ReqPre 2)
- operation: \`CreateBoard\`
- module: \`boards\`
- source: \`boards/operations/CreateBoard.yml:9\`
- quote: "it has a name"
- formaldef: \`input.name != ''\`

Why only blank?
What about 300 characters?

## 3. issue · CreateBoard · counterexample 1

- ref: \`case-CreateBoard-counterexamples-1\`
- kind: case (counterexample 1)
- operation: \`CreateBoard\`
- module: \`boards\`
- source: \`boards/operations/CreateBoard.yml:23\`
- quote: "the name is empty"

Is 400 right here?
`;

test('the review file has the shape its readers were promised, with a formaldef of one line and one of several among the notes', async () => {
  await takeNotes();
  await use().go('review-comments');
  assert.equal(steady(await review()), EXPECTED);
});

test('the time of the export and the time of the run are the two things that change from one file to the next', async () => {
  await takeNotes();
  await use().go('review-comments');
  const text = await review();
  assert.match(text, /^- exported: \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/m);
  assert.match(text, /^- tests: 2026-11-27 08:30, complete run, 2 passed, 1 failed$/m);
});

test('a note whose item is gone from the specification is listed, and written under "No longer in the specification"', async () => {
  await use().open();
  const gone = { kind: 'comment', text: 'It was wrong anyway.', item: { ref: 'predicate-gone', kind: 'predicate', where: '', title: 'gone', operation: '', module: 'boards', source: 'boards/predicates.yml:9', quote: 'the board is not gone', formaldef: 'false' } };
  await use().page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [KEY, JSON.stringify({ 'predicate-gone': gone })]);
  await use().page.reload();
  await use().go('review-comments');
  const item = use().page.locator('#review-comments .review-item');
  assert.equal(await item.count(), 1);
  assert.match(await item.innerText(), /gone[\s\S]*no longer in the specification/i);
  const text = await review();
  assert.match(text, /\n## No longer in the specification\n/);
  assert.match(text, /### 1\. comment · gone\n\n- ref: `predicate-gone`\n- kind: predicate\n- module: `boards`\n- source: `boards\/predicates\.yml:9`\n- quote: "the board is not gone"\n/);
  assert.match(text, /It was wrong anyway\.\n$/);
});

test('a note keeps what its item was when it was taken: when the item at its anchor says something else, the review tells the item as it was, and says it changed', async () => {
  await use().open();
  // The note was taken when the second ReqPre was another sentence: a clause was since removed above it.
  const then = { ref: 'clause-CreateBoard-ReqPre-2', kind: 'clause', where: 'ReqPre 2', title: 'CreateBoard · ReqPre 2', operation: 'CreateBoard', module: 'boards', source: 'boards/operations/CreateBoard.yml:10', quote: 'the board is not archived', formaldef: '!archived(input.id)' };
  await use().page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [KEY, JSON.stringify({ [then.ref]: { kind: 'issue', text: 'An archived board', item: then } })]);
  await use().page.reload();
  await use().go('op-CreateBoard');
  await use().page.locator(`#op-CreateBoard .note[data-ref="${then.ref}"] textarea`).fill('An archived board is refused nowhere.');
  assert.deepEqual(JSON.parse((await use().stored(KEY))!)[then.ref].item, then, 'editing the note does not make it a note on what stands there now');
  await use().go('review-comments');
  const item = use().page.locator('#review-comments .review-item');
  assert.match(await item.innerText(), /CreateBoard · ReqPre 2\s*CHANGED SINCE THE NOTE WAS TAKEN[\s\S]*“the board is not archived”\s+The specification now says “it has a name” there\./i);
  assert.match(await review(), /\n## 1\. issue · CreateBoard · ReqPre 2\n\n- ref: `clause-CreateBoard-ReqPre-2`\n- kind: clause \(ReqPre 2\)\n- operation: `CreateBoard`\n- module: `boards`\n- source: `boards\/operations\/CreateBoard\.yml:10`\n- quote: "the board is not archived"\n- formaldef: `!archived\(input\.id\)`\n- changed: quote, formaldef\n\nAn archived board is refused nowhere\.\n$/);
  await item.getByRole('button', { name: 'The note is about what it says now' }).click();
  assert.equal(await item.locator('.tag').count(), 0);
  assert.match(await review(), /\n- source: `boards\/operations\/CreateBoard\.yml:9`\n- quote: "it has a name"\n- formaldef: `input\.name != ''`\n\nAn archived board is refused nowhere\.\n$/);
  assert.equal(JSON.parse((await use().stored(KEY))!)[then.ref].item.quote, 'it has a name');
});

test('a note edited on the Review page changes the file', async () => {
  await takeNotes();
  await use().go('review-comments');
  await use().page.locator('#review-comments .review-item textarea').first().fill('Why one per line, and not a list?');
  const text = await review();
  assert.match(text, /\nWhy one per line, and not a list\?\n/);
  assert.doesNotMatch(text, /\nWhy one per line\?\n/);
  assert.equal(JSON.parse((await use().stored(KEY))!)['function-names'].text, 'Why one per line, and not a list?');
});

test('a note deleted on the Review page is deleted everywhere', async () => {
  await takeNotes();
  await use().go('review-comments');
  await use().page.locator('#review-comments .review-item [data-del]').first().click();
  assert.equal(await use().page.locator('#review-comments .review-item').count(), 2);
  assert.doesNotMatch(await review(), /function-names/);
  assert.equal(await use().page.locator('#note-count').innerText(), '2');
  assert.deepEqual(Object.keys(JSON.parse((await use().stored(KEY))!)).sort(), ['case-CreateBoard-counterexamples-1', 'clause-CreateBoard-ReqPre-2']);
  await use().go('module-boards');
  assert.equal(await use().page.locator('#function-names .rb.nt.on').count(), 0);
  assert.equal(await use().page.locator('#module-boards .note').count(), 0);
});

test('the focus stays in the Review page when a note is deleted from it: on the note that takes its place, and on the title when none is left', async () => {
  await takeNotes();
  await use().go('review-comments');
  const focused = (): Promise<string> => use().page.evaluate(() => `${document.activeElement?.tagName} ${document.activeElement?.closest<HTMLElement>('.note')?.dataset.ref ?? ''}`);
  await use().page.locator('#review-comments .review-item [data-del]').first().click();
  assert.equal(await focused(), 'TEXTAREA clause-CreateBoard-ReqPre-2');
  await use().page.locator('#review-comments .review-item [data-del]').last().click();
  assert.equal(await focused(), 'TEXTAREA clause-CreateBoard-ReqPre-2');
  await use().page.locator('#review-comments .review-item [data-del]').click();
  assert.equal(await focused(), 'H1 ');
  await takeNotes();
  await use().go('review-comments');
  await use().page.locator('#clear-notes').click();
  await use().page.locator('#clear-notes').click();
  assert.equal(await focused(), 'H1 ');
});

test('"Delete every note" asks twice, and then there is no note left', async () => {
  await takeNotes();
  await use().go('review-comments');
  const button = use().page.locator('#clear-notes');
  await button.click();
  assert.equal(await button.innerText(), 'Delete every note: sure?');
  assert.equal(await use().page.locator('#review-comments .review-item').count(), 3);
  await button.click();
  assert.equal(await use().page.locator('#review-comments .review-item').count(), 0);
  assert.equal(await use().stored(KEY), '{}');
  assert.equal(await use().page.locator('#note-count').innerText(), '');
  assert.equal(await use().page.locator('#review-empty').isVisible(), true);
});

test('nothing of the connection reaches the review, nor what is kept of the notes: not its target, not its token, not its headers', async () => {
  await takeNotes();
  // A connection as a reader makes one, kept where the page keeps it: what is looked for below is really there.
  await use().page.click('.side button[data-conf]');
  await use().page.fill('#c-target', 'http://planted-target.example');
  await use().page.fill('#c-token', 'planted-token-4711');
  await use().page.fill('#c-headers', 'X-Planted-Header: planted-value-4712');
  await use().page.click('#conf button[value=save]');
  assert.equal(await use().stored(`opspicy.token:${NAME}`, 'sessionStorage'), '"planted-token-4711"');
  assert.match((await use().stored(`opspicy.headers:${NAME}`, 'sessionStorage'))!, /planted-value-4712/);
  await use().go('review-comments');
  await use().page.reload();
  assert.equal(await use().page.innerText('#conf-state'), 'planted-target.example');
  assert.match(await review(), /^- notes: 3 /m);
  assert.doesNotMatch(await review(), /planted/i);
  assert.doesNotMatch((await use().stored(KEY))!, /planted/i);
});

test('nothing went wrong in the page', () => assert.deepEqual(use().errors, []));
