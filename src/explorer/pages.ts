// The pages of the specification, as HTML sections: one per page, each with its own id, and
// every citizen at home on one of them, under an anchor of its own. What the suite says, and
// nothing of a run: that is in tests.ts. Pure: the wiki is given, markup is what comes out.
import type { Agent, Citizen, Condition, Definition, Type } from '../suite.ts';
import { citizens, elo, esc, link, list, mono, plural, said } from './html.ts';
import type { Shown } from './html.ts';
import { areaTitle, crumbs, operationPage } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf } from './wiki.ts';
import type { AreaView, OperationView, Wiki } from './wiki.ts';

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
    return { name: link(`#${idOf('area', area.name)}`, areaTitle(area.name)), description: said(area.description), more: [String(area.operations.length), String(of.clauses), String(of.examples), String(of.counterexamples)] };
  });
  const body = `<h1>Specification</h1>
    <p class="lead">What each operation of the system promises, area by area. Every name is a page or leads to one: follow the links. The results of the last run are under Tests.</p>
    ${problemsOf(wiki)}
    <div class="tiles">${tiles.join('')}</div>
    ${citizens('Areas', areas, { columns: ['Area', '', 'Operations', 'Clauses', 'Examples', 'Counterexamples'], widths: ['14%', '46%', '10%', '10%', '10%', '10%'] })}`;
  return { id: 'home', kind: 'Specification', title: 'Specification', body };
}

/** A predicate or a function, as a citizen: its name with what it is given, its description, its formaldef in Elo. */
const definitionShown = (one: Definition): Shown => ({ id: idOf(one.kind, one.name), name: mono(`${one.name}${one.parameters.length ? `(${one.parameters.join(', ')})` : ''}`), description: said(one.description), formaldef: elo(one.formaldef) });

/** A condition, as a citizen: the sentence is its description, and its name is where it stands. */
function conditionShown(one: Condition): Shown {
  const violated = one.violated ? `<br><span class="m s">Violated as ${link(`#${idOf('actor', one.violated.actor)}`, one.violated.actor)}: ${mono(`${one.violated.then.status}${one.violated.then.code ? ` ${one.violated.then.code}` : ''}`)}</span>` : '';
  return { id: idOf('condition', one.name), name: mono(one.name), description: `<span class="sentence">${said(one.description)}</span>${violated}`, formaldef: elo(one.formaldef) };
}

/** A type, as a citizen: the comment above it is its description, and its declaration its formaldef. */
const typeShown = (one: Type): Shown => ({ id: idOf('type', one.name), name: mono(one.name), description: said(one.description), formaldef: elo(`${one.name} = ${one.formaldef}`) });

function areaPage(area: AreaView): Page {
  const operations = area.operations.map((one): Shown => ({ name: link(`#${idOf('op', one.name)}`, one.name), description: said(one.description), more: [mono(`${one.entry.method} ${one.entry.path}`), esc(one.observes ? 'Observation' : 'Operation'), link(`#${idOf('agent', one.agent)}`, one.agent)] }));
  const body = `${crumbs(link('#home', 'Specification'))}<h1>${esc(areaTitle(area.name))}</h1>
    <p class="lead">${said(area.description)}</p>
    <p class="sub">${esc(plural(area.operations.length, 'operation'))}, from ${mono(`${area.name}/`)}.</p>
    ${citizens('Operations', operations, { columns: ['Operation', '', 'Route', 'Kind', 'Performed by'], widths: ['20%', '40%', '22%', '9%', '9%'] })}
    ${citizens('Predicates', area.predicates.map(definitionShown), { widths: WIDTHS })}
    ${citizens('Functions', area.functions.map(definitionShown), { widths: WIDTHS })}
    ${citizens('Conditions', area.conditions.map(conditionShown), { widths: WIDTHS })}
    ${citizens('Types', area.types.map(typeShown), { widths: WIDTHS })}`;
  return { id: idOf('area', area.name), kind: 'Area', title: areaTitle(area.name), body };
}

/** An agent, on a page of its own: what it is, who of the Backgrounds is one, and what it performs. */
function agentPage(agent: Agent, wiki: Wiki): Page {
  const actors = wiki.actors.filter((one) => one.is === agent.name).map((one) => link(`#${idOf('actor', one.name)}`, one.name));
  const performed = wiki.operations.filter((one) => one.agent === agent.name).map((one): Shown => ({ name: link(`#${idOf('op', one.name)}`, one.name), description: said(one.description), more: [link(`#${idOf('area', one.area)}`, areaTitle(one.area))] }));
  const body = `${crumbs(link('#home', 'Specification'), link('#agents', 'Agents'))}<h1>${esc(agent.name)}</h1>
    <p class="lead">${said(agent.description)}</p>
    <dl class="meta"><dt>Is also</dt><dd>${agent.is ? link(`#${idOf('agent', agent.is)}`, agent.is) : '<span class="m">nothing else</span>'}</dd><dt>Actors</dt><dd>${actors.join(', ') || '<span class="m">none</span>'}</dd></dl>
    ${citizens('Performs', performed, { columns: ['Operation', '', 'Area'], widths: ['24%', '62%', '14%'] })}`;
  return { id: idOf('agent', agent.name), kind: 'Agent', title: agent.name, nav: 'agents', body };
}

function agentsPage(wiki: Wiki): Page {
  const agents = wiki.agents.map((one): Shown => ({ name: link(`#${idOf('agent', one.name)}`, one.name), description: said(one.description), more: [one.is ? link(`#${idOf('agent', one.is)}`, one.is) : '', String(wiki.operations.filter((operation) => operation.agent === one.name).length)] }));
  const actors = wiki.actors.map((one): Shown => ({ id: idOf('actor', one.name), name: mono(one.name), description: said(one.description), more: [link(`#${idOf('agent', one.is)}`, one.is), one.signsIn ? 'signs in' : '<span class="m">not signed in</span>'] }));
  const body = `<h1>Agents and actors</h1>
    <p class="lead">Who performs the operations, and who of the Backgrounds calls in a case. What an actor signs in with is not shown.</p>
    ${citizens('Agents', agents, { columns: ['Agent', '', 'Is also', 'Operations'], widths: ['16%', '60%', '12%', '12%'] })}
    ${citizens('Actors', actors, { columns: ['Actor', '', 'Is', ''], widths: ['16%', '60%', '12%', '12%'] })}`;
  return { id: 'agents', kind: 'Agents', title: 'Agents and actors', body };
}

/** A citizen, where an index names it: its name leads to where it is at home, in its area. */
const indexed = (kind: string, one: Citizen & { area: string }, name = one.name): Shown => ({ name: `<a class="mono" href="#${esc(idOf(kind, one.name))}">${esc(name)}</a>`, description: said(one.description), more: [link(`#${idOf('area', one.area)}`, areaTitle(one.area))] });
const INDEX = { columns: ['', '', 'Area'], widths: ['28%', '58%', '14%'] };

function wordsPage(wiki: Wiki): Page {
  const of = <T>(pick: (area: AreaView) => T[]): T[] => wiki.areas.flatMap(pick);
  const body = `<h1>Words</h1>
    <p class="lead">What the sentences are written with: the predicates, true or false of the state, the functions, which give something of it, and the conditions, which several operations say in the same words. Each is at home in its area: its name leads there, to its formaldef.</p>
    ${citizens('Predicates', of((area) => area.predicates).map((one) => indexed('predicate', one)), INDEX)}
    ${citizens('Functions', of((area) => area.functions).map((one) => indexed('function', one)), INDEX)}
    ${citizens('Conditions', of((area) => area.conditions).map((one) => indexed('condition', one)), INDEX)}`;
  return { id: 'words', kind: 'Words', title: 'Words', body };
}

function typesPage(wiki: Wiki): Page {
  const types = wiki.areas.flatMap((area) => area.types).sort((a, b) => a.name.localeCompare(b.name));
  const body = `<h1>Types</h1><p class="lead">The data exchanged, as the areas declare it in their ${mono('types.elo')}. Each is at home in its area: its name leads there, to its declaration.</p>
    ${citizens('Types', types.map((one) => indexed('type', one)), INDEX)}`;
  return { id: 'types', kind: 'Types', title: 'Types', body };
}

function statePage(wiki: Wiki): Page {
  const state = wiki.state.map((one): Shown => ({ id: idOf('state', one.name), name: mono(one.name), description: said(one.description), more: [mono(`GET ${one.path}`), one.type ? link(`#${idOf('type', one.type)}`, one.type) : ''] }));
  const relations = wiki.relations.map((one): Shown => ({ id: idOf('relation', one.name), name: mono(`db.${one.name}`), description: said(one.description), more: [mono(one.table), esc(one.key.join(', ')), esc(one.attributes.join(', '))] }));
  const backgrounds = wiki.backgrounds.map((one): Shown => ({ id: idOf('background', one.name), name: mono(one.name), description: said(one.description) }));
  const body = `<h1>State and world</h1>
    <p class="lead">What is observed, by the routes that tell it and behind them; where a case starts; and what the runner knows. Values of the world are not shown: some of them are secrets.</p>
    ${citizens('State', state, { columns: ['State', '', 'Route', 'Type'], widths: ['12%', '48%', '26%', '14%'] })}
    ${citizens('Relations', relations, { columns: ['Relation', '', 'Table', 'Key', 'Attributes'], widths: ['14%', '40%', '12%', '8%', '26%'] })}
    ${citizens('Backgrounds', backgrounds, { columns: ['Background', ''], widths: ['16%', '84%'] })}
    <h2>World</h2>${list(wiki.worldKeys.map(mono)) || '<p class="sub">Nothing but its actors.</p>'}`;
  return { id: 'state', kind: 'State', title: 'State and world', body };
}

/** The pages of the specification, in the order the navigation shows them. */
export function specPagesOf(wiki: Wiki): Page[] {
  const around = { types: new Map(wiki.areas.flatMap((area) => area.types).map((one) => [one.name, one])), conditions: wiki.areas.flatMap((area) => area.conditions) };
  return [overviewPage(wiki), ...wiki.areas.map(areaPage), ...wiki.operations.map((one) => operationPage(one, around)), agentsPage(wiki), ...wiki.agents.map((one) => agentPage(one, wiki)), wordsPage(wiki), typesPage(wiki), statePage(wiki)];
}
