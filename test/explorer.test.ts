// The explorer: what the wiki of a suite says, joined to a run, and the document that shows it. Pure:
// a suite is built from what it says, and a run from what it decided; nothing is read from disk.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callsOf, requestOf } from '../src/explorer/calls.ts';
import { documentOf } from '../src/explorer/document.ts';
import type { Entry } from '../src/explorer/index.ts';
import { citizens, markdown } from '../src/explorer/html.ts';
import { indexOf } from '../src/explorer/index.ts';
import type { Page } from '../src/explorer/operation.ts';
import { specPagesOf } from '../src/explorer/pages.ts';
import { testPagesOf } from '../src/explorer/tests.ts';
import { wikiOf } from '../src/explorer/wiki.ts';
import { modelOf } from '../src/modelling.ts';
import { reportOf } from '../src/report-file.ts';
import type { Exchange, Outcome } from '../src/running.ts';
import type { Ran } from '../src/report.ts';
import { operationOf } from '../src/reading.ts';
import type { Suite } from '../src/suite.ts';
import { AGENTS, BACKGROUNDS, actor, state, word } from './said.ts';

const TYPES = '# A board, as a <member> sees it.\nBoard = { id: Int }';
const { model, problems: inModel } = modelOf({
  agents: { agents: AGENTS },
  backgrounds: { backgrounds: BACKGROUNDS },
  system: { modules: [{ name: 'shared', description: 'What every module says.' }, { name: 'boards', description: 'The boards: named `views` of emails.' }, { name: 'members', description: 'Words, and nothing else.' }] },
  world: { actors: [actor('member', 'Member', { email: 'm@x.example', password: 'a-password' }), actor('visitor', 'Visitor', null)], token: 'planted-token' },
  words: [
    { module: 'shared', state: [{ ...state('boards', 'GET /api/boards', { item: 'board(id)' }), db: { table: 'boards', attributes: ['name'] } }], conditions: [{ description: 'the requester is signed in', formaldef: 'boards != null', violated: 'as visitor -> 401 auth.signedOut' }] },
    { module: 'boards', predicates: [word('seesBoard(id)', 'any(boards, b ~> b.id == id)')], types: TYPES },
    { module: 'members', functions: [word('members', 'boards')] },
  ],
});

const { operation, problems: inOperation } = operationOf(
  'boards/operations/CreateBoard.yml',
  {
    name: 'CreateBoard',
    agent: 'Member',
    entry: 'POST /api/boards',
    input: 'Board',
    output: 'Board',
    description: 'Makes a <board> for the member.',
    DomPre: [{ description: 'the name is not blank', formaldef: "trim(input.name) != ''" }],
    ReqPre: ['(x) the requester is signed in'],
    ReqPost: [{ description: 'it is listed', formaldef: 'true' }, { description: 'it is in the database', formaldef: 'db.boards != null' }],
    ReqTrig: ['when a member asks'],
    examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { name: 'x' }, then: 201, and: [{ description: 'it is theirs', formaldef: 'output.id > 0' }] }],
    counterexamples: [{ when: 'the name is blank', for: 'the name is not blank', given: 'test/base, as member', input: { name: ' ' }, then: '400 boards.nameRequired' }],
  },
  model,
);

const suite: Suite = { model, types: TYPES, operations: [operation], scenarios: [], problems: [] };

const wire: Exchange[] = [
  { who: 'member', doing: 'signs in', method: 'POST', path: '/api/auth/login', sent: { email: 'm@x.example', password: 'a-password' }, status: 200, body: { token: 'planted-token' } },
  { who: 'member', doing: 'calls', method: 'POST', path: '/api/boards', sent: { name: 'x' }, status: 201, body: { id: 5001 } },
];

const outcome = (kase: (typeof operation.cases)[number], findings: string[]): Outcome => ({ kase, findings, kept: findings, ms: 1200, wire });
const ran = (findings: string[]): Ran[] => [{ operation, outcomes: [outcome(operation.cases[0]!, []), outcome(operation.cases[1]!, findings)], gaps: [] }];
const facts = { when: '2026-11-27T07:30:00.000Z', narrowed: [], fast: false, stopped: false };
const BARE = { css: '', script: '' };
const ABOUT = { name: 'boards', version: '4f2c1ab', generated: '2026-11-27T11:14:13.000Z', runner: 'opspicy .' };
const page = (id: string): string => specPagesOf(wikiOf(suite, null)).find((one) => one.id === id)!.body;

test('the suite the explorer is shown on reads', () => assert.deepEqual([inModel, inOperation], [[], []]));

test('without a run, every case is not run, and the wiki says there is no run', () => {
  const wiki = wikiOf(suite, null);
  assert.equal(wiki.run, null);
  assert.equal(wiki.operations[0]!.result, 'notrun');
  assert.deepEqual(wiki.operations[0]!.cases.map((one) => [one.description, one.generated, one.result]), [['a member makes one', false, 'notrun'], ['the name is blank', false, 'notrun'], ['called as visitor', true, 'notrun']]);
});

test('a run joins each case of the specification to the one it reported, and an operation fails when one of its cases does', () => {
  const wiki = wikiOf(suite, reportOf(ran(['it is not listed']), facts));
  const [created, refused] = wiki.operations[0]!.cases;
  assert.deepEqual([created!.result, created!.ms], ['passed', 1200]);
  assert.deepEqual([refused!.result, refused!.findings], ['failed', ['it is not listed']]);
  assert.equal(wiki.operations[0]!.result, 'failed');
  assert.deepEqual(wiki.run, { when: facts.when, narrowed: [], fast: false, stopped: false, ran: 2, failed: 1, notRun: 1 });
});

test('every citizen is shown the same way: its name, its description, and its formaldef in a row of its own, folded', () => {
  const html = citizens('Predicates', [{ id: 'predicate-a', name: 'a', description: 'What a is.', formaldef: '<pre>true</pre>', more: ['x'] }, { name: 'b', description: 'What b is.' }], { columns: ['Name', '', 'More'] });
  assert.match(html, /<section class="citizens"><h2 class="group"><span>Predicates <button type="button" class="fd-toggle" aria-expanded="false"[^>]*>formaldef<\/button><\/span><span class="m s">2 entries<\/span><\/h2>/);
  assert.match(html, /<thead><tr><th>Name<\/th><th><\/th><th>More<\/th><\/tr><\/thead>/);
  assert.match(html, /<tr id="predicate-a" class="citizen"[^>]*><td>a<\/td><td>What a is\.<\/td><td>x<\/td><\/tr><tr class="formal-row"><td colspan="3"><div class="formaldef"><pre>true<\/pre><\/div><\/td><\/tr>/);
  assert.match(html, /<tr class="citizen"[^>]*><td>b<\/td><td>What b is\.<\/td><\/tr><\/tbody>/);
  assert.equal(citizens('Functions', []), '<h2>Functions</h2><p class="sub">None.</p>');
  assert.doesNotMatch(citizens('Agents', [{ name: 'a', description: 'x' }]), /fd-toggle/);
});

test('a counterexample for the type of the input says it refuses what is not one, and links to the type', () => {
  const typed = operationOf('boards/operations/CreateBoard.yml', { name: 'CreateBoard', agent: 'Member', entry: 'POST /api/boards', input: 'Board', description: 'Makes a board.', examples: [{ when: 'made', given: 'test/base, as member', input: { name: 'x' }, then: 201 }], counterexamples: [{ when: 'the name is a number', for: 'Board', given: 'test/base, as member', input: { name: 3 }, then: '400 boards.nameRequired' }] }, model);
  assert.deepEqual(typed.problems, []);
  const body = specPagesOf(wikiOf({ ...suite, operations: [typed.operation] }, null)).find((one) => one.id === 'op-CreateBoard')!.body;
  assert.match(body, /<td>what is not <a href="#type-Board">Board<\/a><\/td>/);
});

test('each file at the root is the home of one section, which its description leads, before how opspicy reads it; the system names the explorer', () => {
  const descriptions = { system: 'Shared *expenses*.\n\nIt keeps expenses.\n\n- one\n  more\n- [two](#op-CreateBoard)', agents: 'Members of a group.', world: 'Ann and Bob.', backgrounds: 'A seed.' };
  const told = { ...suite, model: { ...suite.model, system: { name: 'Splitter', source: 'system.yml:1' }, descriptions } };
  const html = documentOf(wikiOf(told, null), BARE, ABOUT);
  assert.match(html, /<a class="brand" href="#home"><i aria-hidden="true"><\/i>Splitter<\/a>/);
  assert.match(html, /<title>Splitter · specification<\/title>/);
  const pages = specPagesOf(wikiOf(told, null));
  const at = (id: string): Page => pages.find((one) => one.id === id)!;
  // Its first paragraph leads; the rest follows; then how opspicy reads the page.
  assert.match(at('home').body, /^<p class="crumb">.*?<\/p><h1>Splitter<\/h1>\s*<p class="lead">Shared <em>expenses<\/em>\.<\/p><div class="prose"><p>It keeps expenses\.<\/p><ul><li>one more<\/li><li><a href="#op-CreateBoard">two<\/a><\/li><\/ul><\/div><p class="sub how">What each operation of the system promises/);
  // The modules are listed as the system lists them, each by what it says of itself.
  assert.match(at('home').body, /<h2 class="group"><span>Modules<\/span>[\s\S]*?<\/h2><div class="scroll">/);
  assert.deepEqual([...at('home').body.matchAll(/<tr id="home-(module-[^"]*)"/g)].map((match) => match[1]), ['module-shared', 'module-boards', 'module-members']);
  const homes: [string, string, RegExp][] = [
    ['agents', 'agents.yml', /<h1>Agents<\/h1>\s*<p class="lead">Members of a group\.<\/p><p class="sub how">Who performs the operations/],
    ['world', 'world.yml', /<h1>World<\/h1>\s*<p class="lead">Ann and Bob\.<\/p><p class="sub how">What the runner knows/],
    ['backgrounds', 'backgrounds.yml', /<h1>Backgrounds<\/h1>\s*<p class="lead">A seed\.<\/p><p class="sub how">Where a case starts/],
  ];
  for (const [id, source, body] of homes) {
    assert.match(at(id).body, body, id);
    assert.equal(at(id).source, source, id);
  }
  // The indexes are views over the modules: they say nothing of their own, whatever the files say.
  for (const id of ['states', 'formal-mapping', 'types']) assert.doesNotMatch(at(id).body, /class="prose|class="sub how"/, id);
  // Saying nothing of its system, a specification is shown as opspicy reads it.
  assert.match(page('home'), /^<p class="crumb">.*?<\/p><h1>Specification<\/h1>\s*<p class="lead">What each operation of the system promises/);
  assert.match(page('agents'), /^<p class="crumb">.*?<\/p><h1>Agents<\/h1>\s*<p class="lead">Who performs the operations/);
});

test('the types are indexed by what is written of them: what a state tells or an item of it, what an operation exchanges, other data', () => {
  const types = '# A board.\nBoard = { id: Int }\n# The boards.\nBoards = [Board]\n# A name.\nNamed = { name: String }\n# A number.\nCount = Int';
  const { model: typed } = modelOf({ agents: { agents: AGENTS }, backgrounds: { backgrounds: BACKGROUNDS }, system: { modules: [{ name: 'boards', description: 'The boards.' }] }, world: { actors: [actor('member', 'Member', null)] }, words: [{ module: 'boards', state: [state('boards', 'GET /api/boards -> Boards')], types }] });
  const made = operationOf('boards/operations/Rename.yml', { name: 'Rename', description: 'x', agent: 'Member', entry: 'POST /x', input: 'Named', output: 'Board', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }] }, typed).operation;
  const wiki = wikiOf({ model: typed, types, operations: [made], scenarios: [], problems: [] }, null);
  // What a state tells is a state type, even where an operation answers it too.
  assert.deepEqual([...wiki.typeKinds], [['Board', 'state'], ['Boards', 'state'], ['Named', 'message'], ['Count', 'data']]);
  const body = specPagesOf(wiki).find((one) => one.id === 'types')!.body;
  assert.match(body, /<span>State types [\s\S]*id="types-type-Board"[\s\S]*id="types-type-Boards"[\s\S]*<span>Message types [\s\S]*id="types-type-Named"[\s\S]*<span>Other data [\s\S]*id="types-type-Count"/);
  // The page of a module sets its own types apart the same way, each at home there.
  const home = specPagesOf(wiki).find((one) => one.id === 'module-boards')!.body;
  assert.match(home, /<span>State types [\s\S]*<tr id="type-Board"[\s\S]*<tr id="type-Boards"[\s\S]*<span>Message types [\s\S]*<tr id="type-Named"[\s\S]*<span>Other data [\s\S]*<tr id="type-Count"/);
  assert.doesNotMatch(home, /<span>Types /);
});

test('a text of the specification in Markdown reaches the page as text: no HTML of its own, and no link but to a page or the web', () => {
  assert.equal(markdown('<b>a</b> [x](javascript:alert(1)) [y](https://e.org/?a="b") **`*c*`**'), '<p>&lt;b&gt;a&lt;/b&gt; [x](javascript:alert(1)) <a href="https://e.org/?a=&quot;b&quot;">y</a> <strong><code>*c*</code></strong></p>');
  assert.equal(markdown('# A title\n\none\ntwo'), '<h3>A title</h3><p>one two</p>');
});

test('each citizen is at home on one page, under an address of its own', () => {
  const module = page('module-boards');
  assert.match(module, /<p class="lead">The boards: named <code>views<\/code> of emails\.<\/p>/);
  assert.match(module, /<tr id="predicate-seesBoard" class="citizen"[^>]*><td><a class="mono" href="#predicate-seesBoard">seesBoard\(id\)<\/a><\/td><td>What seesBoard\(id\) is\.<\/td><\/tr><tr class="formal-row">/);
  assert.match(module, /<tr id="type-Board" class="citizen"[^>]*><td><a class="mono" href="#type-Board">Board<\/a><\/td><td>A board, as a &lt;member&gt; sees it\.<\/td><\/tr><tr class="formal-row"><td colspan="2"><div class="formaldef"><pre class="elo">Board <span class="e-op">=<\/span> \{/);
  assert.match(page('module-shared'), /<tr id="condition-shared-conditions-1" class="citizen"[^>]*><td><a class="mono" href="#condition-shared-conditions-1">shared\/conditions\/1<\/a><\/td><td><span class="sentence">the requester is signed in<\/span><br><span class="m s">Violated as <a href="#actor-visitor">visitor<\/a>: <span class="mono">401 auth\.signedOut<\/span>/);
  // A state is at home in the module that keeps it, with its item and what observes it: its route, and its table.
  assert.match(page('module-shared'), /<tr id="state-boards" class="citizen" data-source="shared\/state\.yml"><td><a class="mono" href="#state-boards">boards<\/a><br><span class="mono">board\(id\)<\/span><\/td><td>What boards is\.<\/td><td><span class="mono">GET \/api\/boards<\/span><br><span class="m">db<\/span> <span class="mono">boards<\/span> <span class="m">by<\/span> id<span class="m">:<\/span> name<\/td><\/tr>/);
  // The State page is an index of what every module keeps: each state leads to its home, and says its module.
  assert.match(page('states'), /<tr id="states-state-boards" class="citizen" data-home="state-boards"[^>]*><td><a class="mono" href="#state-boards">boards<\/a><br><span class="mono">board\(id\)<\/span><\/td><td>What boards is\.<\/td><td><span class="mono">GET \/api\/boards<\/span>.*?<\/td><td><a href="#module-shared">Shared<\/a><\/td><\/tr>/);
  // The name of a citizen is a link to its own address, in every table: of a Background too.
  assert.match(page('backgrounds'), /<tr id="background-test-base" class="citizen"[^>]*><td><a class="mono" href="#background-test-base">test\/base<\/a><\/td>/);
  assert.match(page('formal-mapping'), /<a class="mono" href="#predicate-seesBoard">seesBoard<\/a><\/td><td>What seesBoard\(id\) is\.<\/td><td><a href="#module-boards">Boards<\/a>/);
  assert.match(page('types'), /<a class="mono" href="#type-Board">Board<\/a>/);
});

test('every page says where it is, above its title: its chapter of the menu, the pages above it, each a link, and itself, last, which leads nowhere', () => {
  const pages = [...specPagesOf(wikiOf(suite, null)), ...testPagesOf(wikiOf(suite, null))];
  const crumb = (id: string): string => {
    const [, said = ''] = /^(?:<div class="page-top">)?<p class="crumb">(.*?)<\/p>/.exec(pages.find((one) => one.id === id)!.body) ?? [];
    return said.replace(/<span aria-hidden="true">›<\/span>/g, ' › ').replace(/<a href="#([^"]*)">([^<]*)<\/a>/g, '[$2](#$1)').replace(/<span aria-current="page">([^<]*)<\/span>/, '$1.').replace(/<[^>]*>/g, '');
  };
  assert.deepEqual(pages.filter((one) => !crumb(one.id).endsWith('.')).map((one) => one.id), []);
  const expected: [string, string][] = [
    ['home', 'The system › Overview.'],
    ['agents', 'The system › Agents.'],
    ['agent-Member', 'The system › [Agents](#agents) › Member.'],
    ['module-boards', 'The specification › Boards.'],
    ['op-CreateBoard', 'The specification › [Boards](#module-boards) › CreateBoard.'],
    ['world', 'The tests › World.'],
    ['backgrounds', 'The tests › Backgrounds.'],
    ['runs', 'The tests › Runs.'],
    ['runs-module-boards', 'The tests › [Runs](#runs) › Boards.'],
    ['runs-CreateBoard', 'The tests › [Runs](#runs) › [Boards](#runs-module-boards) › CreateBoard.'],
    ['dependency-analysis', 'The process › Dependency analysis.'],
    ['states', 'The reference › States.'],
    ['types', 'The reference › Types.'],
    ['formal-mapping', 'The reference › Formal mapping.'],
  ];
  for (const [id, said] of expected) assert.equal(crumb(id), said, id);
  // A page is titled as the menu names it.
  for (const [id, title] of [['states', 'States'], ['formal-mapping', 'Formal mapping'], ['dependency-analysis', 'Dependency analysis'], ['runs', 'Runs']] as const) assert.match(pages.find((one) => one.id === id)!.body, new RegExp(`<h1>${title}</h1>`), id);
});

test('an agent has a page: what it is, who of the Backgrounds is one, and what it performs', () => {
  const member = page('agent-Member');
  assert.match(member, /<h1>Member<\/h1>\s*<p class="lead">Somebody who signed in\.<\/p>/);
  assert.match(member, /<dt>Is also<\/dt><dd><a href="#agent-Visitor">Visitor<\/a><\/dd><dt>Actors<\/dt><dd><a href="#actor-member">member<\/a><\/dd>/);
  assert.match(member, /<a href="#op-CreateBoard">CreateBoard<\/a>/);
  assert.match(page('world'), /<tr id="actor-visitor" class="citizen"[^>]*><td><a class="mono" href="#actor-visitor">visitor<\/a><\/td><td>Somebody called visitor\.<\/td><td><a href="#agent-Visitor">Visitor<\/a><\/td><td><span class="m">not signed in<\/span>/);
  assert.match(page('op-CreateBoard'), /<dt>Performed by<\/dt><dd><a href="#agent-Member">Member<\/a><\/dd>/);
  // What it reads and may change: the condition it says reads the boards before the call; a postcondition reads them after it, in the
  // database, and it is one state whatever shows it.
  assert.doesNotMatch(page('op-CreateBoard'), /<dt>(Monitors|Controls)<\/dt>/);
  // The state says what observes it, and no operation it monitors or controls: those are removed.
  assert.match(page('module-shared'), /<tr id="state-boards" class="citizen"[^>]*>(?:<td>.*?<\/td>){3}<\/tr>/);
});

test('an agent is another through what it is: who is one, and what it performs, follow that as the actors of a call do', () => {
  const [visitor, member, administrator] = ['Visitor', 'Member', 'Administrator'].map((name) => page(`agent-${name}`)) as [string, string, string];
  assert.match(visitor, /<dt>Actors<\/dt><dd><a href="#actor-member">member<\/a>, <a href="#actor-visitor">visitor<\/a><\/dd>/);
  assert.match(visitor, /<h2>Performs<\/h2><p class="sub">None\.<\/p>/);
  assert.match(member, /<tr id="agent-Member-op-CreateBoard" class="citizen" data-home="op-CreateBoard"[^>]*><td><a href="#op-CreateBoard">CreateBoard<\/a><\/td><td>[^<]*<\/td><td><a href="#module-boards">Boards<\/a><\/td><td><\/td><\/tr>/);
  assert.match(administrator, /<dt>Actors<\/dt><dd><span class="m">none<\/span><\/dd>/);
  assert.match(administrator, /<tr id="agent-Administrator-op-CreateBoard" class="citizen" data-home="op-CreateBoard"[^>]*><td><a href="#op-CreateBoard">CreateBoard<\/a><\/td><td>[^<]*<\/td><td><a href="#module-boards">Boards<\/a><\/td><td><a href="#agent-Member">Member<\/a><\/td><\/tr>/);
  const counted = [...page('agents').matchAll(/<tr id="agents-agent-(\w+)"[^>]*>(?:<td>.*?<\/td>){3}<td>(\d+)<\/td><\/tr>/g)].map((match) => [match[1], match[2]]);
  assert.deepEqual(counted, [['Visitor', '0'], ['Member', '1'], ['Administrator', '1']]);
  assert.deepEqual(callsOf(wikiOf(suite, null))['op-CreateBoard']!.actors, ['member']);
});

test('a clause says how it is checked, and a precondition the counterexamples that refuse it, under their own header', () => {
  const body = page('op-CreateBoard');
  assert.match(body, /<h3 class="group"><span>DomPre <button[^>]*>formaldef<\/button><\/span><span class="m s">Before the call, of the domain<\/span><\/h3>[\s\S]*?<thead><tr><th><\/th><th><\/th><th>Refused when<\/th><\/tr><\/thead>/);
  assert.match(body, /<tr id="clause-CreateBoard-DomPre-1" class="citizen"[^>]*><td><span class="mk checked" title="Checked"[^>]*>✔<\/span><\/td><td>the name is not blank<\/td><td>the name is blank<\/td><\/tr>/);
  assert.match(body, /the requester is signed in <a class="m s" href="#condition-shared-conditions-1">condition<\/a><\/td><td>called as visitor<\/td>/);
  assert.match(body, /class="mk complete" title="Checked in the complete run only[^>]*>✚<\/span><\/td><td>it is in the database<\/td><\/tr>/);
  assert.match(body, /<h3 class="group"><span>ReqTrig<\/span><span class="m s">When it is performed without being asked<\/span><\/h3>[\s\S]*?class="mk told" title="Told, not checked[^>]*>○<\/span><\/td><td>when a member asks<\/td>/);
});

test('an example shows what it alone also shows, each sentence with what decides it', () => {
  const body = page('op-CreateBoard');
  assert.match(body, /<tr id="case-CreateBoard-examples-1" class="citizen"[^>]*><td>a member makes one<\/td><td><a href="#actor-member">member<\/a><br><span class="m s"><a href="#background-test-base">test\/base<\/a><\/span><\/td>/);
  assert.match(body, /<td><span class="also" id="clause-CreateBoard-examples-1-and-1" data-source="boards\/operations\/CreateBoard\.yml"><span class="mk checked" title="Checked"[^>]*>✔<\/span> it is theirs<\/span><\/td><\/tr><tr class="formal-row"><td colspan="5"><div class="formaldef"><p class="m s">it is theirs<\/p><pre class="elo">output/);
  assert.match(body, /<tr id="case-CreateBoard-ReqPre-1-violated" class="citizen"[^>]*><td>called as visitor<br><span class="m s">from a condition<\/span>/);
});

test('a suite that cannot be read is said on the overview, and nothing hides the problem', () => {
  const wiki = wikiOf({ ...suite, problems: ['boards/operations/Broken.yml: "entry" is missing'] }, null);
  const home = specPagesOf(wiki).find((one) => one.id === 'home')!.body;
  assert.match(home, /The specification cannot be read/);
  assert.match(home, /Broken\.yml: &quot;entry&quot; is missing/);
});

test('the document escapes what the suite says, and has one section per page, the overview first', () => {
  const html = documentOf(wikiOf(suite, reportOf(ran(['<script>x</script>']), facts)), { css: 'body{}', script: '' }, ABOUT);
  assert.match(html, /Makes a &lt;board&gt; for the member\./);
  assert.doesNotMatch(html, /Makes a <board>|<member>/);
  assert.doesNotMatch(html, /<script>x<\/script>/);
  for (const id of ['home', 'module-boards', 'op-CreateBoard', 'agents', 'agent-Member', 'formal-mapping', 'types', 'states', 'world', 'backgrounds', 'runs', 'runs-module-boards', 'runs-CreateBoard']) assert.match(html, new RegExp(`<section class="page" id="${id}"`));
  assert.doesNotMatch(html, /id="runs-module-members"/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(ids.filter((id, at) => ids.indexOf(id) !== at), []);
  assert.deepEqual([...new Set([...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]))].filter((id) => !ids.includes(id)), []);
});

test('the world is shown by its names only, and an actor without what they sign in with: a value of it can be a secret', () => {
  const html = documentOf(wikiOf(suite, null), BARE, ABOUT);
  assert.match(html, /<span class="mono">token<\/span>/);
  assert.doesNotMatch(html, /planted-token|a-password|m@x\.example/);
});

test('the search finds every page and every citizen at its address, clauses and cases among them, and cannot close its script', () => {
  const html = documentOf(wikiOf(suite, null), BARE, ABOUT);
  const index = html.slice(html.indexOf('id="index">') + 'id="index">'.length, html.indexOf('</script>', html.indexOf('id="index">')));
  assert.doesNotMatch(index, /</);
  const hits: Entry[] = JSON.parse(index);
  const expected: Entry[] = [
    { h: 'op-CreateBoard', k: 'Operation', n: 'CreateBoard', x: 'Makes a <board> for the member. POST /api/boards', c: '', ctx: '', a: 'boards', q: 'Makes a <board> for the member.' },
    { h: 'predicate-seesBoard', k: 'Predicate', n: 'seesBoard', x: 'What seesBoard(id) is.', c: 'any(boards, b ~> b.id == id)', ctx: 'Boards', a: 'boards', q: 'What seesBoard(id) is.' },
    { h: 'condition-shared-conditions-1', k: 'Condition', n: 'the requester is signed in', x: 'shared/conditions/1 · violated as visitor: 401 auth.signedOut', c: 'boards != null', ctx: 'Shared', a: 'shared', w: 'shared/conditions/1' },
    { h: 'type-Board', k: 'Type', n: 'Board', x: 'A board, as a <member> sees it.', c: 'Board = { id: Int }', ctx: 'Boards', a: 'boards', q: 'A board, as a <member> sees it.' },
    { h: 'clause-CreateBoard-DomPre-1', k: 'Clause', n: 'the name is not blank', x: 'DomPre · refused when the name is blank', c: "trim(input.name) != ''", ctx: 'CreateBoard', a: 'boards', w: 'DomPre 1' },
    { h: 'clause-CreateBoard-ReqTrig-1', k: 'Clause', n: 'when a member asks', x: 'ReqTrig', c: '', ctx: 'CreateBoard', a: 'boards', w: 'ReqTrig 1' },
    { h: 'case-CreateBoard-examples-1', k: 'Case', n: 'a member makes one', x: 'example · member · test/base · 201 · it is theirs · {"name":"x"}', c: 'output.id > 0', ctx: 'CreateBoard', a: 'boards', w: 'example 1' },
    { h: 'case-CreateBoard-counterexamples-1', k: 'Case', n: 'the name is blank', x: 'counterexample · member · test/base · 400 boards.nameRequired · refuses the name is not blank · {"name":" "}', c: '', ctx: 'CreateBoard', a: 'boards', w: 'counterexample 1' },
    { h: 'agent-Member', k: 'Agent', n: 'Member', x: 'Somebody who signed in.', c: '', ctx: '', q: 'Somebody who signed in.' },
    { h: 'state-boards', k: 'State', n: 'boards', x: 'What boards is. · board(id) · GET /api/boards · boards · name', c: '', ctx: 'Shared', q: 'What boards is.', a: 'shared' },
    { h: 'actor-visitor', k: 'Actor', n: 'visitor', x: 'Somebody called visitor. · Visitor', c: '', ctx: 'World', q: 'Somebody called visitor.' },
    { h: 'background-test-base', k: 'Background', n: 'test/base', x: 'An organisation, and its members.', c: '', ctx: 'Backgrounds', q: 'An organisation, and its members.' },
  ];
  for (const hit of expected) assert.deepEqual(hits.find((one) => one.h === hit.h), hit);
  assert.equal(hits.find((one) => one.h === 'case-CreateBoard-ReqPre-1-violated')?.w, 'counterexample, from a condition');
  assert.deepEqual(hits.find((one) => one.h === 'clause-CreateBoard-examples-1-and-1'), { h: 'clause-CreateBoard-examples-1-and-1', k: 'Clause', n: 'it is theirs', x: 'and · shown when a member makes one', c: 'output.id > 0', ctx: 'CreateBoard', a: 'boards', w: 'example 1, and 1' });
});

test('the search has one entry per page and per citizen at its address: a row that lists one at home elsewhere is none', () => {
  const html = documentOf(wikiOf(suite, reportOf(ran([]), facts)), BARE, ABOUT);
  const index: Entry[] = JSON.parse(html.slice(html.indexOf('id="index">') + 'id="index">'.length, html.indexOf('</script>', html.indexOf('id="index">'))));
  const pages = [...html.matchAll(/<section class="page" id="([^"]+)" data-kind=/g)].map((match) => match[1]);
  const rows = [...html.matchAll(/<tr id="([^"]+)" class="citizen"(?! data-home)/g)].map((match) => match[1]);
  const also = [...html.matchAll(/<span class="also" id="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(also, ['clause-CreateBoard-examples-1-and-1']);
  assert.deepEqual(index.map((one) => one.h).sort(), [...pages, ...rows, ...also].sort());
  assert.equal(new Set(index.map((one) => one.h)).size, index.length);
});

test('every row of a citizen has an address, or names the case it tells the run of; one that lists a citizen says where its home is, and shows its formaldef too', () => {
  const html = documentOf(wikiOf(suite, reportOf(ran([]), facts)), BARE, ABOUT);
  const rows = [...html.matchAll(/<tr[^>]* class="citizen"[^>]*>/g)].map((match) => match[0]);
  assert.deepEqual(rows.filter((row) => !/ id="/.test(row) && !/ data-case="/.test(row)), []);
  assert.match(page('formal-mapping'), /<tr id="formal-mapping-predicate-seesBoard" class="citizen" data-home="predicate-seesBoard" data-source="boards\/predicates\.yml"><td><a class="mono" href="#predicate-seesBoard">seesBoard<\/a><\/td><td>What seesBoard\(id\) is\.<\/td><td><a href="#module-boards">Boards<\/a><\/td><\/tr><tr class="formal-row"><td colspan="3"><div class="formaldef"><pre class="elo"><span class="e-fn">any<\/span>/);
  assert.match(page('types'), /<tr id="types-type-Board" class="citizen" data-home="type-Board" data-source="boards\/types\.elo:2"><td><a class="mono" href="#type-Board">Board<\/a>[\s\S]*?<tr class="formal-row"><td colspan="3"><div class="formaldef"><pre class="elo">Board <span class="e-op">=/);
  assert.match(page('module-boards'), /<tr id="module-boards-op-CreateBoard" class="citizen" data-home="op-CreateBoard" data-source="boards\/operations\/CreateBoard\.yml"><td><a href="#op-CreateBoard">CreateBoard<\/a>/);
  assert.match(page('home'), /<tr id="home-module-boards" class="citizen" data-home="module-boards"/);
  assert.match(page('agents'), /<tr id="agents-agent-Member" class="citizen" data-home="agent-Member"/);
  assert.match(page('agent-Member'), /<tr id="agent-Member-op-CreateBoard" class="citizen" data-home="op-CreateBoard"/);
  const tests = testPagesOf(wikiOf(suite, reportOf(ran([]), facts))).find((one) => one.id === 'runs-CreateBoard')!.body;
  assert.match(tests, /<tr class="citizen" data-case="case-CreateBoard-examples-1" data-source="boards\/operations\/CreateBoard\.yml"><td><span class="res ok">✓ passed<\/span><\/td><td>a member makes one<br><span class="m s">example<\/span>/);
  assert.match(tests, /<tr class="citizen" data-case="case-CreateBoard-ReqPre-1-violated"[^>]*><td><span class="res nr">○ not run/);
});

test('a name in a formaldef leads to the citizen it names, and not to itself', () => {
  assert.match(page('op-CreateBoard'), /<pre class="elo"><a class="ref" href="#state-boards">boards<\/a> <span class="e-op">!=<\/span>/);
  assert.match(page('module-members'), /<tr id="function-members"[^>]*>[\s\S]*?<pre class="elo"><a class="ref" href="#state-boards">boards<\/a><\/pre>/);
  assert.match(page('module-boards'), /<pre class="elo"><span class="e-fn">any<\/span>\(<a class="ref" href="#state-boards">boards<\/a>, b <span class="e-op">~&gt;<\/span> b<span class="e-member">\.id<\/span> <span class="e-op">==<\/span> id\)<\/pre>/);
  assert.doesNotMatch(page('module-boards'), /href="#type-Board">Board<\/a> <span class="e-op">=/);
});

test('the page knows how each operation is called, and the type of its input with every type it names, each declared before it is used', () => {
  const between = (html: string, id: string): unknown => JSON.parse(html.slice(html.indexOf(`id="${id}">`) + `id="${id}">`.length, html.indexOf('</script>', html.indexOf(`id="${id}">`))));
  assert.deepEqual(between(documentOf(wikiOf(suite, null), BARE, ABOUT), 'calls'), { 'op-CreateBoard': { method: 'POST', path: '/api/boards', route: [], input: { type: 'Board', source: 'Board = { id: Int }' }, actors: ['member'] } });
  const types = '# What names a board.\nNamed = { id: Int }\n# A page of them.\nPage = { of: [Named], next :? Int }\n# Not used.\nOther = { named: Named }';
  const typed = modelOf({ agents: { agents: AGENTS }, backgrounds: { backgrounds: BACKGROUNDS }, world: { actors: [actor('member', 'Member', null)] }, words: [{ module: 'boards', types }] }).model;
  const reading = operationOf('boards/observations/ReadBoards.yml', { name: 'ReadBoards', description: 'Reads.', agent: 'Member', entry: 'GET /api/boards/:id/pages', input: 'Page' }, typed).operation;
  const nothing = operationOf('boards/operations/Leave.yml', { name: 'Leave', description: 'Leaves.', agent: 'Member', entry: 'POST /api/leave' }, typed).operation;
  assert.deepEqual(callsOf(wikiOf({ model: typed, types, operations: [reading, nothing], scenarios: [], problems: [] }, null)), {
    'op-Leave': { method: 'POST', path: '/api/leave', route: [], input: null, actors: ['member'] },
    'op-ReadBoards': { method: 'GET', path: '/api/boards/:id/pages', route: ['id'], input: { type: 'Page', source: 'Named = { id: Int }\nPage = { of: [Named], next :? Int }' }, actors: ['member'] },
  });
});

test('the declarations a call needs are in the order the types are read: that of the modules, as system.yml lists them', () => {
  const words = [{ module: 'shared', types: '# Why something is refused.\nRefusal = { code: String }' }, { module: 'boards', types: '# Why a board is refused.\nBoardRefusal = { why: Refusal, about: Int }' }];
  const listed = modelOf({ agents: { agents: AGENTS }, backgrounds: { backgrounds: BACKGROUNDS }, world: { actors: [actor('member', 'Member', null)] }, system: { modules: [{ name: 'shared', description: 'What every module says.' }, { name: 'boards', description: 'The boards.' }] }, words: words.toReversed() });
  const refusing = operationOf('boards/operations/Refuse.yml', { name: 'Refuse', description: 'Refuses.', agent: 'Member', entry: 'POST /api/refusals', input: 'BoardRefusal' }, listed.model).operation;
  const wiki = wikiOf({ model: listed.model, types: '', operations: [refusing], scenarios: [], problems: [] }, null);
  assert.deepEqual([listed.problems, wiki.modules.map((module) => module.name)], [[], ['shared', 'boards']]);
  assert.deepEqual(callsOf(wiki)['op-Refuse']!.input, { type: 'BoardRefusal', source: 'Refusal = { code: String }\nBoardRefusal = { why: Refusal, about: Int }' });
});

test('the row of a case says what it sends, as data: who calls, from where, and its input, or the expression that gives it', () => {
  const body = page('op-CreateBoard');
  const requests = [...body.matchAll(/<tr id="(case-[^"]+)"[^>]* data-request="([^"]+)"/g)].map((match) => [match[1], JSON.parse(match[2]!.replace(/&quot;/g, '"'))]);
  assert.deepEqual(requests, [
    ['case-CreateBoard-examples-1', { actor: 'member', background: 'test/base', method: 'POST', path: '/api/boards', input: { name: 'x' } }],
    ['case-CreateBoard-counterexamples-1', { actor: 'member', background: 'test/base', method: 'POST', path: '/api/boards', input: { name: ' ' } }],
    ['case-CreateBoard-ReqPre-1-violated', { actor: 'visitor', background: 'test/base', method: 'POST', path: '/api/boards', input: { name: 'x' } }],
  ]);
  const [given] = wikiOf(suite, null).operations;
  assert.deepEqual(requestOf(given!, { ...given!.cases[0]!, input: 'first(boards)' }), { actor: 'member', background: 'test/base', method: 'POST', path: '/api/boards', elo: 'first(boards)' });
  assert.deepEqual(requestOf(given!, { ...given!.cases[0]!, input: null }), { actor: 'member', background: 'test/base', method: 'POST', path: '/api/boards' });
});

test('the document carries what builds the form of a call as a text it reads when asked, which cannot close its script, and the dialog of the connection', () => {
  const html = documentOf(wikiOf(suite, null), { css: '', script: '', form: { css: '.elo-form{}', script: 'var EloForm = "</script><SCRIPT>";' } }, ABOUT);
  assert.match(html, /<style id="elo-form-css">\n\.elo-form\{\}\n<\/style>/);
  assert.match(html, /<script type="text\/plain" id="elo-form">var EloForm = "<\\\/script><SCRIPT>";<\/script>/);
  assert.doesNotMatch(documentOf(wikiOf(suite, null), BARE, ABOUT), /id="elo-form/);
});

test('the page knows what it is the explorer of, when it was written, and the last run', () => {
  const meta = (html: string): unknown => JSON.parse(html.slice(html.indexOf('id="meta">') + 'id="meta">'.length, html.indexOf('</script>', html.indexOf('id="meta">'))));
  assert.deepEqual(meta(documentOf(wikiOf(suite, reportOf(ran(['it is not listed']), { ...facts, fast: true })), BARE, ABOUT)), { name: 'boards', version: '4f2c1ab', generated: '2026-11-27T11:14:13.000Z', runner: 'opspicy .', run: { when: facts.when, mode: 'fast', narrowed: [], ran: 2, passed: 1, failed: 1, notRun: 1 } });
  assert.deepEqual(meta(documentOf(wikiOf(suite, null), BARE, { name: 'a </script> name', generated: 'now', runner: 'run' })), { name: 'a </script> name', generated: 'now', runner: 'run', run: null });
  assert.doesNotMatch(documentOf(wikiOf(suite, null), BARE, { name: 'a </script> name', generated: 'now', runner: 'run' }), /a <\/script> name/);
});

test('the document has its chrome: the sidebar, the bar of tools, where the search shows, and a page says the entry it is under', () => {
  const html = documentOf(wikiOf(suite, reportOf(ran([]), facts)), { css: 'body{}', script: 'route();' }, ABOUT);
  // Named as it was given, the system's specification saying no name of its own.
  assert.match(html, /<a class="brand" href="#home"><i aria-hidden="true"><\/i>boards<\/a>/);
  assert.match(html, /<title>boards · specification<\/title>/);
  assert.match(html, /<p class="chap">The system<\/p>\s*<div class="nav">\s*<a href="#home">Overview<\/a>\s*<a href="#agents">Agents<\/a>\s*<\/div>\s*<p class="chap">The specification<\/p>/);
  // What needs the script, the connection and the review, is in the chapter it belongs to, and is hidden without it.
  assert.match(html, /<p class="chap">The tests<\/p>\s*<div class="nav">\s*<button type="button" class="work" data-conf>Connection <span id="conf-state"><\/span><\/button>\s*<a href="#world">World<\/a>\s*<a href="#backgrounds">Backgrounds<\/a>\s*<a href="#runs">Runs<span>✓ 2 cases<\/span><\/a>\s*<\/div>/);
  assert.match(html, /<p class="chap">The process<\/p>\s*<div class="nav">\s*<a href="#dependency-analysis">Dependency analysis<\/a>\s*<a class="work" href="#review-comments">Review comments <span class="count" id="note-count"><\/span><\/a>\s*<\/div>/);
  assert.match(html, /<p class="chap">The reference<\/p>\s*<div class="nav">\s*<a href="#states">States<\/a>\s*<a href="#types">Types<\/a>\s*<a href="#formal-mapping">Formal mapping<\/a>\s*<\/div>\s*<footer/);
  assert.match(html, /<b>ƒ<\/b> Formaldefs <kbd>d<\/kbd>/);
  assert.match(html, /<p class="by">A specification read by <a href="https:\/\/github\.com\/enspirit\/opspicy">opspicy<\/a><\/p>/);
  assert.match(html, /<input class="find" id="q" type="search"[^>]*aria-keyshortcuts="\/"/);
  assert.match(html, /<a href="#module-boards">Boards<span>1<\/span><\/a>/);
  assert.match(html, /<span class="mk checked" aria-hidden="true">✔<\/span> checked<\/span>[\s\S]*<span class="mk told" aria-hidden="true">○<\/span> told, not checked/);
  // The theme and opspicy's own home are two icons at the end of the bar of tools, and no longer in the sidebar.
  assert.match(html, /id="pnote"[^>]*>[^\n]*\n\s*<button type="button" class="tb icon" id="thm" title="Switch to the dark theme" aria-label="Switch to the dark theme"><svg class="i-moon"[\s\S]*?<svg class="i-sun"[\s\S]*?<\/button>\s*<a class="tb icon" id="github" href="https:\/\/github\.com\/enspirit\/opspicy" target="_blank" rel="noopener" title="opspicy on GitHub" aria-label="opspicy on GitHub"><svg[\s\S]*?<\/a>\s*<\/div>/);
  assert.doesNotMatch(html, /<select id="thm"/);
  assert.match(html, /<\/div>\s*<dialog id="conf" aria-labelledby="conf-t"><form method="dialog">[\s\S]*<input type="url" id="c-target"[\s\S]*<input type="password" id="c-token" autocomplete="off">[\s\S]*<textarea id="c-headers"[\s\S]*<\/form><\/dialog>/);
  assert.match(html, /<button type="button" class="tb" id="pnote" aria-keyshortcuts="n"/);
  assert.match(html, /<\/section>\s*<section class="page" id="review-comments"><p class="crumb"><span class="crumb-chap">The process<\/span><span aria-hidden="true">›<\/span><span aria-current="page">Review comments<\/span><\/p><h1>Review comments<\/h1>[\s\S]*id="review-empty"[\s\S]*id="review-list"[\s\S]*id="copy-md"[\s\S]*id="save-md"[\s\S]*id="clear-notes"[\s\S]*<textarea class="export" id="review-md" readonly[\s\S]*<\/section>\s*<\/main>/);
  assert.match(html, /<main id="main">\s*<div class="tools" id="tools">[\s\S]*<button type="button" class="tb" id="formal" aria-pressed="false" aria-keyshortcuts="d"[\s\S]*<section id="results" aria-live="polite"><\/section>\s*<section class="page" id="home"/);
  assert.match(html, /<section class="page" id="op-CreateBoard" data-kind="Operation" data-nav="module-boards" data-source="boards\/operations\/CreateBoard\.yml">/);
  assert.match(html, /<section class="page" id="agent-Member" data-kind="Agent" data-nav="agents"[^>]*>/);
  assert.match(html, /<section class="page" id="runs-CreateBoard" data-kind="Runs" data-nav="runs">/);
  assert.match(html, /<script>document\.documentElement\.classList\.add\('js'\);[^<]*<\/script>\s*<\/head>/);
  assert.match(html, /<script>route\(\);<\/script>\s*<\/body>/);
});

test('the specification says nothing of a run, and the tests say what happened', () => {
  const wiki = wikiOf(suite, reportOf(ran(['it is not listed']), facts));
  const spec = specPagesOf(wiki).map((one) => one.body).join('');
  assert.doesNotMatch(spec, /passed|failed|not run/);
  const tests = testPagesOf(wiki).map((one) => one.body).join('');
  assert.match(tests, /it is not listed/);
  assert.match(tests, /1 case passed, 1 failed, 1 not run/);
});

test('Elo is highlighted in the pages, the spans being of the classes the style has', () => {
  const body = page('op-CreateBoard');
  assert.match(body, /<span class="e-fn">trim<\/span>\(input<span class="e-member">\.name<\/span>\)/);
  assert.match(body, /<span class="e-string">&#39;&#39;<\/span>/);
});

test('the input and the output are side by side, each described, their declarations highlighted as Elo', () => {
  assert.match(page('op-CreateBoard'), /<div class="io"><section aria-label="Input"><p class="sub">A board, as a &lt;member&gt; sees it\.<\/p><pre class="elo">Board <span class="e-op">=<\/span>[\s\S]*<span class="e-type">Int<\/span>[\s\S]*<span class="arrow" aria-hidden="true">→<\/span><section aria-label="Output">/);
  assert.match(page('op-CreateBoard'), /<dt>Input<\/dt><dd><a href="#type-Board">Board<\/a><\/dd>/);
});

test('the Tests page holds every case as a row under its operation and its module, as the last run left it, with what did not hold under its case; the page of a module holds the rows of that module', () => {
  const rows = (body: string): string[] =>
    [...body.matchAll(/<tr class="(rn-[a-z]+)"([^>]*)>(.*?)<\/tr>/g)].map(([, cls, attributes, cells]) => `${cls} ${[...attributes!.matchAll(/data-(ref|in|of|result|ms)="([^"]*)"/g)].map(([, name, value]) => `${name}=${value}`).join(' ')} | ${cells!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`);
  const pages = testPagesOf(wikiOf(suite, reportOf(ran(['it is not listed']), facts)));
  const body = (id: string): string => pages.find((one) => one.id === id)!.body;
  const ofTheOperation = [
    'rn-case ref=case-CreateBoard-examples-1 in=op-CreateBoard result=passed ms=1200 | example a member makes one ✓ passed 1.2 s',
    'rn-case ref=case-CreateBoard-counterexamples-1 in=op-CreateBoard result=failed ms=1200 | counterexample the name is blank for: the name is not blank ✗ failed 1.2 s',
    'rn-more of=case-CreateBoard-counterexamples-1 | it is not listed',
    'rn-case ref=case-CreateBoard-ReqPre-1-violated in=op-CreateBoard result=notrun | from a condition called as visitor for: the requester is signed in ○ not run',
  ];
  assert.deepEqual(rows(body('runs')), [
    'rn-module ref=module-boards | Boards 1 operation · 3 cases · its page 1 passed, 1 failed, 1 not run 2.4 s',
    'rn-op ref=op-CreateBoard in=module-boards | CreateBoard Member · POST /api/boards · its page 1 passed, 1 failed, 1 not run 2.4 s',
    ...ofTheOperation,
  ]);
  // The table of a module is asked to run as that module: it says which, and its operations are under nothing.
  assert.deepEqual(rows(body('runs-module-boards')), ['rn-op ref=op-CreateBoard | CreateBoard Member · POST /api/boards · its page 1 passed, 1 failed, 1 not run 2.4 s', ...ofTheOperation]);
  assert.deepEqual([/<div class="runner">/.test(body('runs')), /<div class="runner" data-scope="module-boards" data-module="boards">/.test(body('runs-module-boards'))], [true, true]);
  // What did not hold is on the row of its case too, for the script, and the counts are named for it.
  assert.match(body('runs'), /data-failed="\[&quot;it is not listed&quot;\]"/);
  assert.deepEqual([...body('runs').matchAll(/data-tile="(\w+)"><b>(\d+)</g)].map(([, name, count]) => `${name} ${count}`), ['ran 2', 'passed 1', 'failed 1', 'notrun 1']);
  // Without a run the rows are there all the same, each not run.
  const unrun = testPagesOf(wikiOf(suite, null)).find((one) => one.id === 'runs')!.body;
  assert.match(unrun, /No run of this specification is known/);
  assert.deepEqual(rows(unrun).map((row) => row.split(' | ')[1]), ['Boards 1 operation · 3 cases · its page 3 cases, not run', 'CreateBoard Member · POST /api/boards · its page 3 cases, not run', 'example a member makes one ○ not run', 'counterexample the name is blank for: the name is not blank ○ not run', 'from a condition called as visitor for: the requester is signed in ○ not run']);
});

test('the Dependencies page draws what the modules depend on, and lists it under each drawing in rows that are no citizens', () => {
  const html = documentOf(wikiOf(suite, null), BARE, ABOUT);
  assert.match(html, /<a href="#dependency-analysis">Dependency analysis<\/a>/);
  const body = page('dependency-analysis');
  // The one operation says a condition of what every module says, which holds the one state too: boards and members depend on it, and nothing depends on them.
  assert.match(body, /<svg class="dep dep-modules"[^>]*aria-label="The modules, those that depend on others first: 2 dependencies, none against the order\."/);
  assert.match(body, /<g class="dep-arc" data-from="boards" data-to="shared"><title>boards depends on shared: 2 citizens<\/title>/);
  assert.match(body, /<g class="dep-arc state" data-from="members" data-to="shared"><title>members depends on shared: 1 citizen, by reading its state alone<\/title>/);
  assert.match(body, /<td><a href="#module-boards">Boards<\/a><\/td><td><a href="#module-shared">Shared<\/a><\/td><td>1 operation says <a href="#condition-shared-conditions-1">the requester is signed in<\/a><br>2 citizens read <a class="mono" href="#state-boards">boards<\/a> <span class="m">with no name in between<\/span><\/td>/);
  // No operation names the word of another module: there is no drawing of names, and the table says none.
  assert.doesNotMatch(body, /dep-names/);
  assert.match(body, /<h3 class="group"><span>Each name<\/span><span class="m s">0 names<\/span><\/h3><p class="sub">None\.<\/p>/);
  // The state is held by the module that says it, and two others read it: their words, and an operation.
  assert.match(body, /<td><a class="mono" href="#state-boards">boards<\/a><\/td><td><a href="#module-shared">Shared<\/a><\/td><td><a class="mono" href="#predicate-seesBoard">seesBoard<\/a>, <a class="mono" href="#function-members">members<\/a>, <a class="mono" href="#op-CreateBoard">CreateBoard<\/a><\/td>/);
  assert.doesNotMatch(body, /class="citizen"/);
});

test('the page of a module draws what is around it: the module, what it depends on and what depends on it', () => {
  const boards = page('module-boards');
  assert.match(boards, /<h2 class="group"><span>Dependencies<\/span><span class="m s">depends on 1 module, 0 depend on it<\/span><details class="dep-menu">/);
  assert.match(boards, /<svg class="dep dep-modules"[^>]*aria-label="Boards and the modules it is joined to, those that depend on others first: 1 dependency, none against the order\."/);
  assert.deepEqual([...boards.matchAll(/<a class="dep-node[^"]*" href="#(module-[^"]*)"/g)].map((match) => match[1]), ['module-boards', 'module-shared']);
  // Nothing is explained between the heading and the drawing: the drawing and its legend tell it.
  assert.match(boards, /<\/h2>\s*<div class="dep-plain">/);
  // It is before what the module holds: the drawing says where the module stands, and the tables what it says.
  assert.ok(boards.indexOf('dep-modules') < boards.indexOf('<span>Operations'));
  // A module nothing joins to another says so, and draws nothing.
  const alone = specPagesOf(wikiOf({ ...suite, model: { ...suite.model, definitions: suite.model.definitions.filter((one) => one.module !== 'members') } }, null)).find((one) => one.id === 'module-members')!.body;
  assert.match(alone, /<p class="sub">It depends on no other module, and none depends on it: <a href="#dependency-analysis">Dependency analysis<\/a>\.<\/p>/);
  assert.doesNotMatch(alone, /<svg/);
});

test('the drawing of a module has one switch, which shows it in detail, and both are in the page', () => {
  const boards = page('module-boards');
  // The switch is in the menu of the heading, which opens with no script and takes no room until it is asked for.
  assert.match(boards, /<div class="dep-mode"><h2 class="group"><span>Dependencies<\/span><span class="m s">[^<]*<\/span><details class="dep-menu"><summary title="What the drawing shows" aria-label="What the drawing shows">⋯<\/summary><div class="dep-options"><label class="dep-switch"><input type="checkbox" role="switch" class="dep-detail-on"><span class="dep-knob" aria-hidden="true"><\/span>In detail<\/label><\/div><\/details><\/h2>/);
  assert.equal([...boards.matchAll(/class="dep-detail-on"/g)].length, 1);
  assert.match(boards, /<div class="dep-plain"><div class="scroll dep-scroll"><svg class="dep dep-modules"/);
  assert.match(boards, /<div class="dep-detailed"><div class="scroll dep-scroll"><svg class="dep dep-detail"[^>]*aria-label="Boards in detail: 2 citizens joined to the 2 citizens of another module they depend on\."/);
  // In detail, the one arc of the module is the reasons it has: the operation says a condition of what every module says, and a predicate reads its state.
  assert.match(boards, /<g class="dep-wire" data-from="op-CreateBoard" data-to="condition-shared-conditions-1">/);
  assert.match(boards, /<g class="dep-wire state" data-from="predicate-seesBoard" data-to="state-boards">/);
  // The page of all the modules has the same switch, which shows all of them in detail.
  assert.equal([...page('dependency-analysis').matchAll(/class="dep-detail-on"/g)].length, 1);
  assert.match(page('dependency-analysis'), /<div class="dep-detailed"><div class="scroll dep-scroll"><svg class="dep dep-detail"[^>]*aria-label="The modules in detail: /);
  // The page says in one sentence what it is of: how it is read is not explained on it.
  assert.equal([...page('dependency-analysis').matchAll(/<p class="(lead|sub[^"]*)">/g)].filter((match) => match[1] !== 'lead').length, [...page('dependency-analysis').matchAll(/<p class="sub">None\.<\/p>/g)].length);
});

test('the document says every use, by the anchors of its two ends: where a citizen is used, within its module too', () => {
  const html = documentOf(wikiOf(suite, null), BARE, ABOUT);
  const uses: string[][] = JSON.parse(/<script type="application\/json" id="uses">(.*?)<\/script>/.exec(html)?.[1] ?? '[]');
  assert.ok(uses.some(([from, to, through]) => from === 'op-CreateBoard' && to === 'condition-shared-conditions-1' && through === 'condition'));
  assert.ok(uses.some(([from, to, through]) => from === 'predicate-seesBoard' && to === 'state-boards' && through === 'state'));
  assert.equal(uses.length, wikiOf(suite, null).dependencies.mentions.length);
});
