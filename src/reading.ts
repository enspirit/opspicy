// A specification file as it was written (YAML, already parsed) becomes an operation, and what
// the suite says of the state, of the world and in each area its model. Pure: what cannot be
// read is told as a problem, and never guessed.
import { RESERVED, definitionsUsed, readsDatabase } from './naming.ts';
import { clauseOf, definitionOf, entryOf, givenOf, marked, placeholders, thenOf, violatedOf } from './notation.ts';
import { KINDS, isPre, sameSentence } from './suite.ts';
import type { Actor, Case, Clause, ClauseKind, Condition, Definition, DefinitionKind, Model, Operation, Relation } from './suite.ts';

type Raw = Record<string, unknown>;
type Problems = string[];

const OPERATION_KEYS = ['operation', 'agent', 'entry', 'description', 'input', 'output', ...KINDS, 'ReqTrig', 'examples', 'counterexamples'];
const CASE_KEYS = ['when', 'for', 'given', 'input', 'then', 'and'];

const record = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** What a reader gives, or the fallback with the reason told. */
function attempt<T>(problems: Problems, read: () => T, fallback: T): T {
  try {
    return read();
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
    return fallback;
  }
}

function unknownKeys(raw: Raw, known: string[], where: string, problems: Problems): void {
  for (const key of Object.keys(raw)) if (!known.includes(key)) problems.push(`${where}: "${key}" is not something a specification says (${known.join(', ')})`);
}

/** A clause with its meaning: its own, or the one a condition gives the same sentence. */
function meant(kind: ClauseKind, item: unknown, { conditions, definitions }: Model, problems: Problems): Clause | null {
  const clause = attempt(problems, () => clauseOf(kind, item), null);
  if (!clause) return null;
  const shared = conditions.find((condition) => sameSentence(condition.says, clause.says));
  const behind = attempt([], () => readsDatabase(clause.means ?? shared?.means ?? '', definitions), false);
  if (behind && clause.mark !== 'complete') problems.push(`${kind} "${clause.says}" reads the database, behind the front door: it is checked in the complete run only, and says so with (+)`);
  if (shared && clause.means) problems.push(`${kind} "${clause.says}" has a meaning here and another as a condition: keep one`);
  const { says, mark } = clause;
  if (mark && mark !== 'told' && !clause.means && !shared) problems.push(`${kind} "${says}" is marked (${mark === 'checked' ? 'x' : '+'}), and nothing gives it a meaning: neither here nor a condition`);
  if (mark === 'told' && (clause.means || shared)) problems.push(`${kind} "${says}" is marked ( ), and ${clause.means ? 'has a meaning here' : 'a condition gives it a meaning'}: it is checked`);
  if (clause.means) return { kind, says, means: clause.means, from: 'here', mark };
  return shared ? { kind, says, means: shared.means, from: 'shared', mark } : { kind, says, from: 'nowhere', mark };
}

const clausesOf = (raw: Raw, model: Model, problems: Problems): Clause[] =>
  KINDS.flatMap((kind) => list(raw[kind]).map((item) => meant(kind, item, model, problems))).filter((clause) => clause !== null);

function caseOf(kind: Case['kind'], item: unknown, model: Model, problems: Problems): Case {
  const raw = record(item);
  const when = text(raw.when) || '(a case that does not say when)';
  const mine: Problems = [];
  unknownKeys(raw, CASE_KEYS, 'a case', mine);
  if (!text(raw.when)) mine.push('a case says "when"');
  const given = attempt(mine, () => givenOf(raw.given), { seed: '', actor: '' });
  const then = attempt(mine, () => thenOf(raw.then), { status: 0 });
  const and = list(raw.and).map((more) => meant('ReqPost', more, model, mine)).filter((clause) => clause !== null);
  problems.push(...mine.map((problem) => `${kind} "${when}": ${problem}`));
  return { kind, when, for: marked(text(raw.for)).says || undefined, given, input: raw.input ?? null, then, and, generated: false };
}

/** What a case says that its operation or the world does not bear out. */
function caseProblems(kase: Case, clauses: Clause[], model: Model): Problems {
  const found: Problems = [];
  if (kase.given.actor && !(kase.given.actor in model.actors)) found.push(`nobody is called "${kase.given.actor}" in the world`);
  if (kase.kind === 'example' && kase.for) found.push('only a counterexample is "for" a precondition');
  if (kase.kind === 'counterexample' && !kase.for) found.push('a counterexample says which precondition it is "for"');
  if (kase.kind === 'counterexample' && kase.for && !clauses.some((clause) => isPre(clause) && sameSentence(clause.says, kase.for ?? ''))) found.push(`it is for "${kase.for}", which is not a precondition of the operation`);
  if (kase.kind === 'counterexample' && kase.and.length) found.push('a refusal changes nothing: there is no "and" to a counterexample');
  return found.map((problem) => `${kase.kind} "${kase.when}": ${problem}`);
}

/** An operation, from its file; an observation when it is filed as one. */
export function operationOf(file: string, written: unknown, model: Model, observes = false): { operation: Operation; problems: Problems } {
  const raw = record(written);
  const problems: Problems = [];
  unknownKeys(raw, OPERATION_KEYS, 'the operation', problems);
  for (const key of ['operation', 'agent', 'entry']) if (!text(raw[key])) problems.push(`the operation says its "${key}"`);
  const entry = attempt(problems, () => entryOf(raw.entry), { method: 'GET' as const, path: '/' });
  const clauses = clausesOf(raw, model, problems);
  const cases = [...list(raw.examples).map((item) => caseOf('example', item, model, problems)), ...list(raw.counterexamples).map((item) => caseOf('counterexample', item, model, problems))];
  problems.push(...cases.flatMap((kase) => caseProblems(kase, clauses, model)));
  if (placeholders(entry.path).length && !text(raw.input)) problems.push(`the entry takes ${placeholders(entry.path).join(', ')} from the input: the operation says its "input"`);
  const operation: Operation = { file, name: text(raw.operation) || file, agent: text(raw.agent), observes, description: text(raw.description) || undefined, entry, input: text(raw.input) || undefined, output: text(raw.output) || undefined, clauses, cases };
  return { operation, problems: problems.map((problem) => `${file}: ${problem}`) };
}

function actorOf(name: string, value: unknown, problems: Problems): Actor | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' || Array.isArray(value)) problems.push(`actor "${name}": what they sign in with, or nothing for somebody who is not signed in`);
  return record(value);
}

function relationOf(name: string, value: unknown, problems: Problems): Relation {
  const raw = record(value);
  const names = (given: unknown): string[] => list(given).map(text).filter(Boolean);
  const relation = { table: text(raw.table), key: names(raw.key), attributes: names(raw.attributes) };
  const plain = [relation.table, ...relation.key, ...relation.attributes].every((identifier) => /^[a-z_][a-z0-9_]*$/.test(identifier));
  if (!relation.table || !relation.key.length || !plain) problems.push(`relation "${name}": a table, its key and its attributes, each by its plain name`);
  return relation;
}

function conditionOf(item: unknown, problems: Problems): Condition {
  const raw = record(item);
  const says = text(raw.says);
  if (!says || !text(raw.means)) problems.push(`a condition says a sentence and what it means, got ${JSON.stringify(item)}`);
  const violated = raw.violated === undefined ? undefined : attempt(problems, () => violatedOf(raw.violated), undefined);
  return { says, means: text(raw.means), violated };
}

const DEFINED: DefinitionKind[] = ['predicate', 'function'];

/** The predicates and the functions, each under a name of its own that nothing else has, and none said in terms of itself. */
function definitionsOf(written: Record<DefinitionKind, unknown>, states: string[], problems: Problems): Definition[] {
  const all = DEFINED.flatMap((kind) => list(written[kind]).map((item) => attempt(problems, () => definitionOf(kind, item), null))).filter((one) => one !== null);
  const names = all.map((one) => one.name);
  for (const name of new Set(names.filter((one, at) => names.indexOf(one) !== at))) problems.push(`"${name}" is said twice, of the predicates and the functions`);
  for (const one of all) if (RESERVED.includes(one.name) || states.includes(one.name)) problems.push(`${one.kind} "${one.name}": the name is taken by ${states.includes(one.name) ? 'a state' : 'the suite'}`);
  for (const one of all) attempt(problems, () => definitionsUsed(one.name, all), []);
  return all;
}

/** What is observed, from `state.yml`: the routes that tell the state, and the relations behind them. */
function stateOf(written: unknown, problems: Problems): Pick<Model, 'state' | 'told' | 'relations'> {
  const raw = record(written);
  for (const key of Object.keys(raw)) if (!['state', 'relations'].includes(key)) problems.push(`"${key}" is not something it says (state, relations)`);
  const seen = Object.entries(record(raw.state)).map(([name, route]) => [name, attempt(problems, () => observed(name, route), { path: '' })] as const);
  const state = Object.fromEntries(seen.map(([name, { path }]) => [name, path]));
  for (const reserved of RESERVED) if (reserved in state) problems.push(`state "${reserved}": the name is taken by the suite`);
  const told = Object.fromEntries(seen.flatMap(([name, { type }]) => (type ? [[name, type]] : [])));
  return { state, told, relations: Object.fromEntries(Object.entries(record(raw.relations)).map(([name, value]) => [name, relationOf(name, value, problems)])) };
}

/** What the runner knows, from `world.yml`: who may call, its actors, and whatever else it says. */
function worldOf(written: unknown, problems: Problems): Pick<Model, 'actors' | 'world'> {
  const { actors, ...world } = record(written);
  if ('requester' in world) problems.push('"requester" is who calls, which a case says');
  return { actors: Object.fromEntries(Object.entries(record(actors)).map(([name, value]) => [name, actorOf(name, value, problems)])), world };
}

/** What a suite says apart from its operations, as it is written: in `state.yml`, in `world.yml`, and by area. */
export interface Said {
  state?: unknown;
  world?: unknown;
  predicates?: unknown;
  functions?: unknown;
  conditions?: unknown;
}

const under = (where: string, problems: Problems): Problems => problems.map((problem) => `${where}: ${problem}`);

/** The model of a suite, from what it says. */
export function modelOf(said: Said): { model: Model; problems: Problems } {
  const [inState, inWorld, inWords]: Problems[] = [[], [], []];
  const observed = stateOf(said.state, inState);
  const known = worldOf(said.world, inWorld);
  const conditions = list(said.conditions).map((item) => conditionOf(item, inWords));
  const definitions = definitionsOf({ predicate: said.predicates, function: said.functions }, Object.keys(observed.state), inWords);
  for (const condition of conditions) if (condition.violated && !(condition.violated.actor in known.actors)) inWords.push(`condition "${condition.says}": nobody is called "${condition.violated.actor}" in the world`);
  return { model: { ...known, ...observed, definitions, conditions }, problems: [...under('state.yml', inState), ...under('world.yml', inWorld), ...inWords] };
}

/** `GET /api/boards -> Boards`: state is observed by reading, and by nothing else; the type of what is told may follow. */
function observed(name: string, route: unknown): { path: string; type?: string } {
  const [, way, type] = String(route ?? '').match(/^\s*(GET\s+\/\S*?)(?:\s*->\s*([A-Z]\w*))?\s*$/) ?? [];
  const path = way ? entryOf(way).path : '';
  if (!path || placeholders(path).length) throw new Error(`state "${name}": observed by a GET route with nothing to fill in, then "-> Type" for the type of what it tells if any, got ${JSON.stringify(route)}`);
  return type ? { path, type } : { path };
}
