// Where a case and a clause are found: at an address made of their name. A sentence is named
// after where it stands (`CreateBoard/ReqPre/2`) unless its long form names it, and a name that
// is chosen may be the one another has, or become it once it is an address. Pure.
import { casesOf } from './planning.ts';
import type { Citizen, Model, Operation } from './suite.ts';

/**
 * The address a name gives: every character that is not a letter, a digit, `_` or `-` is a `-`.
 * The explorer makes its anchors so, and a case is run by its anchor: `A/b` and `A b` are one.
 */
export const addressOf = (name: string): string => name.replace(/[^A-Za-z0-9_-]/g, '-');

const told = (one: Citizen): string => `"${one.name}"${one.source ? ` (${one.source})` : ''}`;

/** Those of one kind that are at the address of another: each address with all who are there. */
export function together(kind: string, citizens: Citizen[]): string[] {
  const at = new Map<string, Citizen[]>();
  for (const one of citizens) at.set(addressOf(one.name), [...(at.get(addressOf(one.name)) ?? []), one]);
  return [...at.values()].filter((all) => all.length > 1).map((all) => `the ${kind}s ${all.map(told).join(' and ')} are at the same address: name one otherwise`);
}

/**
 * What keeps each case, and each clause, of a suite from having an address of its own, across
 * its operations: the cases it writes and those its conditions give it, its clauses and what an
 * example alone also shows.
 */
export function sharedAddresses(operations: Operation[], model: Model): string[] {
  const cases = operations.flatMap((operation) => casesOf(operation, model));
  const clauses = operations.flatMap((operation) => [...operation.clauses, ...operation.cases.flatMap((kase) => kase.and)]);
  return [...together('case', cases), ...together('clause', clauses)];
}
