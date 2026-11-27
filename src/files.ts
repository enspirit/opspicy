// The suite as it is on disk. What it says is in one directory, apart from how it is run, and
// by area: what an area says is in its directory, beside its operations and its observations, one
// file each. An observation is specified as an operation is, and only reads. Read
// whole, with everything that cannot be read told.
//
//   config.ts                                how the suite meets the system (configuration.ts)
//   specification/
//     state.yml                             what is observed: the routes that tell, the relations behind
//     world.yml                             what the runner knows: who calls, and what they hold
//     _shared/predicates.yml, functions.yml, conditions.yml, types.elo   what every area says
//     <area>/predicates.yml, functions.yml, conditions.yml, types.elo    what one area says
//     <area>/operations/<Operation>.yml     what changes the state
//     <area>/observations/<Observation>.yml what only reads it
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { meaningOf, typesDeclared } from './meaning.ts';
import type { Meaning } from './meaning.ts';
import { misnamed } from './naming.ts';
import { crowded, definitionOf } from './notation.ts';
import type { Names } from './naming.ts';
import { modelOf, operationOf } from './reading.ts';
import type { Said } from './reading.ts';
import { isPre } from './suite.ts';
import type { Definition, Model, Operation, Suite } from './suite.ts';

function written(path: string, problems: string[]): unknown {
  try {
    return parse(readFileSync(path, 'utf8'));
  } catch (error) {
    problems.push(`${path}: ${String(error instanceof Error ? error.message : error).split('\n')[0]}`);
    return {};
  }
}

const named = (directory: string, extension: string): string[] => (existsSync(directory) ? readdirSync(directory, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith(extension)).sort() : []);

/** What a suite names, that its meanings may read. */
export const namesOf = (model: Model): Names => ({
  states: Object.keys(model.state),
  relations: Object.keys(model.relations),
  actors: Object.keys(model.actors),
  definitions: model.definitions,
  types: model.told,
  columns: Object.fromEntries(Object.entries(model.relations).map(([name, relation]) => [name, [...relation.key, ...relation.attributes]])),
});

/** Where a suite says what it specifies. */
export const SPECIFICATION = 'specification';
/** Where every area's words are. */
export const SHARED = '_shared';
/** Where an area files what changes the state, and what only reads it. */
const OPERATIONS = 'operations';
const OBSERVATIONS = 'observations';
const STATE = 'state.yml';
const WORLD = 'world.yml';
const SAID = ['predicates.yml', 'functions.yml', 'conditions.yml', 'types.elo', OPERATIONS, OBSERVATIONS];

/** The areas of a suite: the directories of its specification, what every area says first. What is there and is not read is told. */
function areasOf(root: string, problems: string[]): string[] {
  const held = (directory: string): string[] => readdirSync(join(root, directory), { withFileTypes: true }).map((entry) => entry.name).sort();
  const areas = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  for (const name of held('')) if (!areas.includes(name) && ![STATE, WORLD].includes(name)) problems.push(`${name} is not read: a specification holds ${STATE}, ${WORLD} and its areas`);
  for (const area of areas) {
    const others = held(area).filter((name) => !SAID.includes(name));
    if (others.length === held(area).length) problems.push(`${area}/ says nothing: an area holds ${SAID.join(', ')}`);
    else for (const name of others) problems.push(`${area}/${name} is not read: an area holds ${SAID.join(', ')}`);
  }
  return [...areas.filter((area) => area === SHARED), ...areas.filter((area) => area !== SHARED)];
}

/** The types of the suite as one text: what every area uses first, since a type is declared before it is used. */
const typesOf = (root: string, areas: string[]): string => areas.map((area) => join(root, area, 'types.elo')).filter((file) => existsSync(file)).map((file) => readFileSync(file, 'utf8')).join('\n');

/** What the suite says apart from its operations, as it is written: the state, the world, and the words of each area. */
function saidIn(root: string, areas: string[], problems: string[]): Said {
  const said = (name: string): unknown[] => areas.map((area) => join(root, area, name)).filter((file) => existsSync(file)).flatMap((file) => written(file, problems)).filter((item) => item !== null && item !== undefined);
  return { state: written(join(root, STATE), problems), world: written(join(root, WORLD), problems), predicates: said('predicates.yml'), functions: said('functions.yml'), conditions: said('conditions.yml') };
}

/** The files of an area, each from the specification: `boards/operations/CreateBoard.yml`, then `boards/observations/ListBoards.yml`. */
const filed = (root: string, area: string, as: string): string[] => named(join(root, area, as), '.yml').map((file) => join(area, as, file));
const specified = (root: string, areas: string[]): string[] => areas.flatMap((area) => [...filed(root, area, OPERATIONS), ...filed(root, area, OBSERVATIONS)]);
const observes = (file: string): boolean => file.split(/[\\/]/)[1] === OBSERVATIONS;

/**
 * What Elo cannot read, or a type nobody declares, in an operation. A condition is read here
 * too: where it is said decides the moment it speaks of.
 */
function unreadable(operation: Operation, meaning: Meaning, types: string[]): string[] {
  const clauses = [...operation.clauses, ...operation.cases.flatMap((kase) => kase.and)].filter((clause) => clause.means);
  const declared = (type?: string): string | undefined => (type && types.includes(type) ? type : undefined);
  const exchanged = { input: declared(operation.input), output: declared(operation.output) };
  const said = clauses.map((clause) => [clause.says, meaning.unreadable(clause.means ?? '', isPre(clause) ? 'pre' : 'post', exchanged)] as const);
  const given = operation.cases.filter((kase) => typeof kase.input === 'string').map((kase) => [`the input of "${kase.when}"`, meaning.unreadable(kase.input as string, 'given')] as const);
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
  ...model.definitions.map((one) => [`${one.kind} "${one.name}"`, misnamed(one.means, namesOf(model)) ?? meaning.unreadable(one.name, 'post') ?? misfiled(one, meaning)] as const),
  ...model.conditions.map((condition) => [`condition "${condition.says}"`, meaning.unreadable(condition.means, 'post')] as const),
].flatMap(([what, problem]) => (problem ? [`${what}: ${problem}`] : []));

/** The cases of a file that no empty line sets apart from the one before. */
const unaired = (root: string, file: string): string[] => (existsSync(join(root, file)) ? crowded(readFileSync(join(root, file), 'utf8')) : []).map((line) => `${file}: line ${line}: an empty line sets a case apart from the one before`);

function duplicates(operations: Operation[]): string[] {
  const names = operations.map((operation) => operation.name);
  return [...new Set(names.filter((name, at) => names.indexOf(name) !== at))].map((name) => `two files specify the operation "${name}"`);
}

/** The area each predicate and function is said in: the file it is written in, beside its area. */
function areaOfDefinitions(root: string, areas: string[]): Map<string, string> {
  const found = new Map<string, string>();
  for (const area of areas) {
    for (const [kind, file] of [['predicate', 'predicates.yml'], ['function', 'functions.yml']] as const) {
      const path = join(root, area, file);
      if (!existsSync(path)) continue;
      const items = written(path, []);
      for (const item of Array.isArray(items) ? items : []) {
        try {
          found.set(`${kind}:${definitionOf(kind, item).name}`, area);
        } catch {
          /* told by the reader of the file */
        }
      }
    }
  }
  return found;
}

/** The area each condition is said in: the file it is written in, beside its area, by the sentence it says. */
function areaOfConditions(root: string, areas: string[]): Map<string, string> {
  const found = new Map<string, string>();
  for (const area of areas) {
    const path = join(root, area, 'conditions.yml');
    if (!existsSync(path)) continue;
    const items = written(path, []);
    for (const item of Array.isArray(items) ? items : []) {
      const says = (item as { says?: unknown } | null)?.says;
      if (typeof says === 'string') found.set(says.trim(), area);
    }
  }
  return found;
}

/** Reads the suite of a directory. */
export function readSuite(suite: string): Suite {
  const root = join(suite, SPECIFICATION);
  const problems: string[] = [];
  if (!existsSync(root)) return { model: modelOf({}).model, types: '', operations: [], problems: [`${suite} holds no ${SPECIFICATION}/: nothing is specified`] };
  const areas = areasOf(root, problems);
  const { model, problems: inModel } = modelOf(saidIn(root, areas, problems));
  const areaOf = areaOfDefinitions(root, areas);
  for (const one of model.definitions) one.area = areaOf.get(`${one.kind}:${one.name}`);
  const conditionAreas = areaOfConditions(root, areas);
  for (const one of model.conditions) one.area = conditionAreas.get(one.says);
  const types = typesOf(root, areas);
  for (const [name, type] of Object.entries(model.told)) {
    if (typesDeclared(types).includes(type)) continue;
    inModel.push(`${STATE}: state "${name}": "${type}" is not a type of the suite`);
    delete model.told[name];
  }
  const meaning = meaningOf(types, namesOf(model));
  const typesProblem = meaning.unreadable(`${types}\ntrue`);
  const files = specified(root, areas);
  const read = files.map((file) => operationOf(file, written(join(root, file), problems), model, observes(file)));
  const operations = read.map(({ operation }) => operation);
  const inWords = unreadableWords(model, meaning);
  problems.push(...inModel, ...(typesProblem ? [`the types: ${typesProblem}`] : []), ...inWords, ...read.flatMap((one) => one.problems));
  if (!typesProblem && !inWords.length) problems.push(...operations.flatMap((operation) => unreadable(operation, meaning, typesDeclared(types))));
  return { model, types, operations, problems: [...problems, ...duplicates(operations), ...files.flatMap((file) => unaired(root, file))] };
}
