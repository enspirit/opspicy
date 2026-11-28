// What a case shows, from what was observed around one call. Pure: it is given the state
// before and after, the input and the answer, and tells what does not hold, each in what the
// suite says and what was seen (finding.ts). Nothing found is a case that passes.
//
//   an example         every precondition held · the answer is the one said, of the type said
//                      · every postcondition holds · an observation, and any route entered by
//                      GET, changed nothing
//   a counterexample   the precondition it is for did not hold, and every other did · it is
//                      refused as said · nothing changed
import type { Configuration } from './configuration.ts';
import type { Finding } from './finding.ts';
import type { Meaning } from './meaning.ts';
import { POST, isForType, isPre, sameSentence } from './suite.ts';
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
function holds(meaning: Meaning, clause: Clause, context: unknown): boolean | Finding {
  const named = `${clause.kind} "${clause.description}"`;
  try {
    const value = meaning.value(clause.formaldef ?? 'true', context, isPre(clause) ? 'pre' : 'post');
    return typeof value === 'boolean' ? value : { says: `${named} is neither true nor false`, saw: `it gives ${excerpt(value)}` };
  } catch (error) {
    return { says: `${named} could not be decided`, saw: error instanceof Error ? error.message : String(error) };
  }
}

/** What to say of a clause, given whether it should hold. */
function about(meaning: Meaning, clause: Clause, context: unknown, expected: boolean, otherwise: string): Finding[] {
  if (!clause.formaldef) return [];
  const held = holds(meaning, clause, context);
  if (typeof held !== 'boolean') return [held];
  return held === expected ? [] : [{ says: `${clause.kind} "${clause.description}" ${otherwise}` }];
}

function preconditions(operation: Operation, kase: Case, observed: Observed, meaning: Meaning): Finding[] {
  const context = { input: observed.input, before: observed.before, world: observed.world };
  const violated = (clause: Clause): boolean => kase.kind === 'counterexample' && sameSentence(clause.description, kase.for ?? '');
  return operation.clauses.filter(isPre).flatMap((clause) => {
    if (violated(clause)) return about(meaning, clause, context, false, 'holds before the call: the case does not violate what it is for');
    if (kase.generated) return [];
    return about(meaning, clause, context, true, kase.kind === 'example' ? 'does not hold before the call' : 'does not hold before the call either: the case violates more than what it is for');
  });
}

function answer(operation: Operation, kase: Case, observed: Observed, meaning: Meaning, refusal: Refusals): Finding[] {
  if (observed.status !== kase.then.status) return [{ says: `answered ${observed.status} where ${kase.then.status} is said`, saw: excerpt(observed.body) }];
  const type = kase.kind === 'example' ? operation.output : refusal.type;
  const misfit = type ? meaning.misfit(type, observed.body) : null;
  const code = refusal.code(observed.body);
  const typed: Finding[] = misfit ? [{ says: `what is answered is not a ${type}`, saw: `${misfit} — ${excerpt(observed.body)}` }] : [];
  return [...typed, ...(kase.then.code && code !== kase.then.code ? [{ says: `it is not refused as ${kase.then.code}`, saw: `refused as ${excerpt(code)}` }] : [])];
}

/**
 * The names of what is not as it was: of the state, of the relations, of what others see. Each is
 * named as a whole, `me` or `seenBy.admin.me`, never by a part of it: a state is what an operation
 * controls, and what others see is a state.
 */
export function changed(before: unknown, after: unknown, path = ''): string[] {
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  const nested = (value: unknown): value is State => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const deeper = path === '' || path === 'db' || path === 'seenBy' || /^seenBy\.[^.]+$/.test(path);
  if (!deeper || !nested(before) || !nested(after)) return [path];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((name) => changed(before[name], after[name], path ? `${path}.${name}` : name));
}

function unchanged(observed: Observed, why: string): Finding[] {
  const names = changed(observed.before, observed.after);
  return names.length ? [{ says: `${why}, yet this is not as it was: ${names.join(', ')}` }] : [];
}

/**
 * The states that changed and that the operation does not control, as it says or as it is derived:
 * a state is named whoever sees it change, `seenBy.admin.boards` as `boards`; a relation is behind
 * the front door, and is no state; one that was refused before or after the call did not change
 * for who looks, who now sees it or no longer does (a sign-in, a sign-out).
 */
function uncontrolled(operation: Operation, observed: Observed): Finding[] {
  // A state somebody is refused reads as nothing: from or to nothing, what changed is whether they see it, not the state.
  const at = (state: unknown, path: string): unknown => path.split('.').reduce<unknown>((value, key) => (value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), state);
  const seen = (path: string): boolean => at(observed.before, path) !== null && at(observed.after, path) !== null;
  const states = changed(observed.before, observed.after).filter((name) => !name.startsWith('db') && seen(name)).map((name) => name.replace(/^seenBy\.[^.]+\./, ''));
  return [...new Set(states)].filter((name) => !operation.reach.controls.includes(name)).map((name) => ({ says: `"${name}" changed, which ${operation.name} does not control` }));
}

function postconditions(operation: Operation, kase: Case, observed: Observed, meaning: Meaning): Finding[] {
  const context = { ...observed, output: observed.body };
  const clauses = [...operation.clauses.filter((clause) => POST.includes(clause.kind)), ...kase.and];
  const reads = operation.observes || operation.entry.method === 'GET';
  return [...clauses.flatMap((clause) => about(meaning, clause, context, true, 'does not hold after the call')), ...(reads ? unchanged(observed, operation.observes ? 'an observation changes nothing' : 'a route that reads changes nothing') : uncontrolled(operation, observed))];
}

/** What a case shows that the specification does not say: nothing, when it passes. */
export function judge(operation: Operation, kase: Case, observed: Observed, meaning: Meaning, refusal: Refusals): Finding[] {
  const before = preconditions(operation, kase, observed, meaning);
  const answered = answer(operation, kase, observed, meaning, refusal);
  if (answered.length && observed.status !== kase.then.status) return [...before, ...answered];
  const after = kase.kind === 'example' ? postconditions(operation, kase, observed, meaning) : unchanged(observed, 'the call was refused');
  return [...before, ...answered, ...after];
}

/**
 * What the type of the input says of the input of a case. That of an example is one, and so is that
 * of a counterexample for a precondition: one that is not violates more than what it is for. That
 * of a counterexample for the type is not one: it is sent as it is, on purpose.
 */
export function inputMisfit(operation: Operation, kase: Case, input: unknown, meaning: Meaning): Finding[] {
  if (!operation.input) return [];
  const misfit = meaning.misfit(operation.input, input);
  if (isForType(operation, kase)) return misfit ? [] : [{ says: `the input is a ${operation.input}: the case does not violate what it is for` }];
  if (!misfit) return [];
  return [{ says: kase.kind === 'example' ? `the input is not a ${operation.input}` : `the input is not a ${operation.input}: the case violates more than what it is for, unless it says "for: ${operation.input}"`, saw: misfit }];
}
