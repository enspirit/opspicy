// The pages of the specification, as HTML sections: one per page, each with its own id, and
// every citizen at home on one of them, under an anchor of its own. What the suite says, and
// nothing of a run: that is in tests.ts. Pure: the wiki is given, markup is what comes out.
import { isA } from '../suite.ts';
import type { Agent, Condition, Definition, Type } from '../suite.ts';
import type { Refs } from './elo.ts';
import { citizens, elo, esc, inline, link, list, markdown, mono, plural, said } from './html.ts';
import type { Shown } from './html.ts';
import { areaTitle, crumbs, operationPage } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf } from './wiki.ts';
import type { AreaView, OperationView, Wiki } from './wiki.ts';

/**
 * What a page says first: what the specification says of its system on that matter, when it says
 * something, and how opspicy reads the page, which then follows, quieter.
 */
const introOf = (domain: string | undefined, how: string): string =>
  domain ? `<div class="prose lead">${markdown(domain)}</div><p class="sub how">${esc(how)}</p>` : `<p class="lead">${esc(how)}</p>`;

const tile = (value: number | string, label: string): string => `<div class="tile"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
const WIDTHS = ['30%', '70%'];

/** The problems of the specification, when it cannot be read: what follows may be incomplete. */
function problemsOf(wiki: Wiki): string {
  if (!wiki.problems.length) return '';
  return `<div class="prob"><p><b>The specification cannot be read</b>, so what follows may be incomplete.</p>${list(wiki.problems.map(esc), 'code')}</div>`;
}

const count = (operations: OperationView[]): { clauses: number; examples: number; counterexamples: number } => {
  const cases = operations.flatMap((one) => one.cases);
  return { clauses: operations.reduce((sum, one) => sum + one.clauses.length, 0), examples: cases.filter((one) => one.kind === 'example').length, counterexamples: cases.filter((one) => one.kind === 'counterexample').length };
};

function overviewPage(wiki: Wiki): Page {
  const all = count(wiki.operations);
  const tiles = [tile(wiki.operations.length, 'operations'), tile(all.clauses, 'clauses'), tile(all.examples, 'examples'), tile(all.counterexamples, 'counterexamples')];
  const areas = wiki.areas.map((area): Shown => {
    const of = count(area.operations);
    return listed('home', idOf('area', area.name), { source: area.source, name: '', description: said(area.description) }, link(`#${idOf('area', area.name)}`, areaTitle(area.name)), [String(area.operations.length), String(of.clauses), String(of.examples), String(of.counterexamples)]);
  });
  const { system } = wiki;
  const how = 'What each operation of the system promises, area by area. Every name is a page or leads to one: follow the links. The results of the last run are under Tests.';
  const lead = system.description ?? how;
  const intro = system.description || system.about ? `${system.description ? `<p class="lead">${inline(system.description)}</p>` : ''}${system.about ? `<div class="prose">${markdown(system.about)}</div>` : ''}<p class="sub how">${esc(how)}</p>` : `<p class="lead">${esc(how)}</p>`;
  const body = `<h1>${esc(system.name ?? 'Specification')}</h1>
    ${intro}
    ${problemsOf(wiki)}
    <div class="tiles">${tiles.join('')}</div>
    ${citizens('Areas', areas, { columns: ['Area', '', 'Operations', 'Clauses', 'Examples', 'Counterexamples'], widths: ['14%', '46%', '10%', '10%', '10%', '10%'] })}`;
  return { id: 'home', kind: 'Specification', title: system.name ?? 'Specification', said: lead, ...(system.source ? { source: system.source } : {}), body };
}

/**
 * A row that lists a citizen at home elsewhere, on the page of that id: it says where its home is,
 * leads there by its name, and shows its formaldef here too, so that reading it never depends on
 * following the link.
 */
const listed = (page: string, home: string, shown: Shown, name: string, more: string[]): Shown => ({ ...shown, id: `${page}-${home}`, home, name, more });

/** An operation, where a page lists it: its name leads to its own page. */
const operationListed = (page: string, one: OperationView, more: string[]): Shown =>
  listed(page, idOf('op', one.name), { source: one.source, name: '', description: said(one.description) }, link(`#${idOf('op', one.name)}`, one.name), more);

/** A predicate or a function, as a citizen: its name with what it is given, its description, its formaldef in Elo. */
const definitionShown = (one: Definition, refs: Refs): Shown => {
  const id = idOf(one.kind, one.name);
  return { id, source: one.source, name: mono(`${one.name}${one.parameters.length ? `(${one.parameters.join(', ')})` : ''}`), description: said(one.description), formaldef: elo(one.formaldef, refs, { self: id, given: one.parameters }) };
};

/** A condition, as a citizen: the sentence is its description, and its name is where it stands. */
function conditionShown(one: Condition, refs: Refs): Shown {
  const violated = one.violated ? `<br><span class="m s">Violated as ${link(`#${idOf('actor', one.violated.actor)}`, one.violated.actor)}: ${mono(`${one.violated.then.status}${one.violated.then.code ? ` ${one.violated.then.code}` : ''}`)}</span>` : '';
  return { id: idOf('condition', one.name), source: one.source, name: mono(one.name), description: `<span class="sentence">${said(one.description)}</span>${violated}`, formaldef: elo(one.formaldef, refs) };
}

/** A type, as a citizen: the comment above it is its description, and its declaration its formaldef. */
const typeShown = (one: Type, refs: Refs): Shown => {
  const id = idOf('type', one.name);
  return { id, source: one.source, name: mono(one.name), description: said(one.description), formaldef: elo(`${one.name} = ${one.formaldef}`, refs, { self: id }) };
};

function areaPage(area: AreaView, refs: Refs): Page {
  const id = idOf('area', area.name);
  const operations = area.operations.map((one) => operationListed(id, one, [mono(`${one.entry.method} ${one.entry.path}`), esc(one.observes ? 'Observation' : 'Operation'), link(`#${idOf('agent', one.agent)}`, one.agent)]));
  const body = `${crumbs(link('#home', 'Specification'))}<h1>${esc(areaTitle(area.name))}</h1>
    <p class="lead">${said(area.description)}</p>
    <p class="sub">${esc(plural(area.operations.length, 'operation'))}, from ${mono(`${area.name}/`)}.</p>
    ${citizens('Operations', operations, { columns: ['Operation', '', 'Route', 'Kind', 'Performed by'], widths: ['20%', '40%', '22%', '9%', '9%'] })}
    ${citizens('Predicates', area.predicates.map((one) => definitionShown(one, refs)), { widths: WIDTHS })}
    ${citizens('Functions', area.functions.map((one) => definitionShown(one, refs)), { widths: WIDTHS })}
    ${citizens('Conditions', area.conditions.map((one) => conditionShown(one, refs)), { widths: WIDTHS })}
    ${citizens('Types', area.types.map((one) => typeShown(one, refs)), { widths: WIDTHS })}`;
  return { id, kind: 'Area', title: areaTitle(area.name), source: area.source, said: area.description, area: area.name, quote: area.description, body };
}

/** What an agent performs: the operations that name it, and those that name an agent it also is. */
const performedBy = (agent: Agent, { agents, operations }: Wiki): OperationView[] => operations.filter((one) => isA(agents, agent.name, one.agent));

/** An agent, on a page of its own: what it is, who of the actors is one, and what it performs, itself or as an agent it also is. */
function agentPage(agent: Agent, wiki: Wiki): Page {
  const actors = wiki.actors.filter((one) => isA(wiki.agents, one.is, agent.name)).map((one) => link(`#${idOf('actor', one.name)}`, one.name));
  const id = idOf('agent', agent.name);
  const as = (one: OperationView): string => (one.agent === agent.name ? '' : link(`#${idOf('agent', one.agent)}`, one.agent));
  const performed = performedBy(agent, wiki).map((one) => operationListed(id, one, [link(`#${idOf('area', one.area)}`, areaTitle(one.area)), as(one)]));
  const body = `${crumbs(link('#home', 'Specification'), link('#agents', 'Agents'))}<h1>${esc(agent.name)}</h1>
    <p class="lead">${said(agent.description)}</p>
    <dl class="meta"><dt>Is also</dt><dd>${agent.is ? link(`#${idOf('agent', agent.is)}`, agent.is) : '<span class="m">nothing else</span>'}</dd><dt>Actors</dt><dd>${actors.join(', ') || '<span class="m">none</span>'}</dd></dl>
    ${citizens('Performs', performed, { columns: ['Operation', '', 'Area', 'As'], widths: ['22%', '52%', '13%', '13%'] })}`;
  return { id, kind: 'Agent', title: agent.name, nav: 'agents', source: agent.source, said: agent.description, quote: agent.description, body };
}

function agentsPage(wiki: Wiki): Page {
  const agents = wiki.agents.map((one) => listed('agents', idOf('agent', one.name), { source: one.source, name: '', description: said(one.description) }, link(`#${idOf('agent', one.name)}`, one.name), [one.is ? link(`#${idOf('agent', one.is)}`, one.is) : '', String(performedBy(one, wiki).length)]));
  const actors = wiki.actors.map((one): Shown => ({ id: idOf('actor', one.name), source: one.source, name: mono(one.name), description: said(one.description), more: [link(`#${idOf('agent', one.is)}`, one.is), one.signsIn ? 'signs in' : '<span class="m">not signed in</span>'] }));
  const lead = 'Who performs the operations, and who of the Backgrounds calls in a case. What an actor signs in with is not shown.';
  const body = `<h1>Agents and actors</h1>
    ${introOf(wiki.system.agents, lead)}
    ${citizens('Agents', agents, { columns: ['Agent', '', 'Is also', 'Operations'], widths: ['16%', '60%', '12%', '12%'] })}
    ${citizens('Actors', actors, { columns: ['Actor', '', 'Is', ''], widths: ['16%', '60%', '12%', '12%'] })}`;
  return { id: 'agents', kind: 'Agents', title: 'Agents and actors', said: lead, body };
}

/** A word or a type, where an index names it: its name leads to where it is at home, in its area, and its formaldef is here too. */
const indexed = (page: string, shown: Shown, one: { name: string; area: string }): Shown =>
  listed(page, shown.id ?? '', shown, `<a class="mono" href="#${esc(shown.id ?? '')}">${esc(one.name)}</a>`, [link(`#${idOf('area', one.area)}`, areaTitle(one.area))]);
const INDEX = { columns: ['', '', 'Area'], widths: ['28%', '58%', '14%'] };

function wordsPage(wiki: Wiki): Page {
  const of = <T>(pick: (area: AreaView) => T[]): T[] => wiki.areas.flatMap(pick);
  const definitions = (all: Definition[]): Shown[] => all.map((one) => indexed('words', definitionShown(one, wiki.refs), one));
  const lead = 'What the sentences are written with: the predicates, true or false of the state, the functions, which give something of it, and the conditions, which several operations say in the same words. Each is at home in its area: its name leads there.';
  const glossary = wiki.system.glossary.map((one): Shown => ({ id: idOf('term', one.name), source: one.source, name: `<b>${esc(one.name)}</b>`, description: inline(one.description) }));
  const body = `<h1>Words</h1>
    ${glossary.length ? `<p class="lead">The terms of the domain, then ${esc(lead.charAt(0).toLowerCase())}${esc(lead.slice(1))}</p>` : `<p class="lead">${esc(lead)}</p>`}
    ${glossary.length ? citizens('Glossary', glossary, { widths: WIDTHS }) : ''}
    ${citizens('Predicates', definitions(of((area) => area.predicates)), INDEX)}
    ${citizens('Functions', definitions(of((area) => area.functions)), INDEX)}
    ${citizens('Conditions', of((area) => area.conditions).map((one) => indexed('words', conditionShown(one, wiki.refs), one)), INDEX)}`;
  return { id: 'words', kind: 'Words', title: 'Words', said: lead, body };
}

function typesPage(wiki: Wiki): Page {
  const types = wiki.areas.flatMap((area) => area.types).sort((a, b) => a.name.localeCompare(b.name));
  const body = `<h1>Types</h1>${introOf(wiki.system.types, 'The data exchanged, as the areas declare it in their types.elo. Each is at home in its area: its name leads there.')}
    ${citizens('Types', types.map((one) => indexed('types', typeShown(one, wiki.refs), one)), INDEX)}`;
  return { id: 'types', kind: 'Types', title: 'Types', said: 'The data exchanged, as the areas declare it in their types.elo.', body };
}

function statePage(wiki: Wiki): Page {
  const state = wiki.state.map((one): Shown => ({ id: idOf('state', one.name), source: one.source, name: mono(one.name), description: said(one.description), more: [mono(`GET ${one.path}`), one.type ? link(`#${idOf('type', one.type)}`, one.type) : ''] }));
  const relations = wiki.relations.map((one): Shown => ({ id: idOf('relation', one.name), source: one.source, name: mono(`db.${one.name}`), description: said(one.description), more: [mono(one.table), esc(one.key.join(', ')), esc(one.attributes.join(', '))] }));
  const backgrounds = wiki.backgrounds.map((one): Shown => ({ id: idOf('background', one.name), source: one.source, name: mono(one.name), description: said(one.description) }));
  const lead = 'What is observed, by the routes that tell it and behind them; where a case starts; and what the runner knows. Values of the world are not shown: some of them are secrets.';
  const body = `<h1>State and world</h1>
    ${introOf(wiki.system.state, lead)}
    ${citizens('State', state, { columns: ['State', '', 'Route', 'Type'], widths: ['12%', '48%', '26%', '14%'] })}
    ${citizens('Relations', relations, { columns: ['Relation', '', 'Table', 'Key', 'Attributes'], widths: ['14%', '40%', '12%', '8%', '26%'] })}
    ${citizens('Backgrounds', backgrounds, { columns: ['Background', ''], widths: ['16%', '84%'] })}
    <h2>World</h2>${list(wiki.worldKeys.map(mono)) || '<p class="sub">Nothing but its actors.</p>'}`;
  return { id: 'state', kind: 'State', title: 'State and world', said: lead, body };
}

/** The pages of the specification, in the order the navigation shows them. */
export function specPagesOf(wiki: Wiki): Page[] {
  const around = { types: new Map(wiki.areas.flatMap((area) => area.types).map((one) => [one.name, one])), conditions: wiki.areas.flatMap((area) => area.conditions), refs: wiki.refs };
  return [overviewPage(wiki), ...wiki.areas.map((area) => areaPage(area, wiki.refs)), ...wiki.operations.map((one) => operationPage(one, around)), agentsPage(wiki), ...wiki.agents.map((one) => agentPage(one, wiki)), wordsPage(wiki), typesPage(wiki), statePage(wiki)];
}
