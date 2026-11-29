// What a suite says apart from its operations, as it is written (YAML, already parsed), becomes
// its model: the areas, the agents, the Backgrounds, the state, the world, and the words of each
// area. Pure: what cannot be read is told as a problem, and never guessed.
import { citizenOf, list, record, text } from './citizens.ts';
import { placeOf } from './lines.ts';
import type { Lines, Place } from './lines.ts';
import type { Says, Written } from './citizens.ts';
import { RESERVED } from './naming.ts';
import { itemObservedOf, observedOf, signatureOf } from './notation.ts';
import { named } from './suite.ts';
import type { Actor, Agent, Citizen, Home, Model, ShownByDatabase, StateVariable, System, ToldByWeb } from './suite.ts';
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

const PLAIN = /^[a-z_][a-z0-9_]*$/;
const EARLIER = 'the form of opspicy 0.3, which `opspicy upgrade` rewrites';

/** What a state says of its item: `board(id)`, the name one is read by and what it is known by. */
function itemOf(name: string, written: unknown, problems: Problems): StateVariable['item'] {
  if (written === undefined || written === null) return undefined;
  try {
    const { name: item, parameters } = signatureOf(written);
    if (!parameters.length) throw new Error(`an item is known by something, as in "board(id)", got ${JSON.stringify(written)}`);
    if (RESERVED.includes(item)) throw new Error(`the name "${item}" is taken by the suite`);
    return { name: item, key: parameters };
  } catch (error) {
    problems.push(`state "${name}": "item": ${error instanceof Error ? error.message : error}`);
    return undefined;
  }
}

/** How the front door tells a state: the route that tells it whole, or that route and the one that tells one item, each under the name of what it tells. */
function webOf(name: string, item: StateVariable['item'], written: unknown, problems: Problems): { web?: ToldByWeb; formaldef?: string } {
  if (written === undefined || written === null) return {};
  const routes = typeof written === 'string' ? { [name]: written } : record(written);
  const one = item ? `${item.name}(${item.key.join(', ')})` : '';
  const mine: Problems = [];
  for (const key of Object.keys(routes)) if (key !== name && (!item || signed(key) !== signed(one))) mine.push(`"${key}" is not what a route tells: "${name}"${item ? `, or one item, "${one}"` : ''}`);
  const whole = routes[name];
  const single = Object.entries(routes).find(([key]) => item && signed(key) === signed(one))?.[1];
  if (typeof written !== 'string' && !Object.keys(routes).length) mine.push('it says the route that tells it, as in "GET /api/boards -> Boards"');
  try {
    if (whole === undefined) throw new Error(`it says the route that tells "${name}" whole${typeof written === 'string' ? '' : `, under "${name}"`}`);
    const web: ToldByWeb = { ...observedOf(whole), ...(single !== undefined && item ? { one: itemObservedOf(single, item.key) } : {}) };
    problems.push(...mine.map((problem) => `state "${name}": "web": ${problem}`));
    return { web, formaldef: text(whole) };
  } catch (error) {
    problems.push(...[...mine, String(error instanceof Error ? error.message : error)].map((problem) => `state "${name}": "web": ${problem}`));
    return {};
  }
}

/** A signature whatever its spacing: `board( id )` is `board(id)`. */
const signed = (written: string): string => written.replace(/\s+/g, '');

/** How the database shows a state: a table, the columns its rows are known by (the item's key, unless it says others), and those read of it. */
function dbOf(name: string, item: StateVariable['item'], written: unknown, problems: Problems): ShownByDatabase | undefined {
  if (written === undefined || written === null) return undefined;
  const raw = record(written);
  const names = (given: unknown): string[] => list(given).map(text).filter(Boolean);
  const mine: Problems = Object.keys(raw).filter((key) => !['table', 'key', 'attributes'].includes(key)).map((key) => `"${key}" is not something it says (table, key, attributes)`);
  // A column is said by its name, or with the attribute it is: `filter_json: filter`.
  const columns = list(raw.attributes).map((one): [string, string?] => (typeof one === 'string' ? [one.trim()] : (Object.entries(record(one)).map(([column, attribute]): [string, string] => [column, text(attribute)])[0] ?? [''])));
  const named = Object.fromEntries(columns.filter(([, attribute]) => attribute !== undefined));
  const shown = { table: text(raw.table), key: raw.key === undefined ? item?.key ?? [] : names(raw.key), attributes: columns.map(([column]) => column), ...(Object.keys(named).length ? { named } : {}) };
  if (columns.some(([column, attribute]) => !column || (attribute !== undefined && !/^[A-Za-z_]\w*$/.test(attribute))) || columns.length !== list(raw.attributes).length) mine.push('an attribute is a column by its plain name, or a column and the attribute it is, as in "filter_json: filter"');
  if (!item) mine.push('a table holds items: the state says its "item", as in "board(id)"');
  else if (shown.key.length !== item.key.length) mine.push(`its key is that of the item, ${item.key.join(', ')}: as many columns, in that order`);
  if (!shown.table || ![shown.table, ...shown.key, ...shown.attributes].every((identifier) => PLAIN.test(identifier))) mine.push('a table, its key and its attributes, each by its plain name');
  problems.push(...mine.map((problem) => `state "${name}": "db": ${problem}`));
  return mine.length ? undefined : shown;
}

function stateOf(item: Written, problems: Problems): StateVariable {
  const { name, description, source, raw } = item;
  if (RESERVED.includes(name)) problems.push(`state "${name}": the name is taken by the suite`);
  if ('formaldef' in raw) problems.push(`state "${name}": its route is said as "web", no longer as "formaldef": ${EARLIER}`);
  const its = itemOf(name, raw.item, problems);
  const { web, formaldef } = webOf(name, its, raw.web, problems);
  const db = dbOf(name, its, raw.db, problems);
  if (raw.web === undefined && raw.db === undefined && !('formaldef' in raw)) problems.push(`state "${name}" says what observes it: "web", the route that tells it, or "db", the table that shows it`);
  return { name, description, source, ...(formaldef ? { formaldef } : {}), ...(its ? { item: its } : {}), ...(web ? { web } : {}), ...(db ? { db } : {}) };
}

/** The names the state gives: each variable and each item, once. */
function twiceNamed(state: StateVariable[]): Problems {
  const names = state.map((one) => one.name);
  return state.flatMap((one) => {
    const item = one.item?.name;
    if (!item) return [];
    if (names.includes(item)) return [`state "${one.name}": its item is called "${item}", which is a state`];
    return state.find((other) => other.item?.name === item) !== one ? [`state "${one.name}": its item is called "${item}", as the item of another state is`] : [];
  });
}

/** What is observed, from `state.yml`: the state variables, each with what observes it. */
function observedIn(written: unknown, problems: Problems, place: Place): Pick<Model, 'state'> & { description?: string } {
  const raw = record(written);
  for (const key of Object.keys(raw)) {
    if (key === 'relations') problems.push(`"relations" is no longer a list of its own: what the database shows is a state, which says its table as "db": ${EARLIER}`);
    else if (!['description', 'state'].includes(key)) problems.push(`"${key}" is not something it says (description, state)`);
  }
  const description = describedBy(raw.description, problems);
  const state = listed('state', raw.state, problems, (at) => place('state', at), { also: ['item', 'web', 'db', 'formaldef'] }).map((item) => stateOf(item, problems));
  problems.push(...twiceNamed(state));
  return { ...(description ? { description } : {}), state };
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
  const [inSystem, inAreas, inAgents, inBackgrounds, inState, inWorld, inWords]: Problems[] = [[], [], [], [], [], [], []];
  const words = said.words ?? [];
  const at = (file: Home): Place => placeOf(`${file}.yml`, said.lines?.[file]);
  /** Where an item of the list of a file is: under the key the file says it by. */
  const within = (file: Home, key: string): Place => (...path) => at(file)(key, ...path);
  const { system, description: ofSystem } = systemOf(said.system, inSystem, at('system'));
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
  const definitions = definitionsOf(words, observed.state.flatMap((one) => [one.name, ...(one.item ? [one.item.name] : [])]), inWords);
  const types = words.flatMap((one) => typesOf(one.types ?? '', one.area, inWords));
  for (const condition of conditions) if (condition.violated && !named(known.actors, condition.violated.actor)) inWords.push(`condition "${condition.description}": nobody is called "${condition.violated.actor}" in the world`);
  const texts = { system: ofSystem, areas: areasFile.description, agents: agentsFile.description, backgrounds: backgroundsFile.description, state: ofState, world: ofWorld };
  const descriptions = Object.fromEntries(Object.entries(texts).filter(([, text]) => text)) as Model['descriptions'];
  const problems = [...under('system.yml', inSystem), ...under('areas.yml', inAreas), ...under('agents.yml', inAgents), ...under('backgrounds.yml', inBackgrounds), ...under('state.yml', inState), ...under('world.yml', inWorld), ...inWords];
  return { model: { system, descriptions, areas, agents, backgrounds, ...known, ...observed, definitions, conditions, types }, problems };
}
