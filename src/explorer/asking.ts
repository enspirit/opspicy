// What a page asks of the served explorer, found in the suite: the case a run is asked of, the
// operation a call is asked of and who makes it, or why the suite has no answer to that. Pure: a
// suite is given, nothing is read and nothing is called.
import { join } from 'node:path';
import { SPECIFICATION } from '../files.ts';
import { casesOf, mustOnly } from '../planning.ts';
import { credentialsOf, isA } from '../suite.ts';
import type { Case, Credentials, Operation, Suite } from '../suite.ts';
import type { Mode } from './telling.ts';
import { idOf } from './wiki.ts';

/** An answer of the API: a status, and JSON. A refusal says why, in a sentence. */
export interface Told {
  status: number;
  body: unknown;
}

export const refused = (status: number, why: string): Told => ({ status, body: { refused: why } });
/** Whether what was asked was refused, and not found. */
export const isTold = (found: object): found is Told => 'status' in found && 'body' in found;

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** A run, as it is asked: a case, with its operation as the mode of the run checks it. */
export interface RunAsked {
  operation: Operation;
  kase: Case;
  mode: Mode;
}

/** The cases an anchor names: one, unless two cases were given names that make the same anchor. */
function casesAt(suite: Suite, ref: string, mode: Mode): { operation: Operation; kase: Case }[] {
  const checked = suite.operations.map((written) => (mode === 'fast' ? mustOnly(written) : written));
  return checked.flatMap((operation) => casesOf(operation, suite.model).filter((kase) => idOf('case', kase.name) === ref).map((kase) => ({ operation, kase })));
}

/** Whether a problem is said of a file of the specification: named from the specification, or from the suite by what could not parse it. */
const isOf = (problem: string, file: string, root: string): boolean => problem.startsWith(`${file}: `) || problem.startsWith(`${join(root, SPECIFICATION, file)}: `);

/**
 * What keeps the cases of an operation from being run: every problem of the suite but those of
 * the file of another operation. It is what stops the runner when it is narrowed to one
 * operation: a suite that cannot be read is not run, and the file of another does not stop this one.
 */
export function stopping(suite: Suite, operation: Operation, root: string): string[] {
  const others = suite.operations.filter((one) => one.file !== operation.file).map((one) => one.file);
  return suite.problems.filter((problem) => !others.some((file) => isOf(problem, file, root)));
}

const several = (what: string, ref: string, files: string[]): Told => refused(409, `The specification has ${files.length} ${what} at "${ref}", in ${files.join(' and ')}: a name one gives itself is its own.`);

/** The run a page asks for, `{ case, mode }`, or why it is not made: the mode of the last run when none is asked, the fast one when there was none. */
export function runAsked(suite: Suite, root: string, asked: unknown, lastMode: Mode | null): RunAsked | Told {
  const { case: ref, mode: wanted } = record(asked);
  const mode = wanted ?? lastMode ?? 'fast';
  if (typeof ref !== 'string' || (mode !== 'fast' && mode !== 'complete')) return refused(400, 'A run is asked as { case, mode }: the anchor of a case, and "fast" or "complete".');
  const [found, ...others] = casesAt(suite, ref, mode);
  if (!found) return refused(404, `The specification has no case at "${ref}".`);
  if (others.length) return several('cases', ref, [found, ...others].map((one) => one.operation.file));
  const unread = stopping(suite, found.operation, root);
  if (unread.length) return refused(400, `The specification cannot be read, and nothing of it is run until it is: ${unread[0]}${unread.length > 1 ? ` (and ${unread.length - 1} more)` : ''}`);
  return { ...found, mode };
}

/** A call, as it is asked: an operation, who makes it and what they sign in with, and the input. */
export interface CallAsked {
  operation: Operation;
  actor: string;
  held: Credentials | null;
  input: unknown;
}

/** The call a page asks for, `{ operation, input, actor }`, or why it is not made: called by the first of the world who is the agent of the operation, when the page names nobody. */
export function callAsked(suite: Suite, asked: unknown): CallAsked | Told {
  const { operation: ref, input = null, actor: wanted } = record(asked);
  const [operation, ...others] = suite.operations.filter((one) => idOf('op', one.name) === ref);
  if (!operation) return refused(404, `The specification has no operation at "${String(ref)}".`);
  if (others.length) return several('operations', String(ref), [operation, ...others].map((one) => one.file));
  const actor = typeof wanted === 'string' ? wanted : suite.model.actors.find((one) => isA(suite.model.agents, one.is, operation.agent))?.name;
  if (actor === undefined) return refused(400, `Nobody of the world is ${operation.agent}: say who calls.`);
  const held = credentialsOf(suite.model);
  // Theirs by name, and not what every record has: `constructor` is nobody of the world.
  if (!Object.hasOwn(held, actor)) return refused(400, `Nobody is called "${actor}" in the world.`);
  return { operation, actor, held: held[actor] ?? null, input };
}
