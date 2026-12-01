// The page of what the modules depend on: two drawings (diagrams.ts), and under each the same as a
// table, where every name leads to its citizen. What is shown is derived (depending.ts): no file
// of a suite says it. Pure: the wiki is given, markup is what comes out.
import { aroundOf } from './depending.ts';
import type { Between, Named, Use } from './depending.ts';
import { modulesDrawn, detailDrawn, namesDrawn } from './diagrams.ts';
import type { ModuleDrawn, Naming } from './diagrams.ts';
import { esc, link, plural, table } from './html.ts';
import { crumbs, moduleTitle } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf } from './wiki.ts';
import type { Wiki } from './wiki.ts';

const LEAD = 'What each module says in the words of another, and reads of what another holds. Nothing here is written in the specification: it is read from the formaldefs, and from where each citizen is at home.';
const HOW =
  'A module depends on another when one of its formaldefs names a predicate or a function at home there, when one of its operations says a condition or exchanges a type of it, or when it reads a state the other holds, with no name in between. A state is held by the module that says it, in its state.yml.';

const moduleLink = (name: string): string => link(`#${idOf('module', name)}`, moduleTitle(name));
const none = '<span class="m">none</span>';

/** A citizen, where a dependency names it: its name leads to it; a condition is told by its sentence. */
const cited = (one: Named): string => (one.kind === 'condition' ? link(`#${one.anchor}`, one.name) : `<a class="mono" href="#${esc(one.anchor)}">${esc(one.name)}</a>`);
const each = (all: Named[]): string => [...new Map(all.map((one) => [one.anchor, one])).values()].map(cited).join(', ');
const count = (uses: Use[]): number => new Set(uses.map((one) => one.from.anchor)).size;
/** A verb, as one citizen or several do it. */
const does = (uses: Use[], verb: string): string => (count(uses) === 1 ? `${verb}s` : verb);

/** What a dependency goes through, a line for each way: who of the one depends, and on what of the other. */
function throughOf({ uses }: Between): string {
  const of = (through: Use['through']): Use[] => uses.filter((one) => one.through === through);
  const told = (through: Use['through'], says: (all: Use[]) => string): string[] => (of(through).length ? [says(of(through))] : []);
  return [
    ...told('name', (all) => `${esc(plural(count(all), 'citizen'))} ${does(all, 'name')} ${each(all.map((one) => one.to))}`),
    ...told('condition', (all) => `${esc(plural(count(all), 'operation'))} ${does(all, 'say')} ${each(all.map((one) => one.to))}`),
    ...told('type', (all) => `<span class="m">as types:</span> ${each(all.map((one) => one.to))}`),
    ...told('state', (all) => `${esc(plural(count(all), 'citizen'))} ${does(all, 'read')} ${each(all.map((one) => one.to))} <span class="m">with no name in between</span>`),
  ].join('<br>');
}

/** What is listed under a drawing: a heading that says how many, then a row each. A row is no citizen: it lists those that are, each leading to its own. */
const listed = (title: string, note: string, columns: string[], rows: string[][], widths: string[], level: 'h2' | 'h3' = 'h3'): string =>
  `<${level} class="group"><span>${esc(title)}</span><span class="m s">${esc(note)}</span></${level}>${rows.length ? table(columns, rows, widths) : '<p class="sub">None.</p>'}`;

const LEGEND_MODULES = '<p class="legend dep-legend"><span><i class="dep-key"></i> depends on, from the one above</span><span><i class="dep-key state"></i> by reading its state alone</span><span><i class="dep-key against"></i> against the order: a cycle</span><span><b>7</b> citizens that depend</span></p>';

/** How a drawing names what it shows: a module by its title, a predicate or a function with what it is given. */
function namingOf(wiki: Wiki): Naming {
  const definitions = new Map(wiki.modules.flatMap((module) => [...module.predicates, ...module.functions]).map((one) => [idOf(one.kind, one.name), one]));
  const written = (anchor: string): string => {
    const one = definitions.get(anchor);
    return one ? `${one.name}${one.parameters.length ? `(${one.parameters.join(', ')})` : ''}` : anchor;
  };
  return { title: moduleTitle, written };
}

/** The one switch of the drawing of a module: off, the modules; on, every citizen that depends. It needs no script, and with it the choice is that of every module, and is remembered. */
const SWITCH = '<label class="dep-switch"><input type="checkbox" role="switch" class="dep-detail-on"><span class="dep-knob" aria-hidden="true"></span>In detail</label>';
const LEGEND_DETAIL = '<p class="legend dep-legend"><span><i class="dep-key"></i> names it, says it, or is made of it, from the one above</span><span><i class="dep-key state"></i> reads the state, with no name in between</span><span><i class="dep-key against"></i> against the order: a cycle</span><span><b>7</b> citizens that depend on it</span></p>';

/** The modules, as the drawing shows each: its title, how many operations it has, and the states it holds. */
const modulesOf = (wiki: Wiki): ModuleDrawn[] => wiki.modules.map((module) => ({ name: module.name, title: moduleTitle(module.name), operations: module.operations.length, holds: module.state.map((one) => one.name) }));

/**
 * What is around one module, for its own page: the drawing of the modules, of this one and of those it
 * is joined to alone, in the order all of them are in; and, at one switch, the same in detail:
 * every citizen that depends, joined to what it depends on.
 */
export function aroundShown(wiki: Wiki, module: string): string {
  const around = aroundOf(wiki.dependencies, module);
  const all = link('#dependency-analysis', 'Dependency analysis');
  if (!around.between.length) return `<p class="sub">It depends on no other module, and none depends on it: ${all}.</p>`;
  const [on, by] = [around.between.filter((one) => one.from === module).length, around.between.filter((one) => one.to === module).length];
  const note = `depends on ${plural(on, 'module')}, ${by} ${by === 1 ? 'depends' : 'depend'} on it`;
  return `<h2 class="group"><span>Dependencies</span><span class="m s">${esc(note)}</span></h2>
    <p class="sub">This module, those that depend on it above it, and those it depends on under it; in detail, every citizen that depends, joined to what it depends on. The same is told for every module on ${all}.</p>
    <div class="dep-mode">${SWITCH}
      <div class="dep-plain"><div class="scroll dep-scroll">${modulesDrawn(modulesOf(wiki), around, module)}</div>${LEGEND_MODULES}</div>
      <div class="dep-detailed"><div class="scroll dep-scroll">${detailDrawn(around, namingOf(wiki), module)}</div>${LEGEND_DETAIL}</div>
    </div>`;
}

function betweenShown(wiki: Wiki): string {
  const { dependencies } = wiki;
  const at = (name: string): number => dependencies.order.indexOf(name);
  const rows = [...dependencies.between]
    .sort((a, b) => at(a.from) - at(b.from) || at(a.to) - at(b.to))
    .map((one) => [moduleLink(one.from), `${moduleLink(one.to)}${dependencies.against.has(`${one.from}>${one.to}`) ? '<br><span class="res ko">closes a cycle</span>' : ''}`, throughOf(one)]);
  const cycles = dependencies.against.size ? `${plural(dependencies.against.size, 'dependency')} against the order` : 'no cycle';
  return `<h2 class="group"><span>Between modules</span><span class="m s">${esc(`${plural(dependencies.between.length, 'dependency')}, ${cycles}`)}</span></h2>
    <p class="sub">The modules, those that depend on others first. An arc goes from a module down to one it depends on; one that would go up closes a cycle, and is drawn at the left.</p>
    <div class="scroll dep-scroll">${modulesDrawn(modulesOf(wiki), dependencies)}</div>${LEGEND_MODULES}
    ${listed('Each dependency', plural(rows.length, 'dependency'), ['Module', 'Depends on', 'Through'], rows, ['14%', '16%', '70%'])}`;
}

/** The names said beyond their module: each with the operations whose own formaldefs say it, and those that reach it through a condition. */
function namesShown(wiki: Wiki): string {
  const { uses, reaches } = wiki.dependencies;
  const { written } = namingOf(wiki);
  const said = uses.filter((one) => one.through === 'name');
  const names = [...new Map([...said.map((one) => one.to), ...reaches.map((one) => one.to)].map((one) => [one.anchor, one])).values()].sort((a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name));
  const rows = names.map((one) => {
    const by = said.filter((use) => use.to.anchor === one.anchor).map((use) => use.from);
    const through = reaches.filter((reach) => reach.to.anchor === one.anchor);
    const conditions = each(through.map((reach) => reach.by));
    return [`<a class="mono" href="#${esc(one.anchor)}">${esc(written(one.anchor))}</a>`, moduleLink(one.module), by.length ? each(by) : none, through.length ? `${esc(plural(new Set(through.map((reach) => reach.from.anchor)).size, 'operation'))}, <span class="m">saying</span> ${conditions}` : none];
  });
  const drawing = namesDrawn(wiki.dependencies, namingOf(wiki));
  return `<h2 class="group"><span>By name</span><span class="m s">${esc(plural(names.length, 'name'))} said beyond its module</span></h2>
    <p class="sub">The operations whose own formaldefs name a predicate or a function of another module, each joined to that name. What an operation reaches only through a condition it says is in the table, and not drawn: the condition names it.</p>
    ${drawing ? `<div class="scroll dep-scroll">${drawing}</div>` : ''}
    ${listed('Each name', plural(rows.length, 'name'), ['Name', 'Module', 'Named by', 'Reached through a condition by'], rows, ['22%', '10%', '38%', '30%'])}`;
}

/** Who holds each state, and what reads it from elsewhere with no name in between. */
function statesShown(wiki: Wiki): string {
  const { uses } = wiki.dependencies;
  const rows = wiki.state.map((one) => {
    const outside = uses.filter((use) => use.through === 'state' && use.to.name === one.name).map((use) => use.from);
    return [`<a class="mono" href="#${esc(idOf('state', one.name))}">${esc(one.name)}</a>`, moduleLink(one.module), outside.length ? each(outside) : none];
  });
  return listed('Who holds a state', plural(rows.length, 'state'), ['State', 'Held by', 'Read from another module, with no name in between, by'], rows, ['14%', '16%', '70%'], 'h2');
}

/** The page of what the modules depend on. */
export function dependenciesPage(wiki: Wiki): Page {
  const body = `${crumbs('process', [], 'Dependency analysis')}<h1>Dependency analysis</h1>
    <p class="lead">${esc(LEAD)}</p>
    <p class="sub how">${esc(HOW)}</p>
    ${betweenShown(wiki)}
    ${namesShown(wiki)}
    ${statesShown(wiki)}`;
  return { id: 'dependency-analysis', kind: 'Dependency analysis', title: 'Dependency analysis', said: LEAD, body };
}
