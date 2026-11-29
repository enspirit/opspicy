// The page of an operation: what it is, its input and its output, its clauses, its examples and
// its counterexamples. What the suite says, and nothing of a run: that is in tests.ts.
// Pure: the wiki is given, markup is what comes out.
import { PRE, SAID, isForType, sameSentence } from '../suite.ts';
import type { Clause, ClauseKind, Condition, Type } from '../suite.ts';
import { shown } from '../variables.ts';
import type { Ref, Variables } from '../variables.ts';
import { requestOf } from './calls.ts';
import { eloHtml } from './elo.ts';
import type { Refs } from './elo.ts';
import { jsonHtml } from './json.ts';
import { citizens, compact, elo, esc, link, list, markOf, mono, said } from './html.ts';
import type { Shown } from './html.ts';
import { idOf, violating } from './wiki.ts';
import type { CaseView, OperationView } from './wiki.ts';

export interface Page {
  id: string;
  /** What kind of page, for the search. */
  kind: string;
  title: string;
  /** The entry of the sidebar it is under, when it has none of its own: the page of its area, of the tests. */
  nav?: string;
  /** Where the citizen it is the page of is written. */
  source?: string;
  /** What it says of itself, as text: what the search reads beside its title. */
  said?: string;
  /** Of the page of a citizen: its area, and its description as written. */
  area?: string;
  quote?: string;
  body: string;
}

/** What each group of clauses says: what is, and what is required, before and after the call. */
const GROUP: Record<ClauseKind, string> = {
  DomPre: 'Before the call, of the domain',
  ReqPre: 'Before the call, required of it',
  DomPost: 'After the call, of the domain',
  ReqPost: 'After the call, required of it',
  ReqTrig: 'When it is performed without being asked',
  and: 'What one example alone also shows',
};

export const crumbs = (...parts: string[]): string => `<p class="crumb">${parts.join('<span aria-hidden="true">›</span>')}</p>`;
export const areaTitle = (name: string): string => (name === '_shared' ? 'Shared' : name.charAt(0).toUpperCase() + name.slice(1));
const row = (label: string, value: string): string => `<dt>${esc(label)}</dt><dd>${value}</dd>`;
/** State variables, each as it is named and leading to its row of the State page: `boards`, `board(input.id).name`. */
export const variablesLinked = (refs: Ref[], state: Variables['state']): string => refs.map((ref) => `<a class="mono" href="#${esc(idOf('state', ref.variable))}">${esc(shown(ref, { state }))}</a>`).join(', ') || '<span class="m">none</span>';
/** The same, of an operation: a list its file does not say is derived, and says so. */
const statesOf = (refs: Ref[], said: boolean, state: Variables['state']): string =>
  `${variablesLinked(refs, state)}${said ? '' : ' <span class="m s" title="Not said by its file: derived from the formaldefs of its clauses">· derived</span>'}`;
const typeLink = (name: string | undefined): string => (name ? link(`#${idOf('type', name)}`, name) : '<span class="m">nothing</span>');

/** Who calls, and from which Background: a name for a table cell, each leading to who and what it is. */
export const callerOf = (kase: CaseView): string => {
  const who = kase.given.actor ? link(`#${idOf('actor', kase.given.actor)}`, kase.given.actor) : '<span class="m">nobody</span>';
  return kase.given.seed ? `${who}<br><span class="m s">${link(`#${idOf('background', kase.given.seed)}`, kase.given.seed)}</span>` : who;
};

/** What a case sends, as a cell: its data, or the Elo expression that gives it. */
export const sentOf = (kase: CaseView, refs?: Refs): string =>
  typeof kase.input === 'string' ? `<code class="elo">${eloHtml(kase.input, refs)}</code>` : `<span class="mono">${kase.input === null || kase.input === undefined ? 'nothing' : jsonHtml(compact(kase.input))}</span>`;

/** What a case is answered, as a cell: its status, and the code of a refusal. */
export const answeredOf = (kase: CaseView): string => mono(`${kase.then.status}${kase.then.code ? ` ${kase.then.code}` : ''}`);

/** A clause, as a citizen: its mark for a name, its sentence, its formaldef, and where a condition gives it, the way there. */
function clauseShown(operation: OperationView, clause: Clause, { conditions, refs }: Around): Shown {
  const shared = clause.from === 'shared' ? conditions.find((one) => sameSentence(one.description, clause.description)) : undefined;
  const origin = shared ? ` <a class="m s" href="#${esc(idOf('condition', shared.name))}">condition</a>` : '';
  const against = PRE.includes(clause.kind) ? violating(operation, clause.description) : [];
  const refused = against.length ? against.map((kase) => said(kase.description)).join('<br>') : '<span class="m">none</span>';
  return { id: idOf('clause', clause.name), source: clause.source, name: markOf(clause), description: `${said(clause.description)}${origin}`, formaldef: clause.formaldef ? elo(clause.formaldef, refs) : undefined, more: PRE.includes(clause.kind) ? [refused] : [] };
}

/** One group of clauses, as citizens: before the call, with the counterexamples that refuse each. */
function clauseGroup(operation: OperationView, kind: ClauseKind, around: Around): string {
  const clauses = operation.clauses.filter((one) => one.kind === kind);
  if (!clauses.length) return '';
  const pre = PRE.includes(kind);
  return citizens(kind, clauses.map((clause) => clauseShown(operation, clause, around)), { level: 'h3', note: GROUP[kind], columns: pre ? ['', '', 'Refused when'] : [], widths: pre ? ['3%', '67%', '30%'] : ['3%', '97%'] });
}

/** A main section of a page: its title, and its content, which the toggle at the top of the page collapses. */
const fold = (title: string, content: string): string => `<details class="fold" open><summary class="fold-title">${esc(title)}</summary>${content}</details>`;

/** What one example alone also shows: each sentence with its mark, at an address of its own as any clause has, then with what decides it. */
const alsoShown = (kase: CaseView): string =>
  kase.and.map((clause) => `<span class="also" id="${esc(idOf('clause', clause.name))}"${clause.source ? ` data-source="${esc(clause.source)}"` : ''}>${markOf(clause)} ${said(clause.description)}</span>`).join('<br>');
const alsoDecided = (kase: CaseView, refs: Refs): string => kase.and.filter((clause) => clause.formaldef).map((clause) => `<p class="m s">${said(clause.description)}</p>${elo(clause.formaldef ?? '', refs)}`).join('');

/** The columns of the examples and of the counterexamples: the same widths, so the two tables line up. */
const CASE_WIDTHS = ['24%', '14%', '26%', '14%', '22%'];

function casesShown(operation: OperationView, kind: CaseView['kind'], refs: Refs): string {
  const cases = operation.cases.filter((kase) => kase.kind === kind);
  const example = kind === 'example';
  if (!cases.length) return `<p class="sub">No ${kind}.</p>`;
  const shown = cases.map((kase): Shown => ({
    id: idOf('case', kase.name),
    source: kase.source,
    request: JSON.stringify(requestOf(operation, kase)),
    name: `${said(kase.description)}${kase.generated ? '<br><span class="m s">from a condition</span>' : ''}`,
    description: callerOf(kase),
    formaldef: alsoDecided(kase, refs) || undefined,
    more: [sentOf(kase, refs), answeredOf(kase), example ? alsoShown(kase) : isForType(operation, kase) ? `what is not ${typeLink(operation.input)}` : said(kase.for ?? '')],
  }));
  return citizens(example ? 'Examples' : 'Counterexamples', shown, { level: 'h3', columns: ['When', 'Caller', 'Sends', 'Answers', example ? 'Also shows' : 'Refuses'], widths: CASE_WIDTHS, note: `${cases.length} of them` });
}

/** One side of the input or the output: what the type is, and its declaration, highlighted as Elo. */
function typeSide(label: string, name: string | undefined, { types, refs }: Around): string {
  const type = name ? types.get(name) : undefined;
  if (!name) return `<section aria-label="${label}"><p class="m">nothing</p></section>`;
  if (!type) return `<section aria-label="${label}"><p class="sub">${esc(name)}: not declared in a types.elo.</p></section>`;
  return `<section aria-label="${label}"><p class="sub">${said(type.description)}</p>${elo(`${type.name} = ${type.formaldef}`, refs, { self: idOf('type', type.name) })}</section>`;
}

/** What the page of an operation reads beside the operation: the types by their name, and the conditions its clauses may say. */
export interface Around {
  types: Map<string, Type>;
  conditions: Condition[];
  /** The state variables, as a reference names them. */
  state: Variables['state'];
  /** What a name in a formaldef leads to. */
  refs: Refs;
}

export function operationPage(operation: OperationView, around: Around): Page {
  const gaps = operation.gaps.length ? fold('Gaps', `<p class="sub">The transition the operation does not say, what no case shows, or no counterexample violates.</p>${list(operation.gaps.map((gap) => `<span class="m">· ${esc(gap)}</span>`))}`) : '';
  const kind = operation.observes ? 'Observation: it only reads, so it is checked to change nothing' : 'Operation';
  const { reach } = operation;
  const meta = [row('Performed by', link(`#${idOf('agent', operation.agent)}`, operation.agent)), row('Route', mono(`${operation.entry.method} ${operation.entry.path}`)), row('Kind', esc(kind)), row('Input', typeLink(operation.input)), row('Output', typeLink(operation.output)), row('Monitors', statesOf(reach.monitors, reach.said.monitors, around.state)), row('Controls', statesOf(reach.controls, reach.said.controls, around.state)), row('Specification', mono(operation.file)), row('Tests', link(`#${idOf('test', operation.name)}`, 'Results of the last run'))];
  const io = `<div class="io">${typeSide('Input', operation.input, around)}<span class="arrow" aria-hidden="true">→</span>${typeSide('Output', operation.output, around)}</div>`;
  const body = `<div class="page-top">${crumbs(link('#home', 'Specification'), link(`#${idOf('area', operation.area)}`, areaTitle(operation.area)))}<button type="button" class="fold-all" aria-expanded="true">Collapse all</button></div>
    <h1 class="code">${esc(operation.name)}</h1>
    <p class="lead">${said(operation.description)}</p>
    <dl class="meta">${meta.join('')}</dl>
    ${fold('Input and output', io)}
    ${fold('Clauses', SAID.map((group) => clauseGroup(operation, group, around)).join(''))}
    ${fold('Cases', `${casesShown(operation, 'example', around.refs)}${casesShown(operation, 'counterexample', around.refs)}`)}
    ${gaps}`;
  return { id: idOf('op', operation.name), kind: operation.observes ? 'Observation' : 'Operation', title: operation.name, nav: idOf('area', operation.area), source: operation.source, said: `${operation.description} ${operation.entry.method} ${operation.entry.path}`, area: operation.area, quote: operation.description, body };
}
