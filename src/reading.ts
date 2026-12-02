// A specification file as it was written (YAML, already parsed) becomes an operation, with its
// clauses and its cases. Pure: what cannot be read is told as a problem, and never guessed. What
// the suite says apart from its operations is read in modelling.ts.
import { a, listOf, record, sentenceOf, text } from './citizens.ts';
import { placeOf } from './lines.ts';
import type { Lines, Place } from './lines.ts';
import { readsDatabase } from './behind.ts';
import { NO_REFUSAL, entryOf, givenOf, marked, placeholders, refuses, thenOf } from './notation.ts';
import { SAID, TRIGGER, isA, isForType, isPre, named, sameSentence } from './suite.ts';
import type { Case, Clause, ClauseKind, Mark, Model, Operation } from './suite.ts';

type Raw = Record<string, unknown>;
type Problems = string[];

const OPERATION_KEYS = ['name', 'description', 'agent', 'entry', 'input', 'output', 'monitors', 'controls', ...SAID, 'examples', 'counterexamples'];
const CASE_KEYS = ['name', 'when', 'for', 'given', 'input', 'then', 'and'];
const MARKED: Record<Mark, string> = { checked: 'x', complete: '+', told: ' ' };

/** What a reader gives, or the fallback with the reason told. */
export function attempt<T>(problems: Problems, read: () => T, fallback: T): T {
  try {
    return read();
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
    return fallback;
  }
}

export function unknownKeys(raw: Raw, known: string[], where: string, problems: Problems): void {
  for (const key of Object.keys(raw)) if (!known.includes(key)) problems.push(`${where}: "${key}" is not something a specification says (${known.join(', ')})`);
}

/** What the mark of a short form says wrong of its sentence, which a condition decides or nothing does. A long form says none. */
function mismarked(kind: ClauseKind, says: string, mark: Mark | undefined, has: { shared: boolean; behind: boolean }): Problems {
  const found: Problems = [];
  if (has.behind && mark !== 'complete') found.push(`${kind} "${says}" reads the database, behind the front door: it is checked in the complete run only, and says so with (+)`);
  if (mark && mark !== 'told' && !has.shared) found.push(`${kind} "${says}" is marked (${MARKED[mark]}), and no condition gives it a formaldef: one of its own is said in its long form, which says no mark`);
  if (mark === 'told' && has.shared) found.push(`${kind} "${says}" is marked ( ), and a condition gives it a formaldef: it is checked`);
  return found;
}

/** A clause with its formaldef: its own, which its long form says, or the one a condition gives the same sentence. Named after where it stands, unless it names itself. */
export function meant(kind: ClauseKind, item: unknown, where: string, { conditions, definitions }: Pick<Model, 'conditions' | 'definitions'>, problems: Problems, source: string): Clause | null {
  const said = attempt(problems, () => sentenceOf(kind, item), null);
  if (!said) return null;
  const { description, long } = said;
  const shared = conditions.find((condition) => sameSentence(condition.description, description));
  const formaldef = said.formaldef ?? shared?.formaldef;
  const behind = attempt([], () => readsDatabase(formaldef ?? '', definitions), false);
  // What triggers an operation may say what it means, of the state before it is performed: it is told all the same.
  if (kind === TRIGGER) return triggering({ ...said, formaldef }, where, Boolean(shared), problems, source);
  if (shared && said.formaldef) problems.push(`${kind} "${description}" has a formaldef here and another as a condition: keep one`);
  if (!long) problems.push(...mismarked(kind, description, said.mark, { shared: Boolean(shared), behind }));
  const mark = long ? (!formaldef ? 'told' : behind ? 'complete' : 'checked') : said.mark;
  return { kind, name: said.name ?? where, source, description, ...(formaldef ? { formaldef } : {}), from: said.formaldef ? 'here' : shared ? 'shared' : 'nowhere', mark };
}

/** What triggers an operation: a sentence, told, with the formaldef that says it of the state when it has one. One call shows nothing of it, so it says no mark that would have it checked. */
function triggering(said: { name?: string; description: string; formaldef?: string; mark?: Mark }, where: string, shared: boolean, problems: Problems, source: string): Clause {
  if (said.mark && said.mark !== 'told') problems.push(`${TRIGGER} "${said.description}" is marked (${MARKED[said.mark]}): what triggers an operation is told, with a formaldef or without, since one call shows nothing of it`);
  return { kind: TRIGGER, name: said.name ?? where, source, description: said.description, ...(said.formaldef ? { formaldef: said.formaldef } : {}), from: !said.formaldef ? 'nowhere' : shared ? 'shared' : 'here', mark: 'told' };
}

const clausesOf = (raw: Raw, name: string, model: Model, problems: Problems, place: Place): Clause[] =>
  SAID.flatMap((kind) => listOf(`"${kind}"`, raw[kind], problems).map((item, at) => meant(kind, item, `${name}/${kind}/${at + 1}`, model, problems, place(kind, at)))).filter((clause) => clause !== null);

/** The precondition a counterexample is for, in the operation's words: with its mark or without. */
export const forOf = (written: unknown, problems: Problems): string => attempt(problems, () => marked(text(written)).description, text(written));

function caseOf(kind: Case['kind'], item: unknown, where: string, model: Model, problems: Problems, place: Place): Case {
  const raw = record(item);
  const when = text(raw.when) || '(a case that does not say when)';
  const mine: Problems = [];
  // What holds a moment after a call is said of a step of a scenario: a case is of the state right after its call.
  if ('eventually' in raw) mine.push('"eventually" is said in a scenario alone: a case is of the state right after its call, and waits for nothing');
  unknownKeys(Object.fromEntries(Object.entries(raw).filter(([key]) => key !== 'eventually')), CASE_KEYS, 'a case', mine);
  if (!text(raw.when)) mine.push('a case says "when"');
  const given = attempt(mine, () => givenOf(raw.given), { seed: '', actor: '' });
  const then = attempt(mine, () => thenOf(raw.then), { status: 0 });
  const and = listOf('"and"', raw.and, mine).map((more, at) => meant('and', more, `${where}/and/${at + 1}`, model, mine, place('and', at))).filter((clause) => clause !== null);
  const violated = forOf(raw.for, mine);
  problems.push(...mine.map((problem) => `${kind} "${when}": ${problem}`));
  return { kind, name: text(raw.name) || where, source: place(), description: when, for: violated || undefined, given, input: raw.input ?? null, then, and, generated: false };
}

/** What a case says that its operation or the world does not bear out, each as it is: a step of a scenario is a case too, told under its own name. */
export function saidAmiss(kase: Case, operation: Pick<Operation, 'agent' | 'clauses' | 'input'>, model: Model): Problems {
  const found: Problems = [];
  const actor = named(model.actors, kase.given.actor);
  if (kase.given.actor && !actor) found.push(`nobody is called "${kase.given.actor}" in the world`);
  if (kase.given.seed && !named(model.backgrounds, kase.given.seed)) found.push(`"${kase.given.seed}" is not a Background of backgrounds.yml`);
  if (kase.kind === 'example' && actor && named(model.agents, operation.agent) && !isA(model.agents, actor.is, operation.agent)) found.push(`it is called by "${actor.name}", who is ${a(actor.is)}: the operation is performed by ${a(operation.agent)}`);
  if (kase.kind === 'example' && kase.for) found.push('only a counterexample is "for" a precondition');
  if (kase.kind === 'counterexample' && !kase.for) found.push('a counterexample says which precondition it is "for"');
  if (kase.kind === 'counterexample' && kase.for && !isForType(operation, kase) && !operation.clauses.some((clause) => isPre(clause) && sameSentence(clause.description, kase.for ?? ''))) found.push(`it is for "${kase.for}", which is not a precondition of the operation${operation.input ? `, nor the type of its input, ${operation.input}` : ''}`);
  // A status of 0 is a `then` that could not be read, which is told already.
  if (kase.kind === 'counterexample' && kase.then.status && !refuses(kase.then)) found.push(`"then": ${NO_REFUSAL}`);
  if (kase.kind === 'counterexample' && kase.and.length) found.push('a refusal changes nothing: there is no "and" to a counterexample');
  return found;
}

const caseProblems = (kase: Case, operation: Pick<Operation, 'agent' | 'clauses' | 'input'>, model: Model): Problems => saidAmiss(kase, operation, model).map((problem) => `${kase.kind} "${kase.description}": ${problem}`);

/** Two cases of a kind that say the same `when`: a case is known by what it says. */
const twice = (cases: Case[]): Problems =>
  cases.filter((kase, at) => cases.findIndex((other) => other.kind === kase.kind && sameSentence(other.description, kase.description)) !== at).map((kase) => `${kase.kind} "${kase.description}": another ${kase.kind} says the same "when"`);

/** What an operation says of itself that the suite does not bear out. */
function headProblems(raw: Raw, { agents }: Model): Problems {
  const found = ['name', 'description', 'agent', 'entry'].filter((key) => !text(raw[key])).map((key) => `the operation says its "${key}"`);
  if (text(raw.agent) && !named(agents, text(raw.agent))) found.push(`"${text(raw.agent)}" is not an agent of agents.yml`);
  return found;
}

/** An operation, from its file; an observation when it is filed as one. */
export function operationOf(file: string, written: unknown, model: Model, observes = false, lines?: Lines): { operation: Operation; problems: Problems } {
  const raw = record(written);
  const problems: Problems = [];
  const name = text(raw.name) || file;
  unknownKeys(raw, OPERATION_KEYS, 'the operation', problems);
  // Removed for now: what an operation reads is derived from its clauses, and what it changes is not said. Known, so that they are told as removed alone.
  for (const key of ['monitors', 'controls']) if (key in raw) problems.push(`the operation: "${key}" is removed: what the clauses read is derived from them, and nothing says what the operation changes`);
  problems.push(...headProblems(raw, model));
  const entry = attempt(problems, () => entryOf(raw.entry), { method: 'GET' as const, path: '/' });
  const place = placeOf(file, lines);
  const clauses = clausesOf(raw, name, model, problems, place);
  const cases = (['example', 'counterexample'] as const).flatMap((kind) => listOf(`"${kind}s"`, raw[`${kind}s`], problems).map((item, at) => caseOf(kind, item, `${name}/${kind}s/${at + 1}`, model, problems, (...path) => place(`${kind}s`, at, ...path))));
  problems.push(...cases.flatMap((kase) => caseProblems(kase, { agent: text(raw.agent), clauses, input: text(raw.input) || undefined }, model)), ...twice(cases));
  if (placeholders(entry.path).length && !text(raw.input)) problems.push(`the entry takes ${placeholders(entry.path).join(', ')} from the input: the operation says its "input"`);
  const operation: Operation = { file, source: place('name'), module: file.split(/[\\/]/)[0] ?? '', name, description: text(raw.description), agent: text(raw.agent), observes, entry, input: text(raw.input) || undefined, output: text(raw.output) || undefined, clauses, cases };
  return { operation, problems: problems.map((problem) => `${file}: ${problem}`) };
}
