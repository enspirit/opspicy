// The suite as it is on disk. What it says is in one directory, apart from how it is run, and
// by module: what a module says is in its directory, its state among it, beside its operations and
// its observations, one file each. The modules are read in the order system.yml lists them. An observation is specified as an operation is, and only reads. Read
// whole, with everything that cannot be read told.
//
//   config.ts                                how the suite meets the system (configuration.ts)
//   specification/
//     system.yml                            what the specified system is called, and is, and its modules, in order
//     agents.yml, backgrounds.yml           who performs operations, where a case starts
//     world.yml                             what the runner knows: who calls, and what they hold
//     <module>/state.yml                    the state variables it keeps, and what observes each: a route, a table
//     <module>/predicates.yml, functions.yml, conditions.yml, types.elo    what it says
//     <module>/operations/<Operation>.yml     what changes the state
//     <module>/observations/<Observation>.yml what only reads it
//     scenarios/<scenario>.yml              a chain of operations, from one Background: no module
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { sharedAddresses, together } from './addresses.ts';
import { whole } from './finding.ts';
import { inputMisfit } from './judging.ts';
import { linesOf } from './lines.ts';
import type { Lines } from './lines.ts';
import { meaningOf, typesDeclared } from './meaning.ts';
import type { Meaning } from './meaning.ts';
import { inOrder, modelOf } from './modelling.ts';
import type { Said } from './modelling.ts';
import { misnamed } from './naming.ts';
import { crowded } from './notation.ts';
import type { Names } from './naming.ts';
import { operationOf } from './reading.ts';
import { SCENARIOS, scenarioOf, unreadableSteps } from './scenarios.ts';
import { NOTHING_SAID, isBefore, observedBy } from './suite.ts';
import type { Definition, Model, Operation, Scenario, Suite } from './suite.ts';
import type { ModuleSaid } from './words.ts';

/**
 * A YAML file as it was written, and where each thing is in it. What cannot be read is told, and
 * is nothing: under the name the file is told by, which of an operation is its file from the
 * specification, as every problem of it begins. A run narrowed to others tells them apart by it.
 */
function written(path: string, problems: string[], as = path): { data: unknown; lines?: Lines; text?: string } {
  try {
    const text = readFileSync(path, 'utf8');
    return { data: parse(text), lines: linesOf(text), text };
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
/** Where a module files what changes the state, and what only reads it. */
const OPERATIONS = 'operations';
const OBSERVATIONS = 'observations';
const STATE = 'state.yml';
const WORLD = 'world.yml';
const AGENTS = 'agents.yml';
const BACKGROUNDS = 'backgrounds.yml';
const SYSTEM = 'system.yml';
/** What a specification holds beside its modules. */
const HELD = [SYSTEM, AGENTS, BACKGROUNDS, WORLD];
const SAID = [STATE, 'predicates.yml', 'functions.yml', 'conditions.yml', 'types.elo', OPERATIONS, OBSERVATIONS];
/** What a specification held at its root up to opspicy 0.6, and where what it said is now. */
const EARLIER: Record<string, string> = {
  'areas.yml': 'the modules are listed by system.yml, as its "modules", in the order they are read',
  [STATE]: 'a state is said by the module that keeps it, in its state.yml',
};

/** What is filed with the operations or the observations of a module and is not a `.yml` file: it would be there, and not read. */
function strays(root: string, module: string, problems: string[]): void {
  for (const as of [OPERATIONS, OBSERVATIONS]) {
    const filed = existsSync(join(root, module, as)) ? readdirSync(join(root, module, as), { recursive: true, encoding: 'utf8' }).sort() : [];
    const others = filed.filter((file) => !file.endsWith('.yml') && !statSync(join(root, module, as, file)).isDirectory());
    for (const file of others) problems.push(`${join(module, as, file)} is not read: what is filed in ${as}/ is a file each, <Name>.yml`);
  }
}

/** The directories of a specification, each a module, by name, but the one of its scenarios. What is there and is not read is told. */
function directoriesOf(root: string, problems: string[]): string[] {
  const held = (directory: string): string[] => readdirSync(join(root, directory), { withFileTypes: true }).map((entry) => entry.name).sort();
  const modules = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== SCENARIOS).map((entry) => entry.name).sort();
  for (const name of held('')) {
    if (modules.includes(name) || HELD.includes(name) || name === SCENARIOS) continue;
    problems.push(EARLIER[name] ? `${name} is no longer read: ${EARLIER[name]}: the form of opspicy 0.6, which \`opspicy upgrade\` rewrites` : `${name} is not read: a specification holds ${HELD.join(', ')} and its modules`);
  }
  for (const module of modules) {
    const others = held(module).filter((name) => !SAID.includes(name));
    if (others.length === held(module).length) problems.push(`${module}/ says nothing: a module holds ${SAID.join(', ')}`);
    else for (const name of others) problems.push(`${module}/${name} is not read: a module holds ${SAID.join(', ')}`);
    strays(root, module, problems);
  }
  return modules;
}

/** What one module says, as it is written: its state, its three lists, and its types as a text. */
function saidBy(root: string, module: string, problems: string[]): ModuleSaid {
  const said = (name: string): { data?: unknown; lines?: Lines } => (existsSync(join(root, module, name)) ? written(join(root, module, name), problems) : {});
  const [state, predicates, functions, conditions] = [said(STATE), said('predicates.yml'), said('functions.yml'), said('conditions.yml')];
  const types = join(root, module, 'types.elo');
  return { module, state: state.data, predicates: predicates.data, functions: functions.data, conditions: conditions.data, types: existsSync(types) ? readFileSync(types, 'utf8') : undefined, lines: { state: state.lines, predicates: predicates.lines, functions: functions.lines, conditions: conditions.lines } };
}

/** What the suite says apart from its operations, as it is written: its own files, and what each module says. */
function saidIn(root: string, modules: string[], problems: string[]): Said {
  const said = (name: string): { data?: unknown; lines?: Lines } => (existsSync(join(root, name)) ? written(join(root, name), problems) : {});
  const [system, agents, backgrounds, world] = [SYSTEM, AGENTS, BACKGROUNDS, WORLD].map(said);
  const lines = { system: system?.lines, agents: agents?.lines, backgrounds: backgrounds?.lines, world: world?.lines };
  return { system: system?.data, agents: agents?.data, backgrounds: backgrounds?.data, world: world?.data, lines, words: modules.map((module) => saidBy(root, module, problems)) };
}

/** The types of the suite as one text: those of each module, in the order of the modules, since a type is declared before it is used. */
const typesIn = (words: ModuleSaid[]): string => words.flatMap((one) => (one.types === undefined ? [] : [one.types])).join('\n');

/** The files of a module, each from the specification: `boards/operations/CreateBoard.yml`, then `boards/observations/ListBoards.yml`. */
const filed = (root: string, module: string, as: string): string[] => named(join(root, module, as), '.yml').map((file) => join(module, as, file));
const specified = (root: string, modules: string[]): string[] => modules.flatMap((module) => [...filed(root, module, OPERATIONS), ...filed(root, module, OBSERVATIONS)]);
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
  return [...[...unknown, ...[...said, ...given].flatMap(([says, problem]) => (problem ? [`"${says}": ${problem}`] : []))].map((problem) => `${operation.file}: ${problem}`), ...(exchanged.input ? misgiven(operation, meaning) : [])];
}

/**
 * The cases whose input is not what their operation takes, as a run would find it: that of an
 * example, and of a counterexample for a precondition, is of the type of the input; that of a
 * counterexample for the type is not. Known with no system where the case says its input as data:
 * one the state gives, an expression in Elo, is known when the case runs.
 */
export const misgiven = (operation: Operation, meaning: Meaning): string[] =>
  operation.cases.filter((kase) => typeof kase.input !== 'string').flatMap((kase) => inputMisfit(operation, kase, kase.input, meaning).map((found) => `${operation.file}: ${kase.kind} "${kase.description}": ${whole(found)}`));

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

/** The states whose type no module declares, of what tells them whole or of one item: told, and read as states of no type. */
function untyped(model: Model, declared: string[]): string[] {
  const problems: string[] = [];
  for (const one of model.state) {
    for (const told of [one.web, one.web?.one]) {
      if (!told?.type || declared.includes(told.type)) continue;
      problems.push(`${one.module}/${STATE}: state "${one.name}": "${told.type}" is not a type of the suite`);
      told.type = undefined;
    }
  }
  return problems;
}

/** The scenarios of a suite, each from its file, in the order of their names; and what is filed with them that is none. */
function scenariosIn(root: string, model: Model, operations: Operation[], problems: string[]): { scenarios: Scenario[]; unread: string[] } {
  const directory = join(root, SCENARIOS);
  if (!existsSync(directory)) return { scenarios: [], unread: [] };
  if (!statSync(directory).isDirectory()) return { scenarios: [], unread: [`${SCENARIOS} is not read: the scenarios of a suite are a file each, in ${SCENARIOS}/`] };
  const filed = readdirSync(directory, { recursive: true, encoding: 'utf8' }).sort();
  const strays = filed.filter((file) => !file.endsWith('.yml') && !statSync(join(directory, file)).isDirectory()).map((file) => `${join(SCENARIOS, file)} is not read: what is filed in ${SCENARIOS}/ is a file each, <name>.yml`);
  const read = filed.filter((file) => file.endsWith('.yml')).map((file) => {
    const { data, lines, text } = written(join(directory, file), problems, join(SCENARIOS, file));
    return scenarioOf(join(SCENARIOS, file), data, model, operations, lines, text);
  });
  const names = read.map((one) => one.scenario.name);
  const twice = [...new Set(names.filter((name, at) => names.indexOf(name) !== at))].map((name) => `two files say the scenario "${name}"`);
  // Two names that are not one, and one address: the explorer has a page for each scenario, at the address of its name.
  const alike = together('scenario', read.map((one) => one.scenario).filter((one, at) => names.indexOf(one.name) === at));
  return { scenarios: read.map((one) => one.scenario), unread: [...strays, ...read.flatMap((one) => one.problems), ...twice, ...alike] };
}

/** Reads the suite of a directory. */
export function readSuite(suite: string): Suite {
  const root = join(suite, SPECIFICATION);
  const problems: string[] = [];
  if (!existsSync(root)) return { model: NOTHING_SAID, types: '', operations: [], scenarios: [], problems: [`${suite} holds no ${SPECIFICATION}/: nothing is specified`] };
  const said = saidIn(root, directoriesOf(root, problems), problems);
  const { model, problems: inModel } = modelOf(said);
  const words = inOrder(said.words ?? [], model.modules);
  const modules = words.map((one) => one.module);
  const types = typesIn(words);
  inModel.push(...untyped(model, typesDeclared(types)));
  const meaning = meaningOf(types, namesOf(model));
  const typesProblem = meaning.unreadable(`${types}\ntrue`);
  const files = specified(root, modules);
  const read = files.map((file) => {
    const { data, lines } = written(join(root, file), problems, file);
    return operationOf(file, data, model, observes(file), lines);
  });
  const operations = read.map(({ operation }) => operation);
  const inWords = unreadableWords(model, meaning);
  const { scenarios, unread } = scenariosIn(root, model, operations, problems);
  problems.push(...inModel, ...(typesProblem ? [`the types: ${typesProblem}`] : []), ...inWords, ...read.flatMap((one) => one.problems), ...unread);
  if (!typesProblem && !inWords.length) problems.push(...operations.flatMap((operation) => unreadable(operation, meaning, typesDeclared(types))));
  if (!typesProblem && !inWords.length && !unread.length) problems.push(...scenarios.flatMap((scenario) => unreadableSteps(scenario, operations, meaning, typesDeclared(types))));
  return { model, types, operations, scenarios, problems: [...problems, ...duplicates(operations), ...sharedAddresses(operations, model), ...files.flatMap((file) => unaired(root, file))] };
}
