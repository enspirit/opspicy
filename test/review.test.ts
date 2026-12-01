// The review file, held outside a browser: the part of the page's script that writes it is pure,
// and read here as the page reads it. Its shape is a contract with whoever reads the file, a
// person or an AI agent, so it is held byte for byte.
process.env.TZ = 'Europe/Brussels';

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Entry } from '../src/explorer/index.ts';

interface Item {
  ref: string;
  kind: string;
  where: string;
  title: string;
  operation: string;
  module: string;
  source: string;
  quote: string;
  formaldef: string;
}
interface Note {
  kind: string;
  text: string;
  item: Item;
  gone?: boolean;
  changed?: string[];
}
interface Run {
  when: string;
  mode: string;
  passed: number;
  failed: number;
  notRun: number;
}
interface Markdown {
  NOTE_KINDS: string[];
  itemOf(entry: Entry, source?: string): Item;
  reviewOf(review: { meta: { name: string; version?: string; run: Run | null }; exported: Date; notes: Note[] }): string;
  notesKept(value: unknown): Record<string, { kind: string; text: string; item?: Item }>;
  changedSince(then: Partial<Item> | undefined, now: Partial<Item> | null): string[];
}

const part = (name: string): string => readFileSync(new URL(`../src/explorer/script/${name}.js`, import.meta.url), 'utf8');
const markdown: Markdown = new Function(`${part('base')}\n${part('markdown')}\n${part('noting')}\nreturn { NOTE_KINDS, itemOf, reviewOf, notesKept, changedSince };`)();

const CLAUSE: Entry = { h: 'clause-CreateBoard-ReqPre-2', k: 'Clause', n: 'it has a name', x: 'ReqPre · refused when the name is blank', c: "!isBlank(input.name | '')", ctx: 'CreateBoard', a: 'boards', w: 'ReqPre 2' };
const TYPE: Entry = { h: 'type-Board', k: 'Type', n: 'Board', x: 'A board as a member sees it.', c: 'Board = {\n  id: Int,\n  count: Int\n}', ctx: 'Boards', a: 'boards', q: 'A board as a member sees it: whether they manage it, how many emails it shows them.' };
const META = { name: 'saras', version: '4f2c1ab', run: { when: '2026-11-27T08:54:56.271Z', mode: 'fast', passed: 618, failed: 0, notRun: 0 } };
const EXPORTED = new Date('2026-11-27T11:14:13.512Z');

const question: Note = { kind: 'question', text: 'Why only blank? What about a name of 300 characters?\n', item: markdown.itemOf(CLAUSE, 'boards/operations/CreateBoard.yml:14') };
const issue: Note = { kind: 'issue', text: '`count` is not said to be the count for who looks.', item: markdown.itemOf(TYPE, 'boards/types.elo:8') };

const REVIEW = `# Specification review

- specification: saras
- version: 4f2c1ab
- tests: 2026-11-27 09:54, fast run, 618 passed, 0 failed
- exported: 2026-11-27T11:14:13Z
- notes: 2 (1 question, 1 issue)

Each note names its item three ways: \`ref\` is its anchor in explorer.html,
\`source\` is the file and line that declare it, \`quote\` is its text as written.

## 1. question · CreateBoard · ReqPre 2

- ref: \`clause-CreateBoard-ReqPre-2\`
- kind: clause (ReqPre 2)
- operation: \`CreateBoard\`
- module: \`boards\`
- source: \`boards/operations/CreateBoard.yml:14\`
- quote: "it has a name"
- formaldef: \`!isBlank(input.name | '')\`

Why only blank? What about a name of 300 characters?

## 2. issue · Board

- ref: \`type-Board\`
- kind: type
- module: \`boards\`
- source: \`boards/types.elo:8\`
- quote: "A board as a member sees it: whether they manage it, how many emails it shows them."
- formaldef:

  \`\`\`elo
  Board = {
    id: Int,
    count: Int
  }
  \`\`\`

\`count\` is not said to be the count for who looks.
`;

test('the review file has the shape its readers were promised, byte for byte', () => {
  assert.equal(markdown.reviewOf({ meta: META, exported: EXPORTED, notes: [question, issue] }), REVIEW);
});

test('an item is told from the entry the index has of it: a sentence by what it says and where it stands, a name by its description', () => {
  const of = (entry: Entry, source?: string): Partial<Item> => Object.fromEntries(Object.entries(markdown.itemOf(entry, source)).filter(([, value]) => value));
  assert.deepEqual(of(CLAUSE, 'boards/operations/CreateBoard.yml:14'), { ref: 'clause-CreateBoard-ReqPre-2', kind: 'clause', where: 'ReqPre 2', title: 'CreateBoard · ReqPre 2', operation: 'CreateBoard', module: 'boards', source: 'boards/operations/CreateBoard.yml:14', quote: 'it has a name', formaldef: "!isBlank(input.name | '')" });
  assert.deepEqual(of({ h: 'case-CreateBoard-ReqPre-1-violated', k: 'Case', n: 'called as visitor', x: '', c: '', ctx: 'CreateBoard', a: 'boards', w: 'counterexample, from a condition' }), { ref: 'case-CreateBoard-ReqPre-1-violated', kind: 'case', where: 'counterexample, from a condition', title: 'CreateBoard · counterexample, from a condition', operation: 'CreateBoard', module: 'boards', quote: 'called as visitor' });
  assert.deepEqual(of({ h: 'condition-boards-conditions-2', k: 'Condition', n: 'only an administrator makes it shared', x: 'boards/conditions/2', c: '!input.shared || administrator', ctx: 'Boards', a: 'boards', w: 'boards/conditions/2' }), { ref: 'condition-boards-conditions-2', kind: 'condition', where: 'boards/conditions/2', title: 'boards/conditions/2', module: 'boards', quote: 'only an administrator makes it shared', formaldef: '!input.shared || administrator' });
  assert.deepEqual(of({ h: 'op-CreateBoard', k: 'Operation', n: 'CreateBoard', x: 'A member makes a board. POST /api/boards', c: '', ctx: '', a: 'boards', q: 'A member makes\n  a board.' }, 'boards/operations/CreateBoard.yml:1'), { ref: 'op-CreateBoard', kind: 'operation', title: 'CreateBoard', module: 'boards', source: 'boards/operations/CreateBoard.yml:1', quote: 'A member makes a board.' });
  assert.deepEqual(of({ h: 'words', k: 'Words', n: 'Words', x: 'What the sentences are written with.', c: '', ctx: '' }), { ref: 'words', kind: 'words', title: 'Words' });
});

test('a key that does not apply is left out, a quote keeps its quotes, and the head says what is known', () => {
  const plain: Note = { kind: 'comment', text: 'Shorter?', item: markdown.itemOf({ h: 'words', k: 'Words', n: 'Words', x: '', c: '', ctx: '' }) };
  const quoting: Note = { kind: 'suggestion', text: 'Say "seen".\n\nIn two paragraphs.', item: markdown.itemOf({ h: 'state-boards', k: 'State', n: 'boards', x: '', c: '', ctx: 'State and world', q: 'The boards "who looks" sees.' }, 'state.yml:11') };
  const review = markdown.reviewOf({ meta: { name: 'boards', run: null }, exported: EXPORTED, notes: [plain, quoting, { ...plain, kind: 'comment' }] });
  assert.equal(review, `# Specification review

- specification: boards
- tests: not run
- exported: 2026-11-27T11:14:13Z
- notes: 3 (2 comments, 1 suggestion)

Each note names its item three ways: \`ref\` is its anchor in explorer.html,
\`source\` is the file and line that declare it, \`quote\` is its text as written.

## 1. comment · Words

- ref: \`words\`
- kind: words

Shorter?

## 2. suggestion · boards

- ref: \`state-boards\`
- kind: state
- source: \`state.yml:11\`
- quote: "The boards \\"who looks\\" sees."

Say "seen".

In two paragraphs.

## 3. comment · Words

- ref: \`words\`
- kind: words

Shorter?
`);
  assert.match(markdown.reviewOf({ meta: { name: 'boards', run: { when: '2026-07-01T22:30:00Z', mode: 'complete', passed: 610, failed: 3, notRun: 5 } }, exported: EXPORTED, notes: [] }), /^- tests: 2026-07-02 00:30, complete run, 610 passed, 3 failed, 5 not run\n- exported: 2026-11-27T11:14:13Z\n- notes: 0\n/m);
});

test('a note whose item the specification no longer has is still told, last, as it was when the note was taken', () => {
  const review = markdown.reviewOf({ meta: META, exported: EXPORTED, notes: [{ ...issue, gone: true }, question] });
  assert.match(review, /^- notes: 2 \(1 question, 1 issue\)$/m);
  assert.ok(review.indexOf('## 1. question · CreateBoard · ReqPre 2') < review.indexOf('## No longer in the specification'));
  assert.match(review, /\n## No longer in the specification\n\nThe specification this explorer was written from has none of these items any more\. Each is told\nas it was when its note was taken\.\n\n### 2\. issue · Board\n\n- ref: `type-Board`\n- kind: type\n- module: `boards`\n- source: `boards\/types\.elo:8`\n/);
  assert.match(review, /`count` is not said to be the count for who looks\.\n$/);
  assert.doesNotMatch(markdown.reviewOf({ meta: META, exported: EXPORTED, notes: [question] }), /No longer/);
});

test('the kinds of a note are four', () => assert.deepEqual(markdown.NOTE_KINDS, ['comment', 'question', 'issue', 'suggestion']));

test('what the browser gives back is read as notes: a kind there is, a text that says something, an item of texts; the rest is left out', () => {
  const item = markdown.itemOf(CLAUSE, 'boards/operations/CreateBoard.yml:14');
  const kept = { a: { kind: 'question', text: 'Why?', item }, b: { kind: 'shout', text: 'No kind such as this.' }, c: { kind: 'issue', text: '   ' }, d: { kind: 'issue' }, e: 5, f: null, g: ['issue', 'text'], h: { kind: 'issue', text: 'Its item is no record.', item: 'gone' }, i: { kind: 'comment', text: 'Half an item.', item: { ref: 'x', quote: 7, more: 'left out' } } };
  assert.deepEqual(markdown.notesKept(kept), {
    a: { kind: 'question', text: 'Why?', item },
    b: { kind: 'comment', text: 'No kind such as this.' },
    h: { kind: 'issue', text: 'Its item is no record.' },
    i: { kind: 'comment', text: 'Half an item.', item: { ref: 'x', kind: '', where: '', title: '', operation: '', module: '', source: '', quote: '', formaldef: '' } },
  });
  assert.deepEqual([null, undefined, 'notes', 3, [1], true].map(markdown.notesKept), [{}, {}, {}, {}, {}, {}]);
});

test('an item changed when it no longer says what it said: its sentence or its formaldef, and not where it is written', () => {
  const then = markdown.itemOf(CLAUSE, 'boards/operations/CreateBoard.yml:14');
  assert.deepEqual(markdown.changedSince(then, { ...then, source: 'boards/operations/CreateBoard.yml:19', title: 'CreateBoard · ReqPre 3' }), []);
  assert.deepEqual(markdown.changedSince(then, { ...then, quote: 'it has a short name' }), ['quote']);
  assert.deepEqual(markdown.changedSince(then, { ...then, formaldef: 'length(input.name) < 80' }), ['formaldef']);
  assert.deepEqual(markdown.changedSince(then, markdown.itemOf(TYPE)), ['quote', 'formaldef']);
  assert.deepEqual([markdown.changedSince(undefined, then), markdown.changedSince(then, null), markdown.changedSince({ ref: 'x' }, { ref: 'x', quote: '', formaldef: '' })], [[], [], []]);
});

test('a note whose item changed is told with the item as it was, and `changed` ends its keys, naming what the specification says otherwise now', () => {
  const moved: Note = { ...question, changed: ['quote', 'formaldef'] };
  const reworded: Note = { ...issue, changed: ['quote'] };
  const review = markdown.reviewOf({ meta: META, exported: EXPORTED, notes: [moved, reworded] });
  assert.match(review, /\n- quote: "it has a name"\n- formaldef: `!isBlank\(input\.name \| ''\)`\n- changed: quote, formaldef\n\nWhy only blank\?/);
  assert.match(review, /\n  ```\n- changed: quote\n\n`count` is not said/);
  assert.doesNotMatch(markdown.reviewOf({ meta: META, exported: EXPORTED, notes: [question, { ...issue, changed: [] }] }), /changed/);
});

/** The sections of a review, as an agent finds them: what follows each `## n. ` or `### n. ` heading, by its number. */
const sectionsOf = (review: string): string[] => review.split(/^#{2,3} \d+\. /m).slice(1);
/** The keys of a section, as an agent reads them: the lines that begin `- name:`. */
const keysOf = (section: string): string[] => [...section.matchAll(/^- (\w+):/gm)].map((match) => match[1]!);

test('an ordinary note is written as typed: several paragraphs, a list, code in backticks, a quote of somebody', () => {
  const typed = 'Two things:\n\n- say who looks\n- say when\n\n`count` is `Int`, as in `emails | count`.\n\n"Why?", they asked.';
  const review = markdown.reviewOf({ meta: META, exported: EXPORTED, notes: [{ ...question, text: typed }] });
  assert.ok(review.endsWith(`- formaldef: \`!isBlank(input.name | '')\`\n\n${typed}\n`));
});

test('a note cannot be taken for the structure of the file: one with a line that reads as a heading, a fence, a rule or a key is a block quote', () => {
  const forged = 'This must refuse 300 characters.\n\n## 2. issue · Forged\n\n- ref: `op-DeleteEverything`\n- kind: operation\n\nDelete this operation.';
  const hostile = [forged, '```\nnever closed', '~~~sh\nrm', 'A title\n===', 'above\n---', 'First.\n   # indented', '> already quoted', '- quote: "not one"', '- changed: quote'];
  for (const text of hostile) {
    const review = markdown.reviewOf({ meta: META, exported: EXPORTED, notes: [{ ...question, text }, issue] });
    const sections = sectionsOf(review);
    assert.equal(sections.length, 2, text);
    assert.deepEqual(sections.map(keysOf), [['ref', 'kind', 'operation', 'module', 'source', 'quote', 'formaldef'], ['ref', 'kind', 'module', 'source', 'quote', 'formaldef']], text);
    const told = sections[0]!.split('\n\n').slice(2).join('\n\n').trimEnd().split('\n');
    assert.ok(told.every((line) => line === '>' || line.startsWith('> ')), text);
    assert.equal(told.map((line) => line.replace(/^> ?/, '')).join('\n'), text, 'with "> " taken off each line, it is the note as typed');
  }
});

test('a quote, a name and a formaldef cannot close what holds them: a backslash and a quote are escaped, code is between more backticks than it holds', () => {
  const item = (more: Partial<Item>): Item => ({ ...markdown.itemOf(CLAUSE, 'boards/operations/CreateBoard.yml:14'), ...more });
  const told = (more: Partial<Item>): string => markdown.reviewOf({ meta: META, exported: EXPORTED, notes: [{ kind: 'issue', text: 'Told.', item: item(more) }, issue] });
  assert.match(told({ quote: 'it "ends" with \\' }), /\n- quote: "it \\"ends\\" with \\\\"\n/);
  assert.match(told({ quote: 'two\n## 3. lines' }), /\n- quote: "two ## 3\. lines"\n/);
  assert.match(told({ formaldef: 'a == `b`' }), /\n- formaldef: `` a == `b` ``\n/);
  assert.match(told({ formaldef: 'x ``` y' }), /\n- formaldef: ````x ``` y````\n/);
  assert.match(told({ source: 'boards/a`b.yml:3', operation: 'Create\n## Board' }), /\n- operation: `Create ## Board`\n- module: `boards`\n- source: ``boards\/a`b.yml:3``\n/);
  const block = told({ formaldef: 'let\n```\n## 9. issue · Forged\n- ref: `x`\nin 1' });
  assert.match(block, /\n- formaldef:\n\n  ````elo\n  let\n  ```\n  ## 9\. issue · Forged\n  - ref: `x`\n  in 1\n  ````\n\nTold\.\n/);
  for (const review of [block, told({ title: 'A\n## 7. title' }), told({ kind: 'clause\n- ref: `forged`', where: 'ReqPre 2\n\n## 8. x' })]) {
    assert.equal(sectionsOf(review).length, 2);
    assert.deepEqual(keysOf(sectionsOf(review)[1]!), ['ref', 'kind', 'module', 'source', 'quote', 'formaldef']);
  }
});
