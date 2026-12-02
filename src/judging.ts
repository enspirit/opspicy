// What a case shows, from what was observed around one call. Pure: it is given the state
// before and after, the input and the answer, and tells what does not hold, each in what the
// suite says and what was seen (finding.ts). Nothing found is a case that passes.
//
// Only what the clauses say is checked. Nothing else is: no change to a state that no clause
// mentions, and no frame that says it did not change, is verified by default. A formaldef may say
// it itself (`nothingChanged`), where it means to.
//
//   an example         every precondition held · the answer is the one said, of the type said
//                      · every postcondition holds
//   a counterexample   the precondition it is for did not hold, and every other did · it is
//                      refused as said
import type { Configuration } from './configuration.ts';
import type { Finding } from './finding.ts';
import type { Meaning } from './meaning.ts';
import type { State } from './observing.ts';
import { POST, isForType, isBefore, isPre, sameSentence } from './suite.ts';
import type { Case, Clause, Operation } from './suite.ts';

export type { State } from './observing.ts';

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

export const excerpt = (value: unknown): string => (JSON.stringify(value) ?? 'nothing').slice(0, 300);

/** Whether a clause holds, or why nobody can tell. */
function holds(meaning: Meaning, clause: Clause, context: unknown): boolean | Finding {
  const named = `${clause.kind} "${clause.description}"`;
  try {
    const value = meaning.value(clause.formaldef ?? 'true', context, isBefore(clause) ? 'pre' : 'post');
    return typeof value === 'boolean' ? value : { says: `${named} is neither true nor false`, saw: `it gives ${excerpt(value)}` };
  } catch (error) {
    return { says: `${named} could not be decided`, saw: error instanceof Error ? error.message : String(error) };
  }
}

/** What to say of a clause, given whether it should hold. */
export function about(meaning: Meaning, clause: Clause, context: unknown, expected: boolean, otherwise: string): Finding[] {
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

function postconditions(operation: Operation, kase: Case, observed: Observed, meaning: Meaning): Finding[] {
  const context = { ...observed, output: observed.body };
  const clauses = [...operation.clauses.filter((clause) => POST.includes(clause.kind)), ...kase.and];
  return clauses.flatMap((clause) => about(meaning, clause, context, true, 'does not hold after the call'));
}

/** What a case shows that the specification does not say: nothing, when it passes. */
export function judge(operation: Operation, kase: Case, observed: Observed, meaning: Meaning, refusal: Refusals): Finding[] {
  const before = preconditions(operation, kase, observed, meaning);
  const answered = answer(operation, kase, observed, meaning, refusal);
  if (answered.length && observed.status !== kase.then.status) return [...before, ...answered];
  const after = kase.kind === 'example' ? postconditions(operation, kase, observed, meaning) : [];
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
