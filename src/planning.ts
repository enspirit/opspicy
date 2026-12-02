// What is run for an operation, and what its specification leaves unsaid. Pure.
import { witnessesNamed } from './naming.ts';
import { TRIGGER, isPre, sameSentence } from './suite.ts';
import type { Case, Clause, Operation, Model, Scenario } from './suite.ts';

/** The counterexample a condition gives an operation that says it: its first example, called by who violates it. */
function generated(operation: Operation, clause: Clause, model: Model): Case[] {
  const condition = model.conditions.find((known) => sameSentence(known.description, clause.description));
  const example = operation.cases.find((kase) => kase.kind === 'example');
  if (clause.from !== 'shared' || !condition?.violated || !example || example.given.actor === condition.violated.actor) return [];
  const { actor, then } = condition.violated;
  return [{ kind: 'counterexample', name: `${clause.name}/violated`, ...(condition.source ? { source: condition.source } : {}), description: `called as ${actor}`, for: clause.description, given: { seed: example.given.seed, actor }, input: example.input, then, and: [], generated: true }];
}

/** The cases of an operation: those it writes, then those its conditions give it. */
export const casesOf = (operation: Operation, model: Model): Case[] => [...operation.cases, ...operation.clauses.filter(isPre).flatMap((clause) => generated(operation, clause, model))];

/** A clause as the fast run has it: one that is checked in the complete run only is told, as if it had no formaldef. */
const toldWhenFast = (clause: Clause): Clause => (clause.mark === 'complete' ? { ...clause, formaldef: undefined } : clause);

/** An operation as the fast run checks it: what is checked in the complete run only is told, as if it had no formaldef. */
export function mustOnly(operation: Operation): Operation {
  return { ...operation, clauses: operation.clauses.map(toldWhenFast), cases: operation.cases.map((kase) => ({ ...kase, and: kase.and.map(toldWhenFast) })) };
}

/** A scenario as the fast run checks it: the same of what its steps say, right after their call and a moment later. */
export const mustOnlySteps = (scenario: Scenario): Scenario => ({ ...scenario, steps: scenario.steps.map((step) => ({ ...step, kase: { ...step.kase, and: step.kase.and.map(toldWhenFast) }, eventually: step.eventually.map(toldWhenFast) })) });

/** Who else must be signed in for a case: those through whose eyes a formaldef that is checked looks, `seenBy.admin.boards`. What triggers the operation is told, and has nobody look on. */
export function witnessesOf(operation: Operation, kase: Case): string[] {
  const sources = [...operation.clauses.filter((clause) => clause.kind !== TRIGGER), ...kase.and].map((clause) => clause.formaldef ?? '').concat(typeof kase.input === 'string' ? kase.input : '');
  return [...new Set(sources.flatMap(witnessesNamed))];
}

/**
 * What a reader should know is missing: what the operation is, a rule nothing violates, an
 * operation nothing shows. An operation says the transition it makes, every rule aside: its DomPre
 * and its DomPost. An observation makes none, and says none. A DomPre is the state the transition
 * starts from, which a counterexample may show refused and need not: of an operation that makes
 * something, nothing names what is not made yet.
 */
export function gapsOf(operation: Operation, cases: Case[]): string[] {
  const violated = (clause: Clause): boolean => cases.some((kase) => kase.kind === 'counterexample' && sameSentence(kase.for ?? '', clause.description));
  const says = (kind: Clause['kind']): boolean => operation.clauses.some((clause) => clause.kind === kind);
  return [
    ...(operation.observes || says('DomPre') ? [] : ['no DomPre says the state it starts from']),
    ...(operation.observes || says('DomPost') ? [] : ['no DomPost says the state it makes']),
    ...(cases.some((kase) => kase.kind === 'example') ? [] : ['no example shows it succeed']),
    ...operation.clauses.filter((clause) => clause.kind === 'ReqPre' && !violated(clause)).map((clause) => `no counterexample violates "${clause.description}"`),
  ];
}
