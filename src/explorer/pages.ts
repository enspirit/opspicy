// The pages of the specification, as HTML sections: one per page, each with its own id, and
// every citizen at home on one of them, under an anchor of its own. What the suite says, and
// nothing of a run: that is in tests.ts. Pure: the wiki is given, markup is what comes out.
import { isA } from '../suite.ts';
import type { Agent, Condition, Definition, Home, StateVariable, Type } from '../suite.ts';
import { aroundShown, dependenciesPage } from './dependencies.ts';
import type { Refs } from './elo.ts';
import { citizens, described, elo, esc, link, list, mono, named, plural, said } from './html.ts';
import type { Shown } from './html.ts';
import { moduleTitle, crumbs, operationPage } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf } from './wiki.ts';
import type { ModuleView, OperationView, TypeKind, Wiki } from './wiki.ts';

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
  const modules = wiki.modules.map((module): Shown => {
    const of = count(module.operations);
    return listed('home', idOf('module', module.name), { source: module.source, name: '', description: said(module.description) }, link(`#${idOf('module', module.name)}`, moduleTitle(module.name)), [String(module.operations.length), String(of.clauses), String(of.examples), String(of.counterexamples)]);
  });
  const { system, descriptions } = wiki;
  const how = 'What each operation of the system promises, module by module, in the order the system lists its modules. Every name is a page or leads to one: follow the links. The results of the last run are under The tests.';
  const body = `${crumbs('system', [], 'Overview')}<h1>${esc(system.name ?? 'Specification')}</h1>
    ${introOf(descriptions.system, how)}
    ${problemsOf(wiki)}
    <div class="tiles">${tiles.join('')}</div>
    ${citizens('Modules', modules, { columns: ['Module', '', 'Operations', 'Clauses', 'Examples', 'Counterexamples'], widths: ['14%', '46%', '10%', '10%', '10%', '10%'] })}`;
  return { id: 'home', kind: 'Specification', title: system.name ?? 'Specification', said: firstOf(descriptions.system) ?? how, source: 'system.yml', body };
}

/** The first paragraph of a description, as the search tells a page by it. */
const firstOf = (description: string | undefined): string | undefined => description?.trim().split(/\n\s*\n/)[0]?.replace(/\s+/g, ' ');

/** A page that is the home of a file at the root: its description first, then how opspicy reads it, then what it lists. */
function homePage(wiki: Wiki, home: Home, id: string, title: string, how: string, sections: string): Page {
  const description = wiki.descriptions[home];
  const body = `${crumbs(home === 'agents' ? 'system' : 'tests', [], title)}<h1>${esc(title)}</h1>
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
  return { id, source: one.source, name: named(id, `${one.name}${one.parameters.length ? `(${one.parameters.join(', ')})` : ''}`), description: said(one.description), formaldef: elo(one.formaldef, refs, { self: id, given: one.parameters }) };
};

/** A condition, as a citizen: the sentence is its description, and its name is where it stands. */
function conditionShown(one: Condition, refs: Refs): Shown {
  const violated = one.violated ? `<br><span class="m s">Violated as ${link(`#${idOf('actor', one.violated.actor)}`, one.violated.actor)}: ${mono(`${one.violated.then.status}${one.violated.then.code ? ` ${one.violated.then.code}` : ''}`)}</span>` : '';
  return { id: idOf('condition', one.name), source: one.source, name: named(idOf('condition', one.name), one.name), description: `<span class="sentence">${said(one.description)}</span>${violated}`, formaldef: elo(one.formaldef, refs) };
}

/** A type, as a citizen: the comment above it is its description, and its declaration its formaldef. */
const typeShown = (one: Type, refs: Refs): Shown => {
  const id = idOf('type', one.name);
  return { id, source: one.source, name: named(id, one.name), description: said(one.description), formaldef: elo(`${one.name} = ${one.formaldef}`, refs, { self: id }) };
};

/** A state variable, as a citizen: its name and that of its item, its description, and what observes it. */
function stateShown(one: StateVariable): Shown {
  const typed = (type?: string): string => (type ? ` → ${link(`#${idOf('type', type)}`, type)}` : '');
  const told = ({ web }: StateVariable): string[] => (web ? [`${mono(`GET ${web.path}`)}${typed(web.type)}${web.member ? mono(`.${web.member.join('.')}`) : ''}`, ...(web.one ? [`${mono(`GET ${web.one.path}`)}${typed(web.one.type)}`] : [])] : []);
  const kept = ({ db }: StateVariable): string[] => (db ? [`<span class="m">db</span> ${mono(db.table)} <span class="m">by</span> ${esc(db.key.join(', '))}${db.attributes.length ? `<span class="m">:</span> ${esc(db.attributes.map((column) => (db.named?.[column] ? `${column} as ${db.named[column]}` : column)).join(', '))}` : ''}`] : []);
  const name = `${named(idOf('state', one.name), one.name)}${one.item ? `<br>${mono(`${one.item.name}(${one.item.key.join(', ')})`)}` : ''}`;
  return { id: idOf('state', one.name), source: one.source, name, description: said(one.description), more: [[...told(one), ...kept(one)].join('<br>')] };
}

function modulePage(module: ModuleView, wiki: Wiki): Page {
  const { refs } = wiki;
  const id = idOf('module', module.name);
  /** Its types, by what they are to the system, as the Types index sets them apart: each in the order its file declares them. */
  const types = (kind: TypeKind): Shown[] => module.types.filter((one) => (wiki.typeKinds.get(one.name) ?? 'data') === kind).map((one) => typeShown(one, refs));
  const operations = module.operations.map((one) => operationListed(id, one, [mono(`${one.entry.method} ${one.entry.path}`), esc(one.observes ? 'Observation' : 'Operation'), link(`#${idOf('agent', one.agent)}`, one.agent)]));
  const body = `${crumbs('specification', [], moduleTitle(module.name))}<h1>${esc(moduleTitle(module.name))}</h1>
    <p class="lead">${said(module.description)}</p>
    <p class="sub">${esc(plural(module.operations.length, 'operation'))}, from ${mono(`${module.name}/`)}.</p>
    ${aroundShown(wiki, module.name)}
    ${citizens('State', module.state.map(stateShown), { columns: ['State', '', 'Observed by'], widths: ['14%', '30%', '56%'] })}
    ${citizens('Operations', operations, { columns: ['Operation', '', 'Route', 'Kind', 'Performed by'], widths: ['20%', '40%', '22%', '9%', '9%'] })}
    ${citizens('Predicates', module.predicates.map((one) => definitionShown(one, refs)), { widths: WIDTHS })}
    ${citizens('Functions', module.functions.map((one) => definitionShown(one, refs)), { widths: WIDTHS })}
    ${citizens('Conditions', module.conditions.map((one) => conditionShown(one, refs)), { widths: WIDTHS })}
    ${citizens('State types', types('state'), { widths: WIDTHS })}
    ${citizens('Message types', types('message'), { widths: WIDTHS })}
    ${citizens('Other data', types('data'), { widths: WIDTHS })}`;
  return { id, kind: 'Module', title: moduleTitle(module.name), source: module.source, said: module.description, module: module.name, quote: module.description, body };
}

const operationsLinked = (all: OperationView[]): string => all.map((one) => link(`#${idOf('op', one.name)}`, one.name)).join(', ') || '<span class="m">none</span>';

/** What an agent performs: the operations that name it, and those that name an agent it also is. */
const performedBy = (agent: Agent, { agents, operations }: Wiki): OperationView[] => operations.filter((one) => isA(agents, agent.name, one.agent));


/** An agent, on a page of its own: what it is, who of the actors is one, and what it performs, itself or as an agent it also is. */
function agentPage(agent: Agent, wiki: Wiki): Page {
  const actors = wiki.actors.filter((one) => isA(wiki.agents, one.is, agent.name)).map((one) => link(`#${idOf('actor', one.name)}`, one.name));
  const id = idOf('agent', agent.name);
  const as = (one: OperationView): string => (one.agent === agent.name ? '' : link(`#${idOf('agent', one.agent)}`, one.agent));
  const performed = performedBy(agent, wiki).map((one) => operationListed(id, one, [link(`#${idOf('module', one.module)}`, moduleTitle(one.module)), as(one)]));
  const body = `${crumbs('system', [link('#agents', 'Agents')], agent.name)}<h1>${esc(agent.name)}</h1>
    <p class="lead">${said(agent.description)}</p>
    <dl class="meta"><dt>Is also</dt><dd>${agent.is ? link(`#${idOf('agent', agent.is)}`, agent.is) : '<span class="m">nothing else</span>'}</dd><dt>Actors</dt><dd>${actors.join(', ') || '<span class="m">none</span>'}</dd></dl>
    ${citizens('Performs', performed, { columns: ['Operation', '', 'Module', 'As'], widths: ['22%', '52%', '13%', '13%'] })}`;
  return { id, kind: 'Agent', title: agent.name, nav: 'agents', source: agent.source, said: agent.description, quote: agent.description, body };
}

function agentsPage(wiki: Wiki): Page {
  const agents = wiki.agents.map((one) => listed('agents', idOf('agent', one.name), { source: one.source, name: '', description: said(one.description) }, link(`#${idOf('agent', one.name)}`, one.name), [one.is ? link(`#${idOf('agent', one.is)}`, one.is) : '', String(performedBy(one, wiki).length)]));
  const how = 'Who performs the operations: each agent leads to a page of its own, with what it performs. Who of them calls in a case is under World.';
  return homePage(wiki, 'agents', 'agents', 'Agents', how, citizens('Agents', agents, { columns: ['Agent', '', 'Is also', 'Operations'], widths: ['16%', '60%', '12%', '12%'] }));
}

/** A word or a type, where an index names it: its name leads to where it is at home, in its module, and its formaldef is here too. */
const indexed = (page: string, shown: Shown, one: { name: string; module: string }): Shown =>
  listed(page, shown.id ?? '', shown, `<a class="mono" href="#${esc(shown.id ?? '')}">${esc(one.name)}</a>`, [link(`#${idOf('module', one.module)}`, moduleTitle(one.module))]);
const INDEX = { columns: ['', '', 'Module'], widths: ['28%', '58%', '14%'] };

function definitionsPage(wiki: Wiki): Page {
  const of = <T>(pick: (module: ModuleView) => T[]): T[] => wiki.modules.flatMap(pick);
  const definitions = (all: Definition[]): Shown[] => all.map((one) => indexed('formal-mapping', definitionShown(one, wiki.refs), one));
  const lead = 'An index of what the sentences are written with: the predicates, true or false of the state, the functions, which give something of it, and the conditions, which several operations say in the same words. Each is at home in its module: its name leads there.';
  const body = `${crumbs('reference', [], 'Formal mapping')}<h1>Formal mapping</h1>
    <p class="lead">${esc(lead)}</p>
    ${citizens('Predicates', definitions(of((module) => module.predicates)), INDEX)}
    ${citizens('Functions', definitions(of((module) => module.functions)), INDEX)}
    ${citizens('Conditions', of((module) => module.conditions).map((one) => indexed('formal-mapping', conditionShown(one, wiki.refs), one)), INDEX)}`;
  return { id: 'formal-mapping', kind: 'Formal mapping', title: 'Formal mapping', said: lead, body };
}

function typesPage(wiki: Wiki): Page {
  const types = wiki.modules.flatMap((module) => module.types).sort((a, b) => a.name.localeCompare(b.name));
  const of = (kind: TypeKind): Shown[] => types.filter((one) => (wiki.typeKinds.get(one.name) ?? 'data') === kind).map((one) => indexed('types', typeShown(one, wiki.refs), one));
  const lead = 'An index of the data, as the modules declare it in their types.elo, each with what it means: what a state tells, what an operation exchanges, and other data. Each is at home in its module: its name leads there.';
  const body = `${crumbs('reference', [], 'Types')}<h1>Types</h1><p class="lead">${esc(lead)}</p>
    ${citizens('State types', of('state'), INDEX)}
    ${citizens('Message types', of('message'), INDEX)}
    ${citizens('Other data', of('data'), INDEX)}`;
  return { id: 'types', kind: 'Types', title: 'Types', said: lead, body };
}

/** The state, whole: an index of what every module keeps. Each state is at home in its module, and what observes it is here too. */
function statePage(wiki: Wiki): Page {
  const state = wiki.state.map((one): Shown => {
    const shown = stateShown(one);
    return listed('states', shown.id ?? '', shown, `<a class="mono" href="#${esc(shown.id ?? '')}">${esc(one.name)}</a>${one.item ? `<br>${mono(`${one.item.name}(${one.item.key.join(', ')})`)}` : ''}`, [...(shown.more ?? []), link(`#${idOf('module', one.module)}`, moduleTitle(one.module))]);
  });
  const lead = 'An index of what the system keeps, as state variables: a collection is named whole, and one item at a time by its key. Each says what observes it, the route that tells it through the front door and the table that shows it behind (read as db.<state>). Each is at home in the module that keeps it: its name leads there.';
  const body = `${crumbs('reference', [], 'States')}<h1>States</h1><p class="lead">${esc(lead)}</p>
    ${citizens('State', state, { columns: ['State', '', 'Observed by', 'Module'], widths: ['12%', '26%', '50%', '12%'] })}`;
  return { id: 'states', kind: 'States', title: 'States', said: lead, body };
}

function worldPage(wiki: Wiki): Page {
  const actors = wiki.actors.map((one): Shown => ({ id: idOf('actor', one.name), source: one.source, name: named(idOf('actor', one.name), one.name), description: said(one.description), more: [link(`#${idOf('agent', one.is)}`, one.is), one.signsIn ? 'signs in' : '<span class="m">not signed in</span>'] }));
  const how = 'What the runner knows: who calls in a case, each the agent they are, and what else the world holds. What an actor signs in with, and the values of the world, are not shown: some of them are secrets.';
  return homePage(wiki, 'world', 'world', 'World', how, `${citizens('Actors', actors, { columns: ['Actor', '', 'Is', ''], widths: ['16%', '60%', '12%', '12%'] })}
    <h2>What else it holds</h2>${list(wiki.worldKeys.map(mono)) || '<p class="sub">Nothing but its actors.</p>'}`);
}

function backgroundsPage(wiki: Wiki): Page {
  const backgrounds = wiki.backgrounds.map((one): Shown => ({ id: idOf('background', one.name), source: one.source, name: named(idOf('background', one.name), one.name), description: said(one.description) }));
  return homePage(wiki, 'backgrounds', 'backgrounds', 'Backgrounds', 'Where a case starts: each the state the configuration puts the system in, by its name.', citizens('Backgrounds', backgrounds, { columns: ['Background', ''], widths: ['16%', '84%'] }));
}

/** The pages of the specification, in the order the navigation shows them. */
export function specPagesOf(wiki: Wiki): Page[] {
  const around = { types: new Map(wiki.modules.flatMap((module) => module.types).map((one) => [one.name, one])), conditions: wiki.modules.flatMap((module) => module.conditions), state: wiki.state, refs: wiki.refs };
  return [overviewPage(wiki), agentsPage(wiki), statePage(wiki), ...wiki.modules.map((module) => modulePage(module, wiki)), ...wiki.operations.map((one) => operationPage(one, around)), ...wiki.agents.map((one) => agentPage(one, wiki)), definitionsPage(wiki), typesPage(wiki), dependenciesPage(wiki), worldPage(wiki), backgroundsPage(wiki)];
}
