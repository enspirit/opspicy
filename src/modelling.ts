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
import type { Actor, Agent, Citizen, DomainObject, Home, Model, Relation, StateVariable, System } from './suite.ts';
import { conditionsOf, definitionsOf, typesOf } from './words.ts';
import type { AreaSaid } from './words.ts';

type Problems = string[];

/** What a suite says apart from its operations, as it is written: in the files of its specification, and by area. */
export interface Said {
  system?: unknown;
  objects?: unknown;
  areas?: unknown;
  agents?: unknown;
  backgrounds?: unknown;
  state?: unknown;
  world?: unknown;
  /** Where each of those files says what, by its name without `.yml`. */
  lines?: Partial<Record<Home, Lines>>;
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
function observedIn(written: unknown, problems: Problems, place: Place): Pick<Model, 'state' | 'relations'> & { description?: string } {
  const raw = record(written);
  for (const key of Object.keys(raw)) if (!['description', 'state', 'relations'].includes(key)) problems.push(`"${key}" is not something it says (description, state, relations)`);
  const description = describedBy(raw.description, problems);
  return {
    ...(description ? { description } : {}),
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
function knownIn(written: unknown, agents: Agent[], problems: Problems, place: Place): Pick<Model, 'actors' | 'world'> & { description?: string } {
  const { actors, description: written_, ...world } = record(written);
  if ('requester' in world) problems.push('"requester" is who calls, which a case says');
  const description = describedBy(written_, problems);
  return { ...(description ? { description } : {}), actors: listed('actor', actors, problems, (at) => place('actors', at), { also: ['is', 'with'] }).map((item) => actorOf(item, agents, problems)), world };
}

/** A description of a file at the root: what its section is about, in Markdown. */
function describedBy(written: unknown, problems: Problems): string | undefined {
  if (written === undefined || written === null) return undefined;
  if (typeof written === 'string' && written.trim()) return written.trim();
  problems.push('"description" is a text, in Markdown');
  return undefined;
}

/**
 * A file at the root that lists citizens: a map of its description and its list, under the name
 * the file says them by. A list alone was the form of opspicy 0.2, which `opspicy upgrade` rewrites.
 */
function sectionOf(written: unknown, key: string, problems: Problems): { description?: string; list: unknown } {
  if (Array.isArray(written)) {
    problems.push(`it says its "description" and its "${key}": a list alone is the form of opspicy 0.2, which \`opspicy upgrade\` rewrites`);
    return { list: written };
  }
  if (written !== undefined && written !== null && typeof written !== 'object') problems.push(`it says its "description" and its "${key}"`);
  const raw = record(written);
  for (const other of Object.keys(raw)) if (!['description', key].includes(other)) problems.push(`"${other}" is not something it says (description, ${key})`);
  const description = describedBy(raw.description, problems);
  return { ...(description ? { description } : {}), list: raw[key] };
}

/** What the specified system is called and is, from `system.yml`. */
function systemOf(written: unknown, problems: Problems, place: Place): { system: System; description?: string } {
  if (written !== undefined && written !== null && (typeof written !== 'object' || Array.isArray(written))) problems.push('it says the "name" of the system, and its "description"');
  const raw = record(written);
  for (const key of Object.keys(raw)) if (!['name', 'description'].includes(key)) problems.push(`"${key}" is not something it says (name, description)`);
  const system: System = {};
  if (raw.name !== undefined && raw.name !== null) {
    if (typeof raw.name === 'string' && raw.name.trim()) system.name = raw.name.trim();
    else problems.push('"name" is the name of the system, a text');
  }
  if (Object.keys(raw).length) system.source = place();
  const description = describedBy(raw.description, problems);
  return { system, ...(description ? { description } : {}) };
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
  const [inSystem, inObjects, inAreas, inAgents, inBackgrounds, inState, inWorld, inWords]: Problems[] = [[], [], [], [], [], [], [], []];
  const words = said.words ?? [];
  const at = (file: Home): Place => placeOf(`${file}.yml`, said.lines?.[file]);
  /** Where an item of the list of a file is: under the key the file says it by. */
  const within = (file: Home, key: string): Place => (...path) => at(file)(key, ...path);
  const { system, description: ofSystem } = systemOf(said.system, inSystem, at('system'));
  const objectsFile = sectionOf(said.objects, 'objects', inObjects);
  const objects: DomainObject[] = listed('object', objectsFile.list, inObjects, within('objects', 'objects'), { also: ['type'] }).map(({ name, description, source, raw }) => ({ name, description, source, ...(text(raw.type) ? { type: text(raw.type) } : {}) }));
  const areasFile = sectionOf(said.areas, 'areas', inAreas);
  const areas = plain(areasFile.list, 'area', inAreas, within('areas', 'areas'));
  inAreas.push(...unplaced(areas, words));
  const agentsFile = sectionOf(said.agents, 'agents', inAgents);
  const agents = agentsOf(agentsFile.list, inAgents, within('agents', 'agents'));
  const backgroundsFile = sectionOf(said.backgrounds, 'backgrounds', inBackgrounds);
  const backgrounds = plain(backgroundsFile.list, 'background', inBackgrounds, within('backgrounds', 'backgrounds'));
  const { description: ofState, ...observed } = observedIn(said.state, inState, at('state'));
  const { description: ofWorld, ...known } = knownIn(said.world, agents, inWorld, at('world'));
  const conditions = conditionsOf(words, inWords);
  const definitions = definitionsOf(words, observed.state.map((one) => one.name), inWords);
  const types = words.flatMap((one) => typesOf(one.types ?? '', one.area, inWords));
  for (const condition of conditions) if (condition.violated && !named(known.actors, condition.violated.actor)) inWords.push(`condition "${condition.description}": nobody is called "${condition.violated.actor}" in the world`);
  const texts = { system: ofSystem, objects: objectsFile.description, areas: areasFile.description, agents: agentsFile.description, backgrounds: backgroundsFile.description, state: ofState, world: ofWorld };
  const descriptions = Object.fromEntries(Object.entries(texts).filter(([, text]) => text)) as Model['descriptions'];
  const problems = [...under('system.yml', inSystem), ...under('objects.yml', inObjects), ...under('areas.yml', inAreas), ...under('agents.yml', inAgents), ...under('backgrounds.yml', inBackgrounds), ...under('state.yml', inState), ...under('world.yml', inWorld), ...inWords];
  return { model: { system, descriptions, objects, areas, agents, backgrounds, ...known, ...observed, definitions, conditions, types }, problems };
}
