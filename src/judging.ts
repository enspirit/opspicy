// What a case shows, from what was observed around one call. Pure: it is given the state
// before and after, the input and the answer, and tells what does not hold. Nothing found is
// a case that passes.
//
//   an example         every precondition held · the answer is the one said, of the type said
//                      · every postcondition holds · an observation, and any route entered by
//                      GET, changed nothing
//   a counterexample   the precondition it is for did not hold, and every other did · it is
//                      refused as said · nothing changed
import type { Configuration } from './configuration.ts';
import type { Meaning } from './meaning.ts';
import { POST, isPre, sameSentence } from './suite.ts';
import type { Case, Clause, Operation } from './suite.ts';

export type State = Record<string, unknown>;

export interface Observed {
  input: unknown;
  world: unknown;
  before: State;
  after: State;
  status: number;
  /** What was answered, as JSON; nothing when it was not JSON. */
  body: unknown;
}

/** What a refusal is, in the system specified: the suite's configuration says. */
export type Refusals = Configuration['refusal'];

const excerpt = (value: unknown): string => (JSON.stringify(value) ?? 'nothing').slice(0, 300);

/** Whether a clause holds, or why nobody can tell. */
function holds(meaning: Meaning, clause: Clause, context: unknown): boolean | string {
  try {
    const value = meaning.value(clause.formaldef ?? 'true', context, isPre(clause) ? 'pre' : 'post');
    return typeof value === 'boolean' ? value : `${clause.kind} "${clause.description}" gives ${excerpt(value)}, which is neither true nor false`;
  } catch (error) {
    return `${clause.kind} "${clause.description}" could not be decided: ${error instanceof Error ? error.message : error}`;
  }
}

/** What to say of a clause, given whether it should hold. */
function about(meaning: Meaning, clause: Clause, context: unknown, expected: boolean, otherwise: string): string[] {
  if (!clause.formaldef) return [];
  const held = holds(meaning, clause, context);
  if (typeof held === 'string') return [held];
  return held === expected ? [] : [`${clause.kind} "${clause.description}" ${otherwise}`];
}

function preconditions(operation: Operation, kase: Case, observed: Observed, meaning: Meaning): string[] {
  const context = { input: observed.input, before: observed.before, world: observed.world };
  const violated = (clause: Clause): boolean => kase.kind === 'counterexample' && sameSentence(clause.description, kase.for ?? '');
  return operation.clauses.filter(isPre).flatMap((clause) => {
    if (violated(clause)) return about(meaning, clause, context, false, 'holds before the call: the case does not violate what it is for');
    if (kase.generated) return [];
    return about(meaning, clause, context, true, kase.kind === 'example' ? 'does not hold before the call' : 'does not hold before the call either: the case violates more than what it is for');
  });
}

function answer(operation: Operation, kase: Case, observed: Observed, meaning: Meaning, refusal: Refusals): string[] {
  if (observed.status !== kase.then.status) return [`answered ${observed.status} where ${kase.then.status} is said: ${excerpt(observed.body)}`];
  const type = kase.kind === 'example' ? operation.output : refusal.type;
  const misfit = type ? meaning.misfit(type, observed.body) : null;
  const code = refusal.code(observed.body);
  return [...(misfit ? [`what is answered is not a ${type}: ${misfit} — ${excerpt(observed.body)}`] : []), ...(kase.then.code && code !== kase.then.code ? [`refused as ${excerpt(code)} where ${kase.then.code} is said`] : [])];
}

/** The names of what is not as it was: of the state, of the relations, of what others see. */
export function changed(before: unknown, after: unknown, path = ''): string[] {
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  const nested = (value: unknown): value is State => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const deeper = path === '' || path === 'db' || path.startsWith('seenBy');
  if (!deeper || !nested(before) || !nested(after)) return [path];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((name) => changed(before[name], after[name], path ? `${path}.${name}` : name));
}

function unchanged(observed: Observed, why: string): string[] {
  const names = changed(observed.before, observed.after);
  return names.length ? [`${why}, yet this is not as it was: ${names.join(', ')}`] : [];
}

function postconditions(operation: Operation, kase: Case, observed: Observed, meaning: Meaning): string[] {
  const context = { ...observed, output: observed.body };
  const clauses = [...operation.clauses.filter((clause) => POST.includes(clause.kind)), ...kase.and];
  return [...clauses.flatMap((clause) => about(meaning, clause, context, true, 'does not hold after the call')), ...(operation.observes || operation.entry.method === 'GET' ? unchanged(observed, operation.observes ? 'an observation changes nothing' : 'a route that reads changes nothing') : [])];
}

/** What a case shows that the specification does not say: nothing, when it passes. */
export function judge(operation: Operation, kase: Case, observed: Observed, meaning: Meaning, refusal: Refusals): string[] {
  const before = preconditions(operation, kase, observed, meaning);
  const answered = answer(operation, kase, observed, meaning, refusal);
  if (answered.length && observed.status !== kase.then.status) return [...before, ...answered];
  const after = kase.kind === 'example' ? postconditions(operation, kase, observed, meaning) : unchanged(observed, 'the call was refused');
  return [...before, ...answered, ...after];
}

/** What keeps the input of an example from being of the type its operation says. */
export function inputMisfit(operation: Operation, kase: Case, input: unknown, meaning: Meaning): string[] {
  const misfit = kase.kind === 'example' && operation.input ? meaning.misfit(operation.input, input) : null;
  return misfit ? [`the input is not a ${operation.input}: ${misfit}`] : [];
}
