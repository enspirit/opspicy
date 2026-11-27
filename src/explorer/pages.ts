// The pages of the specification, as HTML sections: one per page, each with its own id, so the
// document navigates by `#id` alone. What the suite says, and nothing of a run: that is in tests.ts.
// Pure: the wiki is given, markup is what comes out.
import type { ClauseKind, Condition, Definition } from '../suite.ts';
import { jsonHtml } from './json.ts';
import { HOW, compact, elo, esc, formaldef, formaldefBlock, link, list, plural, table } from './html.ts';
import { violatedBy } from './wiki.ts';
import type { AreaView, CaseView, ClauseView, OperationView, TypeView, Wiki } from './wiki.ts';

export interface Page {
  id: string;
  /** What kind of page, for the search. */
  kind: string;
  title: string;
  body: string;
}

const KINDS: ClauseKind[] = ['DomPre', 'ReqPre', 'DomPost', 'ReqPost'];
const PRE: ClauseKind[] = ['DomPre', 'ReqPre'];

/** What each group of clauses says: what is, and what is required, before and after the call. */
const GROUP: Record<ClauseKind, string> = {
  DomPre: 'Before the call, of the domain',
  ReqPre: 'Before the call, required of it',
  DomPost: 'After the call, of the domain',
  ReqPost: 'After the call, required of it',
};

const crumbs = (...parts: string[]): string => `<p class="crumb">${parts.join('<span aria-hidden="true">›</span>')}</p>`;
const tile = (value: number | string, label: string): string => `<div class="tile"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
const row = (label: string, value: string): string => `<dt>${esc(label)}</dt><dd>${value}</dd>`;
export const AREA_TITLE = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);

/** The problems of the specification, when it cannot be read: what follows may be incomplete. */
function problemsOf(wiki: Wiki): string {
  if (!wiki.problems.length) return '';
  return `<div class="prob"><p><b>The specification cannot be read</b>, so what follows may be incomplete.</p>${list(wiki.problems.map(esc), 'code')}</div>`;
}

const count = (operations: OperationView[]): { clauses: number; examples: number; counterexamples: number } => {
  const cases = operations.flatMap((one) => one.cases);
  return {
    clauses: operations.reduce((sum, one) => sum + one.clauses.length, 0),
    examples: cases.filter((one) => one.kind === 'example').length,
    counterexamples: cases.filter((one) => one.kind === 'counterexample').length,
  };
};

function overviewPage(wiki: Wiki): Page {
  const all = count(wiki.operations);
  const tiles = [tile(wiki.operations.length, 'operations'), tile(all.clauses, 'clauses'), tile(all.examples, 'examples'), tile(all.counterexamples, 'counterexamples')];
  const rows = wiki.areas.map((area) => {
    const of = count(area.operations);
    return [link(`#area-${area.id}`, AREA_TITLE(area.id)), String(area.operations.length), String(of.clauses), String(of.examples), String(of.counterexamples)];
  });
  const body = `<h1>Specification</h1>
    <p class="lead">What each operation of the system promises, area by area. Every name is a page: follow the links. The results of the last run are under Tests.</p>
    ${problemsOf(wiki)}
    <div class="tiles">${tiles.join('')}</div>
    <h2>Areas</h2>${table(['Area', 'Operations', 'Clauses', 'Examples', 'Counterexamples'], rows)}`;
  return { id: 'home', kind: 'Specification', title: 'Specification', body };
}

function areaPage(area: AreaView): Page {
  const rows = area.operations.map((one) => [
    link(`#op-${one.id}`, one.name),
    `<span class="mono">${esc(one.entry)}</span>`,
    esc(one.observes ? 'Observation' : 'Operation'),
    esc(one.agent),
  ]);
  const none = '<p class="sub">None.</p>';
  const body = `${crumbs(link('#home', 'Specification'))}<h1>${esc(AREA_TITLE(area.id))}</h1>
    <p class="lead">${esc(plural(area.operations.length, 'operation'))}, from <span class="mono">${esc(area.id)}/</span>.</p>
    <h2>Operations</h2>${table(['Operation', 'Route', 'Kind', 'Performed by'], rows)}
    ${formalSection('h2', 'Functions', definitionItems(area.functions))}
    ${formalSection('h2', 'Predicates', definitionItems(area.predicates))}
    ${formalSection('h2', 'Reusable Pre/Post conditions', conditionItems(area.conditions))}`;
  return { id: `area-${area.id}`, kind: 'Area', title: AREA_TITLE(area.id), body };
}

/** Data, as JSON, highlighted: what a case sends, or nothing. */
const dataOf = (value: unknown): string => `<span class="mono">${value === undefined ? 'nothing' : jsonHtml(compact(value))}</span>`;

/** A case, as it is set up and answered: who calls, from what seed, with what, and what is answered. */
export function caseDetail(kase: CaseView): string {
  const who = kase.given.actor ? `as <b>${esc(kase.given.actor)}</b>` : 'with nobody signed in';
  const seed = kase.given.seed ? `<span>from <b>${esc(kase.given.seed)}</b></span>` : '';
  const sent = typeof kase.input === 'string' ? `computed <code class="elo">${esc(kase.input)}</code>` : `sends ${dataOf(kase.input)}`;
  const code = kase.then.code ? ` ${esc(kase.then.code)}` : '';
  return `<p class="case"><span>${who}</span>${seed}<span>${sent}</span><span>answers <b class="mono">${kase.then.status}${code}</b></span></p>`;
}

/** Who calls, and from which seed: a name for a table cell. */
export const callerOf = (kase: CaseView): string => {
  const who = kase.given.actor ? esc(kase.given.actor) : '<span class="m">nobody</span>';
  return kase.given.seed ? `${who}<br><span class="m s">${esc(kase.given.seed)}</span>` : who;
};

/** What a case sends, as a cell: its data, or the Elo expression that gives it. */
export const sentOf = (kase: CaseView): string =>
  typeof kase.input === 'string' ? `<code class="elo">${esc(kase.input)}</code>` : dataOf(kase.input);

/** What a case is answered, as a cell: its status, and the code of a refusal. */
export const answeredOf = (kase: CaseView): string => `<span class="mono">${kase.then.status}${kase.then.code ? ` ${esc(kase.then.code)}` : ''}</span>`;

/** The clauses of a group, as rows: the mark, the sentence with its formaldef folded, and the counterexamples that refuse it, by name. */
function clauseRows(operation: OperationView, kind: ClauseKind): string[][] {
  return operation.clauses
    .filter((one) => one.kind === kind)
    .map((clause) => {
      const how = HOW[clause.how];
      const against = PRE.includes(clause.kind) ? violatedBy(operation, clause) : [];
      const refused = PRE.includes(clause.kind) ? (against.length ? against.map((kase) => esc(kase.when)).join('<br>') : '<span class="m">none</span>') : '';
      return [
        `<span class="mk" title="${esc(how.words)}" aria-label="${esc(how.words)}">${how.mark}</span>`,
        `${esc(clause.says)}${clause.means ? formaldefBlock(clause.means) : ''}`,
        refused,
      ];
    });
}

/** One group of clauses: its kind, the toggle of their formaldefs, and what the group says, aligned right; then the clauses as a table. */
function clauseGroup(operation: OperationView, kind: ClauseKind): string {
  const rows = clauseRows(operation, kind);
  if (!rows.length) return '';
  const refusals = PRE.includes(kind);
  const shown = refusals ? rows : rows.map((row) => row.slice(0, 2));
  const toggle = '<button type="button" class="fd-toggle" aria-expanded="false" title="Show or hide the formaldef of each clause">formaldef</button>';
  const heading = `<h3 class="group"><span>${esc(kind)} ${toggle}</span><span class="m s">${esc(GROUP[kind])}</span></h3>`;
  const widths = refusals ? ['3%', '67%', '30%'] : ['3%', '97%'];
  return `<section class="clause-group">${heading}${table(refusals ? ['', 'Refused when'] : ['', ''], shown, widths)}</section>`;
}

/** A main section of a page: its title, and its content, which the toggle at the top of the page collapses. */
const fold = (title: string, content: string): string => `<details class="fold" open><summary class="fold-title">${esc(title)}</summary>${content}</details>`;

/** The columns of the examples and of the counterexamples: the same widths, so the two tables line up. */
const CASE_COLUMNS = ['20%', '16%', '26%', '18%', '20%'];

function examplesTable(operation: OperationView): string {
  const examples = operation.cases.filter((kase) => kase.kind === 'example');
  if (!examples.length) return '<p class="sub">No example.</p>';
  const rows = examples.map((kase) => [esc(kase.when), callerOf(kase), sentOf(kase), answeredOf(kase), kase.and.map((one) => esc(one.says)).join('<br>')]);
  return table(['Example', 'Caller', 'Sends', 'Answers', 'Also shows'], rows, CASE_COLUMNS);
}

function counterexamplesTable(operation: OperationView): string {
  const counterexamples = operation.cases.filter((kase) => kase.kind === 'counterexample');
  if (!counterexamples.length) return '<p class="sub">No counterexample.</p>';
  const rows = counterexamples.map((kase) => [esc(kase.when), callerOf(kase), sentOf(kase), answeredOf(kase), esc(kase.for ?? '')]);
  return table(['Counterexample', 'Caller', 'Sends', 'Answers', 'Refuses'], rows, CASE_COLUMNS);
}

/** One side of the input or the output: its declaration, highlighted as Elo, with no heading. */
const typeSide = (label: string, type: TypeView | undefined): string => {
  if (!type) return `<section aria-label="${label}"><p class="m">nothing</p></section>`;
  const declaration = type.declaration ? elo(type.declaration) : `<p class="sub">${esc(type.name)}: not declared in types.elo.</p>`;
  return `<section aria-label="${label}">${declaration}</section>`;
};

/** The input and the output of the operation, side by side, with an arrow from one to the other. */
const ioBlock = (operation: OperationView): string =>
  `<div class="io">${typeSide('Input', operation.input)}<span class="arrow" aria-hidden="true">→</span>${typeSide('Output', operation.output)}</div>`;

/** Where the run of the operation is told: its tests page, under Tests. Nothing of the result is said here. */
const testsLink = (operation: OperationView): string => link(`#test-${operation.id}`, 'Results of the last run');

function operationPage(operation: OperationView): Page {
  const gaps = operation.gaps.length ? fold('Gaps', `<p class="sub">What no case shows, or no counterexample violates.</p>${list(operation.gaps.map((gap) => `<span class="m">· ${esc(gap)}</span>`))}`) : '';
  const kind = operation.observes ? 'Observation: it only reads, so it is checked to change nothing' : 'Operation';
  const body = `<div class="page-top">${crumbs(link('#home', 'Specification'), link(`#area-${operation.area}`, AREA_TITLE(operation.area)))}<button type="button" class="fold-all" aria-expanded="true">Collapse all</button></div>
    <h1 class="code">${esc(operation.name)}</h1>
    ${operation.description ? `<p class="lead">${esc(operation.description)}</p>` : ''}
    <dl class="meta">${row('Performed by', esc(operation.agent))}${row('Route', `<span class="mono">${esc(operation.entry)}</span>`)}${row('Kind', esc(kind))}${row('Input', esc(operation.input?.name ?? 'nothing'))}${row('Output', esc(operation.output?.name ?? 'nothing'))}${row('Specification', `<span class="mono">${esc(operation.file)}</span>`)}${row('Tests', testsLink(operation))}</dl>
    ${fold('Input and output', ioBlock(operation))}
    ${fold('Clauses', KINDS.map((group) => clauseGroup(operation, group)).join(''))}
    ${fold('Examples', examplesTable(operation))}
    ${fold('Counterexamples', counterexamplesTable(operation))}
    ${gaps}`;
  return { id: `op-${operation.id}`, kind: 'Operation', title: operation.name, body };
}

/** The columns of every table of predicates and functions: the same widths, wherever they are. */
/** The toggle of the formaldefs of a section: the same as the one of a group of clauses. */
const FORMAL_TOGGLE = '<button type="button" class="fd-toggle" aria-expanded="false" title="Show or hide the formaldef of each one">formaldef</button>';

/** One row of a definition, or of a condition: its cells, then its formaldef, folded, across the whole table. */
type Formal = { cells: string[]; formal: string };

const definitionItems = (items: Definition[]): Formal[] => items.map((one) => ({
  cells: [`<span class="mono">${esc(one.name)}${one.parameters.length ? `(${esc(one.parameters.join(', '))})` : ''}</span>`, ''],
  formal: one.means,
}));

const conditionItems = (items: Condition[]): Formal[] => items.map((one) => {
  const violated = one.violated ? `<br><span class="m s">Violated as <b>${esc(one.violated.actor)}</b>: <span class="mono">${one.violated.then.status}${one.violated.then.code ? ` ${esc(one.violated.then.code)}` : ''}</span></span>` : '';
  return { cells: [`<span class="sentence">${esc(one.says)}</span>${violated}`, ''], formal: one.means };
});

/** A section of definitions or conditions: its name with the toggle of their formaldefs, and the table, two columns of the same widths everywhere. */
function formalSection(level: 'h2' | 'h3', title: string, items: Formal[]): string {
  if (!items.length) return `<${level}>${esc(title)}</${level}><p class="sub">None.</p>`;
  const heading = `<${level} class="group"><span>${esc(title)} ${FORMAL_TOGGLE}</span><span class="m s">${plural(items.length, 'entry')}</span></${level}>`;
  const rows = items.map((one) => `<tr>${one.cells.map((cell) => `<td>${cell}</td>`).join('')}</tr><tr class="formal-row"><td colspan="2"><div class="clause-formaldef">${elo(one.formal)}</div></td></tr>`).join('');
  return `<section class="clause-group">${heading}<div class="scroll"><table class="t"><colgroup><col style="width:30%"><col style="width:70%"></colgroup><tbody>${rows}</tbody></table></div></section>`;
}

const wordsOf = (title: string, predicates: Definition[], functions: Definition[]): string => `<h2>${esc(title)}</h2>
  ${formalSection('h3', 'Predicates', definitionItems(predicates))}
  ${formalSection('h3', 'Functions', definitionItems(functions))}`;

function wordsPage(wiki: Wiki): Page {
  const none = '<p class="sub">None.</p>';
  const shared = (kind: Definition['kind']): Definition[] => wiki.predicates.concat(wiki.functions).filter((one) => one.area === '_shared' && one.kind === kind);
  const body = `<h1>Words</h1>
    <p class="lead">What the sentences are written with, area by area, as the files keep them: the predicates, true or false of the state, and the functions, which give something of it.</p>
    ${wordsOf('Shared by every area', shared('predicate'), shared('function'))}
    ${formalSection('h3', 'Reusable Pre/Post conditions', conditionItems(wiki.conditions.filter((one) => one.area === '_shared')))}
    ${wiki.areas.map((area) => wordsOf(AREA_TITLE(area.id), area.predicates, area.functions)).join('')}
`;
  return { id: 'words', kind: 'Words', title: 'Words', body };
}

function statePage(wiki: Wiki): Page {
  const state = table(['State', 'Route', 'Type'], wiki.state.map((one) => [esc(one.name), `<span class="mono">${esc(one.route)}</span>`, esc(one.type ?? '')]));
  const relations = wiki.relations.length
    ? table(['Relation', 'Table', 'Key', 'Attributes'], wiki.relations.map((one) => [esc(one.name), `<span class="mono">${esc(one.table)}</span>`, esc(one.key.join(', ')), esc(one.attributes.join(', '))]))
    : '<p class="sub">None: every observation is behind the front door.</p>';
  const body = `<h1>State and world</h1>
    <p class="lead">What is observed, by the routes that tell it, and what the runner knows. Values of the world are not shown: some of them are secrets.</p>
    <h2>State</h2>${state}
    <h2>Relations</h2>${relations}
    <h2>Actors</h2>${list(wiki.actors.map((name) => `<span class="mono">${esc(name)}</span>`))}
    <h2>World</h2>${list(wiki.worldKeys.map((name) => `<span class="mono">${esc(name)}</span>`))}`;
  return { id: 'state', kind: 'State', title: 'State and world', body };
}

function typesPage(wiki: Wiki): Page {
  const body = `<h1>Types</h1><p class="lead">The data exchanged, as the suite declares it in its <span class="mono">types.elo</span> files.</p>${wiki.types.trim() ? elo(wiki.types) : '<p class="sub">None.</p>'}`;
  return { id: 'types', kind: 'Types', title: 'Types', body };
}

/** The pages of the specification, in the order the navigation shows them. */
export function specPagesOf(wiki: Wiki): Page[] {
  return [overviewPage(wiki), ...wiki.areas.map(areaPage), ...wiki.operations.map(operationPage), wordsPage(wiki), statePage(wiki), typesPage(wiki)];
}

