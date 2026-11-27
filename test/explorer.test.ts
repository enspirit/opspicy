// The explorer: what the wiki of a suite says, joined to a run, and the document that shows it. Pure:
// a suite is built from what it says, and a run from what it decided; nothing is read from disk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentOf } from '../src/explorer/document.ts';
import { declarationOf } from '../src/explorer/wiki.ts';
import { specPagesOf } from '../src/explorer/pages.ts';
import { testPagesOf } from '../src/explorer/tests.ts';
import { wikiOf } from '../src/explorer/wiki.ts';
import { reportOf, parseReport } from '../src/report-file.ts';
import type { Exchange, Outcome } from '../src/running.ts';
import type { Ran } from '../src/report.ts';
import { modelOf, operationOf } from '../src/reading.ts';
import type { Suite } from '../src/suite.ts';

const model = modelOf({
  world: { actors: { member: { email: 'm@x.example', password: 'a-password' } }, token: 'planted-token' },
  state: { boards: 'GET /api/boards' },
}).model;

const { operation } = operationOf(
  'boards/operations/CreateBoard.yml',
  {
    operation: 'CreateBoard',
    agent: 'Member',
    entry: 'POST /api/boards',
    input: 'Board',
    output: 'Board',
    description: 'Makes a <board> for the member.',
    DomPre: [{ '(x) the name is not blank': "trim(input.name) != ''" }],
    ReqPost: [{ '(x) it is listed': 'true' }, { '(+) it is in the database': 'true' }],
    examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { name: 'x' }, then: 201 }],
    counterexamples: [{ when: 'the name is blank', for: 'the name is not blank', given: 'test/base, as member', input: { name: ' ' }, then: 400 }],
  },
  model,
);

const suite: Suite = { model, types: 'Board = { id: Int }', operations: [operation], problems: [] };

const wire: Exchange[] = [
  { who: 'member', doing: 'signs in', method: 'POST', path: '/api/auth/login', sent: { email: 'm@x.example', password: 'a-password' }, status: 200, body: { token: 'planted-token' } },
  { who: 'member', doing: 'calls', method: 'POST', path: '/api/boards', sent: { name: 'x' }, status: 201, body: { id: 5001 } },
];

const outcome = (kase: (typeof operation.cases)[number], findings: string[]): Outcome => ({ kase, findings, ms: 1200, wire });
const ran = (findings: string[]): Ran[] => [{ operation, outcomes: [outcome(operation.cases[0]!, []), outcome(operation.cases[1]!, findings)], gaps: [] }];
const facts = { when: '2026-11-27T07:30:00.000Z', narrowed: [], fast: false, stopped: false };

test('without a run, every case is not run, and the wiki says there is no run', () => {
  const wiki = wikiOf(suite, null);
  assert.equal(wiki.run, null);
  assert.equal(wiki.operations[0]!.result, 'notrun');
  assert.deepEqual(wiki.operations[0]!.cases.map((one) => one.result), ['notrun', 'notrun']);
});

test('a run joins each case of the specification to the one it reported, and an operation fails when one of its cases does', () => {
  const wiki = wikiOf(suite, reportOf(ran(['it is not listed']), facts));
  const [created, refused] = wiki.operations[0]!.cases;
  assert.equal(created!.result, 'passed');
  assert.equal(created!.ms, 1200);
  assert.equal(refused!.result, 'failed');
  assert.deepEqual(refused!.findings, ['it is not listed']);
  assert.equal(wiki.operations[0]!.result, 'failed');
  assert.deepEqual(wiki.run, { when: facts.when, narrowed: [], fast: false, stopped: false, ran: 2, failed: 1, notRun: 0 });
});

test('a counterexample is joined to its precondition, and a clause says how it is checked', () => {
  const [before, after] = wikiOf(suite, null).operations[0]!.clauses.filter((clause) => clause.kind === 'DomPre' || clause.kind === 'ReqPost');
  assert.equal(before!.how, 'checked');
  assert.equal(after!.how, 'checked');
  assert.equal(wikiOf(suite, null).operations[0]!.clauses.find((clause) => clause.says.includes('database'))!.how, 'complete');
  const page = specPagesOf(wikiOf(suite, null)).find((one: { id: string }) => one.id === 'op-CreateBoard')!.body;
  assert.match(page, /<th>Refused when<\/th>/);
  assert.match(page, /<td>the name is blank<\/td>/);
  assert.match(page, /<th>Counterexample<\/th>/);
});

test('a suite that cannot be read is said on the overview, and nothing hides the problem', () => {
  const wiki = wikiOf({ ...suite, problems: ['boards/operations/Broken.yml: "entry" is missing'] }, null);
  const home = specPagesOf(wiki).find((one) => one.id === 'home')!.body;
  assert.match(home, /The specification cannot be read/);
  assert.match(home, /Broken\.yml: &quot;entry&quot; is missing/);
});

test('the document escapes what the suite says, and has one section per page, the overview first', () => {
  const html = documentOf(wikiOf(suite, reportOf(ran(['<script>x</script>']), facts)), 'body{}');
  assert.match(html, /Makes a &lt;board&gt; for the member\./);
  assert.doesNotMatch(html, /Makes a <board>/);
  assert.doesNotMatch(html, /<script>x<\/script>/);
  assert.match(html, /<section class="page" id="home"/);
  assert.match(html, /<section class="page" id="op-CreateBoard"/);
  assert.match(html, /<section class="page" id="tests"/);
  assert.match(html, /<section class="page" id="test-CreateBoard"/);
});

test('the world is shown by its names only: a value of it can be a secret', () => {
  const html = documentOf(wikiOf(suite, null), '');
  assert.match(html, /<span class="mono">member<\/span>/);
  assert.doesNotMatch(html, /planted-token|a-password|m@x\.example/);
});

test('the search index is embedded without a sequence that could close its script', () => {
  const html = documentOf(wikiOf(suite, null), '');
  const index = html.slice(html.indexOf('id="index">') + 'id="index">'.length, html.indexOf('</script>', html.indexOf('id="index">')));
  assert.doesNotMatch(index, /</);
  assert.deepEqual(JSON.parse(index).find((hit: { t: string }) => hit.t === 'CreateBoard'), { t: 'CreateBoard', h: '#op-CreateBoard', k: 'Operation' });
});

test('the specification says nothing of a run, and the tests say what happened', () => {
  const wiki = wikiOf(suite, reportOf(ran(['it is not listed']), facts));
  const spec = specPagesOf(wiki).map((page) => page.body).join('');
  assert.doesNotMatch(spec, /passed|failed|not run/);
  const tests = testPagesOf(wiki).map((page) => page.body).join('');
  assert.match(tests, /it is not listed/);
  assert.match(tests, /1 case passed, 1 failed/);
});

test('a formaldef is folded by default, and is opened by the toggle on the heading of its group of clauses', () => {
  const page = specPagesOf(wikiOf(suite, null)).find((one) => one.id === 'op-CreateBoard')!.body;
  assert.match(page, /<div class="clause-formaldef"><pre class="elo">/);
  assert.match(page, /<h3 class="group"><span>DomPre <button type="button" class="fd-toggle" aria-expanded="false"[^>]*>formaldef<\/button><\/span><span class="m s">Before the call, of the domain<\/span><\/h3>/);
  assert.doesNotMatch(page, /<summary>formaldef<\/summary>/);
  assert.doesNotMatch(page, /<th>Clause<\/th>/);
});



test('Elo is highlighted in the pages, the spans being of the classes the style has', () => {
  const page = specPagesOf(wikiOf(suite, null)).find((one) => one.id === 'op-CreateBoard')!.body;
  assert.match(page, /<span class="e-fn">trim<\/span>\(input<span class="e-member">\.name<\/span>\)/);
  assert.match(page, /<span class="e-string">&#39;&#39;<\/span>/);
});

test('a report is read only when it is one of opspicy', () => {
  assert.equal(parseReport('{"format":"something else"}'), null);
  assert.equal(parseReport('not json'), null);
  assert.equal(parseReport(JSON.stringify(reportOf(ran([]), facts)))?.operations[0]?.name, 'CreateBoard');
});

test('a type is declared with the comment above it, and its indented continuation lines', () => {
  const types = '# A board.\nBoard = {\n  id: Int,\n  name: String\n}\nBoards = [Board]\n';
  assert.equal(declarationOf(types, 'Board'), '# A board.\nBoard = {\n  id: Int,\n  name: String\n}');
  assert.equal(declarationOf(types, 'Boards'), 'Boards = [Board]');
  assert.equal(declarationOf(types, 'Board2'), undefined);
});

test('the input and the output are side by side, their declarations highlighted as Elo', () => {
  const page = specPagesOf(wikiOf(suite, null)).find((one) => one.id === 'op-CreateBoard')!.body;
  assert.match(page, /<div class="io"><section aria-label="Input"><pre class="elo">[\s\S]*<span class="e-type">Int<\/span>[\s\S]*<span class="arrow" aria-hidden="true">→<\/span><section aria-label="Output">/);
});
