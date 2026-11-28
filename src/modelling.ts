// What a suite says apart from its operations, as it is written (YAML, already parsed), becomes
// its model: the areas, the agents, the Backgrounds, the state, the world, and the words of each
// area. Pure: what cannot be read is told as a problem, and never guessed.
import { citizenOf, list, record, text } from './citizens.ts';
import { placeOf } from './lines.ts';
import type { Lines, Place } from './lines.ts';
import type { Says, Written } from './citizens.ts';
import { RESERVED } from './naming.ts';
import { observedOf } from './notation.ts';
import { named } from './suite.ts';
import type { Actor, Agent, Citizen, Model, Relation, StateVariable, System } from './suite.ts';
import { conditionsOf, definitionsOf, typesOf } from './words.ts';
import type { AreaSaid } from './words.ts';

type Problems = string[];

/** What a suite says apart from its operations, as it is written: in the files of its specification, and by area. */
export interface Said {
  system?: unknown;
  areas?: unknown;
  agents?: unknown;
  backgrounds?: unknown;
  state?: unknown;
  world?: unknown;
  /** Where each of those files says what, by its name without `.yml`. */
  lines?: Partial<Record<'system' | 'areas' | 'agents' | 'backgrounds' | 'state' | 'world', Lines>>;
  /** What each directory of the specification says, what every area says first. */
  words?: AreaSaid[];
}

const under = (where: string, problems: Problems): Problems => problems.map((problem) => `${where}: ${problem}`);

/** The citizens of one kind a file lists, each said once. */
function listed(what: string, written: unknown, problems: Problems, place: Place, says: Says = {}): Written[] {
  if (written !== undefined && written !== null && !Array.isArray(written)) problems.push(`expected a list, of each ${what} with its name and its description`);
  const all = list(written).map((item, at) => ({ ...citizenOf(what, item, problems, says), source: place(at) })).filter((one) => one.name);
  const names = all.map((one) => one.name);
  for (const name of new Set(names.filter((one, at) => names.indexOf(one) !== at))) problems.push(`${what} "${name}" is said twice`);
  return all;
}

const plain = (written: unknown, what: string, problems: Problems, place: Place): Citizen[] => listed(what, written, problems, place).map(({ name, description, source }) => ({ name, description, source }));

/** The agents, from `agents.yml`: one may be another, and none is itself in the end. */
function agentsOf(written: unknown, problems: Problems, place: Place): Agent[] {
  const agents: Agent[] = listed('agent', written, problems, place, { also: ['is'] }).map(({ name, description, source, raw }) => ({ name, description, source, ...(text(raw.is) ? { is: text(raw.is) } : {}) }));
  for (const one of agents) {
    if (one.is && !named(agents, one.is)) problems.push(`agent "${one.name}" is a "${one.is}", which is not an agent`);
    const chain = [one.name];
    for (let next = one.is; next && named(agents, next); next = named(agents, next)?.is) {
      if (chain.includes(next)) {
        problems.push(`agent "${one.name}" is itself in the end: ${[...chain, next].join(' → ')}`);
        break;
      }
      chain.push(next);
    }
  }
  return agents;
}

function stateOf(item: Written, problems: Problems): StateVariable {
  const { name, description, source, formaldef = '' } = item;
  if (RESERVED.includes(name)) problems.push(`state "${name}": the name is taken by the suite`);
  try {
    return { name, description, source, formaldef, ...observedOf(formaldef) };
  } catch (error) {
    if (formaldef) problems.push(`state "${name}": ${error instanceof Error ? error.message : error}`);
    return { name, description, source, formaldef, path: '' };
  }
}

function relationOf({ name, description, source, raw }: Written, problems: Problems): Relation {
  const names = (given: unknown): string[] => list(given).map(text).filter(Boolean);
  const relation = { name, description, source, table: text(raw.table), key: names(raw.key), attributes: names(raw.attributes) };
  const identifiers = [relation.table, ...relation.key, ...relation.attributes].every((identifier) => /^[a-z_][a-z0-9_]*$/.test(identifier));
  if (!relation.table || !relation.key.length || !identifiers) problems.push(`relation "${name}": a table, its key and its attributes, each by its plain name`);
  return relation;
}

/** What is observed, from `state.yml`: the routes that tell the state, and the relations behind them. */
function observedIn(written: unknown, problems: Problems, place: Place): Pick<Model, 'state' | 'relations'> {
  const raw = record(written);
  for (const key of Object.keys(raw)) if (!['state', 'relations'].includes(key)) problems.push(`"${key}" is not something it says (state, relations)`);
  return {
    state: listed('state', raw.state, problems, (at) => place('state', at), { formaldef: true }).map((item) => stateOf(item, problems)),
    relations: listed('relation', raw.relations, problems, (at) => place('relations', at), { also: ['table', 'key', 'attributes'] }).map((item) => relationOf(item, problems)),
  };
}

function actorOf({ name, description, source, raw }: Written, agents: Agent[], problems: Problems): Actor {
  const held = raw.with === undefined || raw.with === null ? null : record(raw.with);
  if (held && (typeof raw.with !== 'object' || Array.isArray(raw.with))) problems.push(`actor "${name}": "with" is what they sign in with, or nothing for somebody who is not signed in`);
  if (!text(raw.is)) problems.push(`actor "${name}" says the agent they are: "is"`);
  else if (!named(agents, text(raw.is))) problems.push(`actor "${name}" is a "${text(raw.is)}", which is not an agent of agents.yml`);
  return { name, description, source, is: text(raw.is), with: held };
}

/** What the runner knows, from `world.yml`: who may call, its actors, and whatever else it says. */
function knownIn(written: unknown, agents: Agent[], problems: Problems, place: Place): Pick<Model, 'actors' | 'world'> {
  const { actors, ...world } = record(written);
  if ('requester' in world) problems.push('"requester" is who calls, which a case says');
  return { actors: listed('actor', actors, problems, (at) => place('actors', at), { also: ['is', 'with'] }).map((item) => actorOf(item, agents, problems)), world };
}

/** What `system.yml` says, each text in Markdown. */
const SYSTEM_TEXTS = ['name', 'description', 'about', 'agents', 'types', 'state'] as const;

/** What the specified system is, from `system.yml`: its name, its texts, and the terms of its glossary. */
function systemOf(written: unknown, problems: Problems, place: Place): System {
  if (written !== undefined && written !== null && (typeof written !== 'object' || Array.isArray(written))) problems.push('it says what the system is: its name, its description, about, agents, types, state, and its glossary');
  const raw = record(written);
  for (const key of Object.keys(raw)) if (![...SYSTEM_TEXTS, 'glossary'].includes(key)) problems.push(`"${key}" is not something it says (${SYSTEM_TEXTS.join(', ')}, glossary)`);
  const system: System = { glossary: plain(raw.glossary, 'term', problems, (at) => place('glossary', at)) };
  for (const key of SYSTEM_TEXTS) {
    if (raw[key] === undefined || raw[key] === null) continue;
    if (typeof raw[key] !== 'string' || !raw[key].trim()) problems.push(`"${key}" is a text, in Markdown`);
    else system[key] = raw[key].trim();
  }
  if (Object.keys(raw).length) system.source = place();
  return system;
}

/** Every directory of the specification is an area that `areas.yml` describes, and nothing else is one. */
function unplaced(areas: Citizen[], words: AreaSaid[]): Problems {
  const directories = words.map((said) => said.area);
  return [
    ...directories.filter((directory) => !named(areas, directory)).map((directory) => `${directory}/ is not an area it describes`),
    ...areas.filter((area) => !directories.includes(area.name)).map((area) => `area "${area.name}" has no directory in the specification`),
  ];
}

/** The model of a suite, from what it says. */
export function modelOf(said: Said): { model: Model; problems: Problems } {
  const [inSystem, inAreas, inAgents, inBackgrounds, inState, inWorld, inWords]: Problems[] = [[], [], [], [], [], [], []];
  const words = said.words ?? [];
  const at = (file: keyof NonNullable<Said['lines']>): Place => placeOf(`${file}.yml`, said.lines?.[file]);
  const system = systemOf(said.system, inSystem, at('system'));
  const areas = plain(said.areas, 'area', inAreas, at('areas'));
  inAreas.push(...unplaced(areas, words));
  const agents = agentsOf(said.agents, inAgents, at('agents'));
  const backgrounds = plain(said.backgrounds, 'background', inBackgrounds, at('backgrounds'));
  const observed = observedIn(said.state, inState, at('state'));
  const known = knownIn(said.world, agents, inWorld, at('world'));
  const conditions = conditionsOf(words, inWords);
  const definitions = definitionsOf(words, observed.state.map((one) => one.name), inWords);
  const types = words.flatMap((one) => typesOf(one.types ?? '', one.area, inWords));
  for (const condition of conditions) if (condition.violated && !named(known.actors, condition.violated.actor)) inWords.push(`condition "${condition.description}": nobody is called "${condition.violated.actor}" in the world`);
  const problems = [...under('system.yml', inSystem), ...under('areas.yml', inAreas), ...under('agents.yml', inAgents), ...under('backgrounds.yml', inBackgrounds), ...under('state.yml', inState), ...under('world.yml', inWorld), ...inWords];
  return { model: { system, areas, agents, backgrounds, ...known, ...observed, definitions, conditions, types }, problems };
}
