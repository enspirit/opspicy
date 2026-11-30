// What a page asks of the served explorer, found in the suite: the case a run is asked of, the
// operation a call is asked of and who makes it, or why the suite has no answer to that. Pure: a
// suite is given, nothing is read and nothing is called.
import { casesOf, mustOnly } from '../planning.ts';
import { askedOf, problemsAsked } from '../selecting.ts';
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

/**
 * The case an anchor names, with its operation as the mode of a run checks it. A suite where two
 * cases are at one address cannot be read (addresses.ts), and so is not run: the first is enough
 * to say whose file it is.
 */
function caseAt(suite: Suite, ref: string, mode: Mode): { operation: Operation; kase: Case } | undefined {
  const checked = suite.operations.map((written) => (mode === 'fast' ? mustOnly(written) : written));
  return checked.flatMap((operation) => casesOf(operation, suite.model).filter((kase) => idOf('case', kase.name) === ref).map((kase) => ({ operation, kase })))[0];
}

/**
 * What keeps the cases of an operation from being run: what stops the runner when it is asked
 * for that operation alone (`O=<its file>`). A suite that cannot be read is not run, and the
 * file of another operation does not stop this one (selecting.ts).
 */
export const stopping = (suite: Suite, operation: Operation): string[] => problemsAsked(suite.problems, suite.operations, askedOf({ O: operation.file }).asked);

/** The run a page asks for, `{ case, mode }`, or why it is not made: the mode of the last run when none is asked, the fast one when there was none. */
export function runAsked(suite: Suite, asked: unknown, lastMode: Mode | null): RunAsked | Told {
  const { case: ref, mode: wanted } = record(asked);
  const mode = wanted ?? lastMode ?? 'fast';
  if (typeof ref !== 'string' || (mode !== 'fast' && mode !== 'complete')) return refused(400, 'A run is asked as { case, mode }: the anchor of a case, and "fast" or "complete".');
  const found = caseAt(suite, ref, mode);
  if (!found) return refused(404, `The specification has no case at "${ref}".`);
  const unread = stopping(suite, found.operation);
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
  // Two operations may still be at one anchor: of one name, or of names that differ by what an
  // anchor cannot hold. A call asks nothing of whether the suite reads, so it is refused here.
  if (others.length) return refused(409, `The specification has ${others.length + 1} operations at "${String(ref)}", in ${[operation, ...others].map((one) => one.file).join(' and ')}: name one otherwise.`);
  const actor = typeof wanted === 'string' ? wanted : suite.model.actors.find((one) => isA(suite.model.agents, one.is, operation.agent))?.name;
  if (actor === undefined) return refused(400, `Nobody of the world is ${operation.agent}: say who calls.`);
  const held = credentialsOf(suite.model);
  // Theirs by name, and not what every record has: `constructor` is nobody of the world.
  if (!Object.hasOwn(held, actor)) return refused(400, `Nobody is called "${actor}" in the world.`);
  return { operation, actor, held: held[actor] ?? null, input };
}

/** The cases of many operations, as they are asked to be run: all of the suite, or all of one area, in a mode. */
export interface RunsAsked {
  mode: Mode;
  /** The area asked for, by its name; none when the whole suite is. */
  area?: string;
  /** What is run, in the order of the suite: each operation as the mode of the run checks it, with every case it has. */
  plan: { operation: Operation; cases: Case[] }[];
}

/**
 * The runs a page asks for, `{ area, mode }`, or why none is made: every case of the area an
 * anchor names, `area-expenses`, or of the whole suite when it names none. Nothing of a suite that
 * cannot be read is run, as the runner runs nothing of it.
 */
export function runsAsked(suite: Suite, asked: unknown, lastMode: Mode | null): RunsAsked | Told {
  const { area: ref, mode: wanted } = record(asked);
  const mode = wanted ?? lastMode ?? 'fast';
  if ((ref !== undefined && typeof ref !== 'string') || (mode !== 'fast' && mode !== 'complete')) return refused(400, 'Runs are asked as { area, mode }: the anchor of an area, or none for the whole suite, and "fast" or "complete".');
  const area = ref === undefined ? undefined : suite.model.areas.find((one) => idOf('area', one.name) === ref)?.name;
  if (ref !== undefined && area === undefined) return refused(404, `The specification has no area at "${ref}".`);
  const unread = suite.problems;
  if (unread.length) return refused(400, `The specification cannot be read, and nothing of it is run until it is: ${unread[0]}${unread.length > 1 ? ` (and ${unread.length - 1} more)` : ''}`);
  const plan = suite.operations.filter((one) => area === undefined || one.area === area).map((written) => {
    const operation = mode === 'fast' ? mustOnly(written) : written;
    return { operation, cases: casesOf(operation, suite.model) };
  });
  if (!plan.some((one) => one.cases.length)) return refused(404, area === undefined ? 'The specification has no case to run.' : `The area "${area}" has no case to run.`);
  return { mode, ...(area === undefined ? {} : { area }), plan };
}
