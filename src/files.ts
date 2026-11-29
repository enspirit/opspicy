// The suite as it is on disk. What it says is in one directory, apart from how it is run, and
// by area: what an area says is in its directory, beside its operations and its observations, one
// file each. An observation is specified as an operation is, and only reads. Read
// whole, with everything that cannot be read told.
//
//   config.ts                                how the suite meets the system (configuration.ts)
//   specification/
//     system.yml                            what the specified system is called, and is (optional)
//     areas.yml, agents.yml, backgrounds.yml  the areas, who performs operations, where a case starts
//     state.yml                             the state variables, and what observes each: a route, a table
//     world.yml                             what the runner knows: who calls, and what they hold
//     _shared/predicates.yml, functions.yml, conditions.yml, types.elo   what every area says
//     <area>/predicates.yml, functions.yml, conditions.yml, types.elo    what one area says
//     <area>/operations/<Operation>.yml     what changes the state
//     <area>/observations/<Observation>.yml what only reads it
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { sharedAddresses } from './addresses.ts';
import { linesOf } from './lines.ts';
import type { Lines } from './lines.ts';
import { meaningOf, typesDeclared } from './meaning.ts';
import type { Meaning } from './meaning.ts';
import { modelOf } from './modelling.ts';
import type { Said } from './modelling.ts';
import { misnamed } from './naming.ts';
import { crowded } from './notation.ts';
import type { Names } from './naming.ts';
import { operationOf } from './reading.ts';
import { NOTHING_SAID, isBefore, observedBy } from './suite.ts';
import type { Definition, Model, Operation, Suite } from './suite.ts';
import type { AreaSaid } from './words.ts';

/**
 * A YAML file as it was written, and where each thing is in it. What cannot be read is told, and
 * is nothing: under the name the file is told by, which of an operation is its file from the
 * specification, as every problem of it begins. A run narrowed to others tells them apart by it.
 */
function written(path: string, problems: string[], as = path): { data: unknown; lines?: Lines } {
  try {
    const text = readFileSync(path, 'utf8');
    return { data: parse(text), lines: linesOf(text) };
  } catch (error) {
    problems.push(`${as}: ${String(error instanceof Error ? error.message : error).split('\n')[0]}`);
    return { data: {} };
  }
}

const named = (directory: string, extension: string): string[] => (existsSync(directory) ? readdirSync(directory, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith(extension)).sort() : []);

/** What a suite names, that its formaldefs may read. */
export function namesOf(model: Model): Names {
  const told = observedBy(model, 'web');
  const kept = observedBy(model, 'db');
  return {
    states: told.map((one) => one.name),
    relations: kept.map((one) => one.name),
    items: model.state.flatMap((one) => (one.item ? [{ name: one.item.name, of: one.name, key: one.item.key, web: Boolean(one.web), ...(one.db ? { db: one.db.key } : {}) }] : [])),
    actors: model.actors.map((one) => one.name),
    definitions: model.definitions,
    types: Object.fromEntries(told.flatMap((one) => (one.web?.type ? [[one.name, one.web.type]] : []))),
    members: Object.fromEntries(told.flatMap((one) => (one.web?.member ? [[one.name, one.web.member]] : []))),
    columns: Object.fromEntries(kept.map((one) => [one.name, [...one.db!.key, ...one.db!.attributes]])),
  };
}

/** Where a suite says what it specifies. */
export const SPECIFICATION = 'specification';
/** Where every area's words are. */
export const SHARED = '_shared';
/** Where an area files what changes the state, and what only reads it. */
const OPERATIONS = 'operations';
const OBSERVATIONS = 'observations';
const STATE = 'state.yml';
const WORLD = 'world.yml';
const AREAS = 'areas.yml';
const AGENTS = 'agents.yml';
const BACKGROUNDS = 'backgrounds.yml';
const SYSTEM = 'system.yml';
/** What a specification holds beside its areas. */
const HELD = [SYSTEM, AREAS, AGENTS, BACKGROUNDS, STATE, WORLD];
const SAID = ['predicates.yml', 'functions.yml', 'conditions.yml', 'types.elo', OPERATIONS, OBSERVATIONS];

/** What is filed with the operations or the observations of an area and is not a `.yml` file: it would be there, and not read. */
function strays(root: string, area: string, problems: string[]): void {
  for (const as of [OPERATIONS, OBSERVATIONS]) {
    const filed = existsSync(join(root, area, as)) ? readdirSync(join(root, area, as), { recursive: true, encoding: 'utf8' }).sort() : [];
    const others = filed.filter((file) => !file.endsWith('.yml') && !statSync(join(root, area, as, file)).isDirectory());
    for (const file of others) problems.push(`${join(area, as, file)} is not read: what is filed in ${as}/ is a file each, <Name>.yml`);
  }
}

/** The areas of a suite: the directories of its specification, what every area says first. What is there and is not read is told. */
function areasOf(root: string, problems: string[]): string[] {
  const held = (directory: string): string[] => readdirSync(join(root, directory), { withFileTypes: true }).map((entry) => entry.name).sort();
  const areas = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  for (const name of held('')) if (!areas.includes(name) && !HELD.includes(name)) problems.push(`${name} is not read: a specification holds ${HELD.join(', ')} and its areas`);
  for (const area of areas) {
    const others = held(area).filter((name) => !SAID.includes(name));
    if (others.length === held(area).length) problems.push(`${area}/ says nothing: an area holds ${SAID.join(', ')}`);
    else for (const name of others) problems.push(`${area}/${name} is not read: an area holds ${SAID.join(', ')}`);
    strays(root, area, problems);
  }
  return [...areas.filter((area) => area === SHARED), ...areas.filter((area) => area !== SHARED)];
}

/** What one area says, as it is written: its three lists, and its types as a text. */
function saidBy(root: string, area: string, problems: string[]): AreaSaid {
  const said = (name: string): { data?: unknown; lines?: Lines } => (existsSync(join(root, area, name)) ? written(join(root, area, name), problems) : {});
  const [predicates, functions, conditions] = [said('predicates.yml'), said('functions.yml'), said('conditions.yml')];
  const types = join(root, area, 'types.elo');
  return { area, predicates: predicates.data, functions: functions.data, conditions: conditions.data, types: existsSync(types) ? readFileSync(types, 'utf8') : undefined, lines: { predicates: predicates.lines, functions: functions.lines, conditions: conditions.lines } };
}

/** What the suite says apart from its operations, as it is written: its own files, and the words of each area. */
function saidIn(root: string, areas: string[], problems: string[]): Said {
  const said = (name: string): { data?: unknown; lines?: Lines } => (existsSync(join(root, name)) ? written(join(root, name), problems) : {});
  const [system, areasSaid, agents, backgrounds, state, world] = [SYSTEM, AREAS, AGENTS, BACKGROUNDS, STATE, WORLD].map(said);
  const lines = { system: system?.lines, areas: areasSaid?.lines, agents: agents?.lines, backgrounds: backgrounds?.lines, state: state?.lines, world: world?.lines };
  return { system: system?.data, areas: areasSaid?.data, agents: agents?.data, backgrounds: backgrounds?.data, state: state?.data, world: world?.data, lines, words: areas.map((area) => saidBy(root, area, problems)) };
}

/** The types of the suite as one text: what every area uses first, since a type is declared before it is used. */
const typesIn = (said: Said): string => (said.words ?? []).flatMap((one) => (one.types === undefined ? [] : [one.types])).join('\n');

/** The files of an area, each from the specification: `boards/operations/CreateBoard.yml`, then `boards/observations/ListBoards.yml`. */
const filed = (root: string, area: string, as: string): string[] => named(join(root, area, as), '.yml').map((file) => join(area, as, file));
const specified = (root: string, areas: string[]): string[] => areas.flatMap((area) => [...filed(root, area, OPERATIONS), ...filed(root, area, OBSERVATIONS)]);
const observes = (file: string): boolean => file.split(/[\\/]/)[1] === OBSERVATIONS;

/**
 * What Elo cannot read, or a type nobody declares, in an operation. A condition is read here
 * too: where it is said decides the moment it speaks of.
 */
function unreadable(operation: Operation, meaning: Meaning, types: string[]): string[] {
  const clauses = [...operation.clauses, ...operation.cases.flatMap((kase) => kase.and)].filter((clause) => clause.formaldef);
  const declared = (type?: string): string | undefined => (type && types.includes(type) ? type : undefined);
  const exchanged = { input: declared(operation.input), output: declared(operation.output) };
  const said = clauses.map((clause) => [clause.description, meaning.unreadable(clause.formaldef ?? '', isBefore(clause) ? 'pre' : 'post', exchanged)] as const);
  const given = operation.cases.filter((kase) => typeof kase.input === 'string').map((kase) => [`the input of "${kase.description}"`, meaning.unreadable(kase.input as string, 'given')] as const);
  const unknown = [operation.input, operation.output].filter((type) => type && !types.includes(type)).map((type) => `"${type}" is not a type of the suite`);
  return [...unknown, ...[...said, ...given].flatMap(([says, problem]) => (problem ? [`"${says}": ${problem}`] : []))].map((problem) => `${operation.file}: ${problem}`);
}

/** A predicate is true or false, and a function gives something else: told where Elo knows better. */
function misfiled(one: Definition, meaning: Meaning): string | null {
  const decides = meaning.decides(one.name);
  if (one.kind === 'predicate' && decides === false) return 'it gives something else than true or false: it is a function, said in functions.yml';
  return one.kind === 'function' && decides === true ? 'it is true or false: it is a predicate, said in predicates.yml' : null;
}

/** A predicate or a function is read alone, by its name; a condition where everything is named, as a postcondition is. */
const unreadableWords = (model: Model, meaning: Meaning): string[] => [
  ...model.definitions.map((one) => [`${one.kind} "${one.name}"`, misnamed(one.formaldef, namesOf(model)) ?? meaning.unreadable(one.name, 'post') ?? misfiled(one, meaning)] as const),
  ...model.conditions.map((condition) => [`condition "${condition.description}"`, meaning.unreadable(condition.formaldef, 'post')] as const),
].flatMap(([what, problem]) => (problem ? [`${what}: ${problem}`] : []));

/** The cases of a file that no empty line sets apart from the one before. */
const unaired = (root: string, file: string): string[] => (existsSync(join(root, file)) ? crowded(readFileSync(join(root, file), 'utf8')) : []).map((line) => `${file}: line ${line}: an empty line sets a case apart from the one before`);

function duplicates(operations: Operation[]): string[] {
  const names = operations.map((operation) => operation.name);
  return [...new Set(names.filter((name, at) => names.indexOf(name) !== at))].map((name) => `two files specify the operation "${name}"`);
}

/** The states whose type no area declares, of what tells them whole or of one item: told, and read as states of no type. */
function untyped(model: Model, declared: string[]): string[] {
  const problems: string[] = [];
  for (const one of model.state) {
    for (const told of [one.web, one.web?.one]) {
      if (!told?.type || declared.includes(told.type)) continue;
      problems.push(`${STATE}: state "${one.name}": "${told.type}" is not a type of the suite`);
      told.type = undefined;
    }
  }
  return problems;
}

/** Reads the suite of a directory. */
export function readSuite(suite: string): Suite {
  const root = join(suite, SPECIFICATION);
  const problems: string[] = [];
  if (!existsSync(root)) return { model: NOTHING_SAID, types: '', operations: [], problems: [`${suite} holds no ${SPECIFICATION}/: nothing is specified`] };
  const areas = areasOf(root, problems);
  const said = saidIn(root, areas, problems);
  const { model, problems: inModel } = modelOf(said);
  const types = typesIn(said);
  inModel.push(...untyped(model, typesDeclared(types)));
  const meaning = meaningOf(types, namesOf(model));
  const typesProblem = meaning.unreadable(`${types}\ntrue`);
  const files = specified(root, areas);
  const read = files.map((file) => {
    const { data, lines } = written(join(root, file), problems, file);
    return operationOf(file, data, model, observes(file), lines);
  });
  const operations = read.map(({ operation }) => operation);
  const inWords = unreadableWords(model, meaning);
  problems.push(...inModel, ...(typesProblem ? [`the types: ${typesProblem}`] : []), ...inWords, ...read.flatMap((one) => one.problems));
  if (!typesProblem && !inWords.length) problems.push(...operations.flatMap((operation) => unreadable(operation, meaning, typesDeclared(types))));
  return { model, types, operations, problems: [...problems, ...duplicates(operations), ...sharedAddresses(operations, model), ...files.flatMap((file) => unaired(root, file))] };
}
