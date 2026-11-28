// The pages of the specification, as HTML sections: one per page, each with its own id, and
// every citizen at home on one of them, under an anchor of its own. What the suite says, and
// nothing of a run: that is in tests.ts. Pure: the wiki is given, markup is what comes out.
import { isA } from '../suite.ts';
import type { Agent, Condition, Definition, Home, Type } from '../suite.ts';
import type { Refs } from './elo.ts';
import { citizens, described, elo, esc, link, list, mono, plural, said } from './html.ts';
import type { Shown } from './html.ts';
import { areaTitle, crumbs, operationPage } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf } from './wiki.ts';
import type { AreaView, ObjectView, OperationView, TypeKind, Wiki } from './wiki.ts';

/**
 * What a section says first: what its file says of it, in the words of the domain, when it says
 * something; then how opspicy reads it, quieter. Without the first, the second leads.
 */
const introOf = (description: string | undefined, how: string): string => (description ? `${described(description)}<p class="sub how">${esc(how)}</p>` : `<p class="lead">${esc(how)}</p>`);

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
  const { system, descriptions } = wiki;
  const how = 'What each operation of the system promises, area by area. Every name is a page or leads to one: follow the links. The results of the last run are under Testing.';
  const body = `<h1>${esc(system.name ?? 'Specification')}</h1>
    ${introOf(descriptions.system, how)}
    ${problemsOf(wiki)}
    <div class="tiles">${tiles.join('')}</div>
    ${citizens('Areas', areas, { columns: ['Area', '', 'Operations', 'Clauses', 'Examples', 'Counterexamples'], widths: ['14%', '46%', '10%', '10%', '10%', '10%'], intro: descriptions.areas ? `<div class="prose intro">${described(descriptions.areas)}</div>` : '' })}`;
  return { id: 'home', kind: 'Specification', title: system.name ?? 'Specification', said: firstOf(descriptions.system) ?? how, source: 'system.yml', body };
}

/** The first paragraph of a description, as the search tells a page by it. */
const firstOf = (description: string | undefined): string | undefined => description?.trim().split(/\n\s*\n/)[0]?.replace(/\s+/g, ' ');

/** A page that is the home of a file at the root: its description first, then how opspicy reads it, then what it lists. */
function homePage(wiki: Wiki, home: Home, id: string, title: string, how: string, sections: string): Page {
  const description = wiki.descriptions[home];
  const body = `<h1>${esc(title)}</h1>
    ${introOf(description, how)}
    ${sections}`;
  return { id, kind: title, title, said: firstOf(description) ?? how, source: `${home}.yml`, body };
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
  const how = 'Who performs the operations: each agent leads to a page of its own, with what it performs. Who of them calls in a case is under World.';
  return homePage(wiki, 'agents', 'agents', 'Agents', how, citizens('Agents', agents, { columns: ['Agent', '', 'Is also', 'Operations'], widths: ['16%', '60%', '12%', '12%'] }));
}

const links = (kind: string, names: string[]): string => names.map((name) => link(`#${idOf(kind, name)}`, name)).join(', ') || '<span class="m">none</span>';
const operationsLinked = (all: OperationView[]): string => all.map((one) => link(`#${idOf('op', one.name)}`, one.name)).join(', ') || '<span class="m">none</span>';

function objectsPage(wiki: Wiki): Page {
  const objects = wiki.objects.map((one) =>
    listed('objects', idOf('object', one.name), { source: one.source, name: '', description: said(one.description) }, link(`#${idOf('object', one.name)}`, one.name), [one.type ? link(`#${idOf('type', one.type)}`, one.type) : '', links('state', one.observedBy.map((state) => state.name)), operationsLinked(one.transitions)]),
  );
  const how = 'The objects of the domain, each with the type of what it is made of. Who observes each, what is said of it and which operations make it or take it away follow from the state, the words and the operations: each object leads to a page that tells them.';
  return homePage(wiki, 'objects', 'objects', 'Objects', how, citizens('Objects', objects, { columns: ['Object', '', 'Type', 'Observed by', 'Its transitions'], widths: ['14%', '42%', '12%', '14%', '18%'] }));
}

/** An object, on a page of its own: what it is, then what follows of it. */
function objectPage(object: ObjectView, wiki: Wiki): Page {
  const id = idOf('object', object.name);
  const type = object.type ? wiki.types.find((one) => one.name === object.type) : undefined;
  const body = `${crumbs(link('#home', 'Overview'), link('#objects', 'Objects'))}<h1>${esc(object.name)}</h1>
    <p class="lead">${said(object.description)}</p>
    <dl class="meta">
      <dt>Type</dt><dd>${object.type ? link(`#${idOf('type', object.type)}`, object.type) : '<span class="m">none said</span>'}</dd>
      <dt>Observed by</dt><dd>${links('state', object.observedBy.map((one) => one.name))}</dd>
      <dt>Words</dt><dd>${object.words.map((one) => link(`#${idOf(one.kind, one.name)}`, one.name)).join(', ') || '<span class="m">none</span>'}</dd>
      <dt>Its transitions</dt><dd>${operationsLinked(object.transitions)}</dd>
      <dt>Also said of in</dt><dd>${operationsLinked(object.saidIn)}</dd>
    </dl>
    <p class="sub how">What follows of it is read in the formaldefs: a state observes it when it tells its type, or a list of it; a word reads it when it reads such a state, itself or through another word; an operation is about it when its DomPre or its DomPost does.</p>
    ${type ? `<h2>What it is made of</h2>${elo(`${type.name} = ${type.formaldef}`, wiki.refs, { self: idOf('type', type.name) })}` : ''}`;
  return { id, kind: 'Object', title: object.name, nav: 'objects', ...(object.source ? { source: object.source } : {}), said: object.description, quote: object.description, body };
}

/** A word or a type, where an index names it: its name leads to where it is at home, in its area, and its formaldef is here too. */
const indexed = (page: string, shown: Shown, one: { name: string; area: string }): Shown =>
  listed(page, shown.id ?? '', shown, `<a class="mono" href="#${esc(shown.id ?? '')}">${esc(one.name)}</a>`, [link(`#${idOf('area', one.area)}`, areaTitle(one.area))]);
const INDEX = { columns: ['', '', 'Area'], widths: ['28%', '58%', '14%'] };

function wordsPage(wiki: Wiki): Page {
  const of = <T>(pick: (area: AreaView) => T[]): T[] => wiki.areas.flatMap(pick);
  const definitions = (all: Definition[]): Shown[] => all.map((one) => indexed('words', definitionShown(one, wiki.refs), one));
  const lead = 'An index of what the sentences are written with: the predicates, true or false of the state, the functions, which give something of it, and the conditions, which several operations say in the same words. Each is at home in its area: its name leads there.';
  const body = `<h1>Words</h1>
    <p class="lead">${esc(lead)}</p>
    ${citizens('Predicates', definitions(of((area) => area.predicates)), INDEX)}
    ${citizens('Functions', definitions(of((area) => area.functions)), INDEX)}
    ${citizens('Conditions', of((area) => area.conditions).map((one) => indexed('words', conditionShown(one, wiki.refs), one)), INDEX)}`;
  return { id: 'words', kind: 'Words', title: 'Words', said: lead, body };
}

function typesPage(wiki: Wiki): Page {
  const types = wiki.areas.flatMap((area) => area.types).sort((a, b) => a.name.localeCompare(b.name));
  const of = (kind: TypeKind): Shown[] => types.filter((one) => (wiki.typeKinds.get(one.name) ?? 'data') === kind).map((one) => indexed('types', typeShown(one, wiki.refs), one));
  const lead = 'An index of the data, as the areas declare it in their types.elo, each with what it means: the shape of an object, what an operation exchanges, and other data. Each is at home in its area: its name leads there.';
  const body = `<h1>Types</h1><p class="lead">${esc(lead)}</p>
    ${citizens('Object types', of('object'), INDEX)}
    ${citizens('Message types', of('message'), INDEX)}
    ${citizens('Other data', of('data'), INDEX)}`;
  return { id: 'types', kind: 'Types', title: 'Types', said: lead, body };
}

function statePage(wiki: Wiki): Page {
  const state = wiki.state.map((one): Shown => ({ id: idOf('state', one.name), source: one.source, name: mono(one.name), description: said(one.description), more: [mono(`GET ${one.path}`), one.type ? link(`#${idOf('type', one.type)}`, one.type) : ''] }));
  const relations = wiki.relations.map((one): Shown => ({ id: idOf('relation', one.name), source: one.source, name: mono(`db.${one.name}`), description: said(one.description), more: [mono(one.table), esc(one.key.join(', ')), esc(one.attributes.join(', '))] }));
  const how = 'What is observed: by the routes that tell it, and behind them, in the database.';
  return homePage(wiki, 'state', 'state', 'State', how, `${citizens('State', state, { columns: ['State', '', 'Route', 'Type'], widths: ['12%', '48%', '26%', '14%'] })}
    ${citizens('Relations', relations, { columns: ['Relation', '', 'Table', 'Key', 'Attributes'], widths: ['14%', '40%', '12%', '8%', '26%'] })}`);
}

function worldPage(wiki: Wiki): Page {
  const actors = wiki.actors.map((one): Shown => ({ id: idOf('actor', one.name), source: one.source, name: mono(one.name), description: said(one.description), more: [link(`#${idOf('agent', one.is)}`, one.is), one.signsIn ? 'signs in' : '<span class="m">not signed in</span>'] }));
  const how = 'What the runner knows: who calls in a case, each the agent they are, and what else the world holds. What an actor signs in with, and the values of the world, are not shown: some of them are secrets.';
  return homePage(wiki, 'world', 'world', 'World', how, `${citizens('Actors', actors, { columns: ['Actor', '', 'Is', ''], widths: ['16%', '60%', '12%', '12%'] })}
    <h2>What else it holds</h2>${list(wiki.worldKeys.map(mono)) || '<p class="sub">Nothing but its actors.</p>'}`);
}

function backgroundsPage(wiki: Wiki): Page {
  const backgrounds = wiki.backgrounds.map((one): Shown => ({ id: idOf('background', one.name), source: one.source, name: mono(one.name), description: said(one.description) }));
  return homePage(wiki, 'backgrounds', 'backgrounds', 'Backgrounds', 'Where a case starts: each the state the configuration puts the system in, by its name.', citizens('Backgrounds', backgrounds, { columns: ['Background', ''], widths: ['16%', '84%'] }));
}

/** The pages of the specification, in the order the navigation shows them. */
export function specPagesOf(wiki: Wiki): Page[] {
  const around = { types: new Map(wiki.areas.flatMap((area) => area.types).map((one) => [one.name, one])), conditions: wiki.areas.flatMap((area) => area.conditions), refs: wiki.refs };
  return [overviewPage(wiki), objectsPage(wiki), ...wiki.objects.map((one) => objectPage(one, wiki)), agentsPage(wiki), statePage(wiki), ...wiki.areas.map((area) => areaPage(area, wiki.refs)), ...wiki.operations.map((one) => operationPage(one, around)), ...wiki.agents.map((one) => agentPage(one, wiki)), wordsPage(wiki), typesPage(wiki), worldPage(wiki), backgroundsPage(wiki)];
}
