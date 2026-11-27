// What the served explorer does when its page asks: says what it serves, runs one case, calls an
// operation as an actor of the world, and writes the review beside the specification. It is the
// runner, asked from a page: a case is run as main.ts runs it, through the front door, against
// the system the suite's configuration names.
//
// The suite is read afresh at each asking, so what was just edited is what is run. Nothing told
// here holds what an actor signs in with: a sign-in is neither logged nor answered, and what a
// run tells is told without what the world holds (telling.ts, masking.ts).
import { lstatSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Configuration } from '../configuration.ts';
import { namesOf, readSuite } from '../files.ts';
import { meaningOf } from '../meaning.ts';
import { addressed, queryOf } from '../notation.ts';
import { casesOf, mustOnly } from '../planning.ts';
import { runCase } from '../running.ts';
import { credentialsOf, isA } from '../suite.ts';
import type { Case, Operation, Suite } from '../suite.ts';
import { browserOf, reader } from '../world.ts';
import type { Reach } from '../world.ts';
import { secretsOf } from './masking.ts';
import { ranOf } from './telling.ts';
import type { Mode } from './telling.ts';
import { idOf } from './wiki.ts';

export type { Mode } from './telling.ts';

/** What the API works on: a suite, how it meets its system, and what the page was told it is. */
export interface Bench {
  /** The directory of the suite. */
  root: string;
  config: Configuration;
  name: string;
  version?: string;
  /** The mode of the last run, when a report tells of one. */
  lastMode(): Mode | null;
}

/** An answer of the API: a status, and JSON. A refusal says why, in a sentence. */
export interface Told {
  status: number;
  body: unknown;
}

const refused = (status: number, why: string): Told => ({ status, body: { refused: why } });
const PROTECTED = 'This stack does not say that its database may be emptied';
const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** Whether the database is somebody's: it is, unless the configuration says in so many words that it may be emptied. What only looks like yes (`'yes'`, `1`) is not. */
export const isProtected = (config: Configuration): boolean => config.mayEmptyTheDatabase !== true;

/** Whether the complete run can be made: it reads the relations, which takes a database. */
const completes = (suite: Suite, config: Configuration): boolean => suite.model.relations.length === 0 || Boolean(config.database);

/** What is served: the specification, the system it is run against, whether its database is somebody's, and the runs that can be made. */
export function health(bench: Bench): Told {
  const suite = readSuite(bench.root);
  const modes: Mode[] = completes(suite, bench.config) ? ['fast', 'complete'] : ['fast'];
  const mode = bench.lastMode() ?? 'fast';
  return { status: 200, body: { name: bench.name, ...(bench.version ? { version: bench.version } : {}), target: bench.config.api, protected: isProtected(bench.config), modes, mode: modes.includes(mode) ? mode : 'fast' } };
}

/** The operation and the case an anchor names, as the mode of a run checks them; nothing when the suite has no such case. */
function caseAt(suite: Suite, ref: string, mode: Mode): { operation: Operation; kase: Case } | null {
  for (const written of suite.operations) {
    const operation = mode === 'fast' ? mustOnly(written) : written;
    const kase = casesOf(operation, suite.model).find((one) => idOf('case', one.name) === ref);
    if (kase) return { operation, kase };
  }
  return null;
}

let runs = 0;

/** Runs one case, by its anchor: its Background is set, which replaces what the database held, and the case is judged. */
export async function run(bench: Bench, asked: unknown): Promise<Told> {
  const { case: ref, mode: wanted } = record(asked);
  const suite = readSuite(bench.root);
  const mode = (wanted ?? bench.lastMode() ?? 'fast') as Mode;
  if (typeof ref !== 'string' || !['fast', 'complete'].includes(mode)) return refused(400, 'A run is asked as { case, mode }: the anchor of a case, and "fast" or "complete".');
  const found = caseAt(suite, ref, mode);
  if (!found) return refused(404, `The specification has no case at "${ref}".`);
  const unread = suite.problems.filter((problem) => problem.includes(`${found.operation.file}:`));
  if (unread.length) return refused(400, `The specification of ${found.operation.name} cannot be read: ${unread[0]}`);
  if (isProtected(bench.config)) return refused(403, `${PROTECTED}, and running a case sets its Background, which empties it.`);
  if (mode === 'complete' && !completes(suite, bench.config)) return refused(400, 'The complete run reads the relations, and the configuration names no database to read them from.');
  const database = bench.config.database ? await reader(bench.config.database) : null;
  const reach: Reach = { config: bench.config, database, relations: mode === 'complete' };
  try {
    const outcome = await runCase(reach, suite.model, meaningOf(suite.types, namesOf(suite.model)), found.operation, found.kase, { run: process.pid, n: runs++, listening: true });
    return { status: 200, body: ranOf(found.operation, outcome, mode, secretsOf(suite.model)) };
  } finally {
    await database?.end();
  }
}

/** Who calls, when the page names nobody: the first of the world who is the agent of the operation. */
const performer = (suite: Suite, operation: Operation): string | undefined => suite.model.actors.find((actor) => isA(suite.model.agents, actor.is, operation.agent))?.name;

/** Calls an operation once, as an actor of the world, with an input: the route is filled from it, and the rest is sent. */
export async function call(bench: Bench, asked: unknown): Promise<Told> {
  const { operation: ref, input = null, actor: wanted } = record(asked);
  const suite = readSuite(bench.root);
  const operation = suite.operations.find((one) => idOf('op', one.name) === ref);
  if (!operation) return refused(404, `The specification has no operation at "${String(ref)}".`);
  const actor = typeof wanted === 'string' ? wanted : performer(suite, operation);
  const held = credentialsOf(suite.model);
  // Theirs by name, and not what every record has: `constructor` is nobody of the world.
  if (actor === undefined || !Object.hasOwn(held, actor)) return refused(400, actor === undefined ? `Nobody of the world is ${operation.agent}: say who calls.` : `Nobody is called "${actor}" in the world.`);
  if (isProtected(bench.config) && operation.entry.method !== 'GET') return refused(403, `${PROTECTED}: only what is entered by GET is called on it.`);
  let sent: ReturnType<typeof addressed>;
  try {
    sent = addressed(operation.entry.path, input);
  } catch (error) {
    return refused(400, error instanceof Error ? error.message : String(error));
  }
  const started = Date.now();
  const theirs = await browserOf(bench.config, `10.254.${(runs >> 8) % 256}.${runs++ % 256}`, actor, held[actor] ?? null).catch(() => null);
  if (!theirs) return refused(400, `"${actor}" could not be signed in.`);
  const answer = operation.entry.method === 'GET' ? await theirs.call('GET', `${sent.path}${queryOf(sent.rest)}`) : await theirs.call(operation.entry.method, sent.path, sent.rest ?? {});
  return { status: 200, body: { status: answer.status, seconds: (Date.now() - started) / 1000, body: answer.body, actor } };
}

/** The file the review is written to: beside the specification, which holds nothing it does not read. */
export const REVIEW = 'review.md';

/**
 * Writes the review a reader made, as the page gives it. It is written beside and then put in
 * its place, and not at all where the place is taken by what is no file of its own: nothing is
 * written through a link, to a file that is elsewhere.
 */
export function review(bench: Bench, markdown: string): Told {
  if (!markdown.startsWith('# Specification review')) return refused(400, 'What is written is the review file, as the Review page makes it.');
  const path = join(bench.root, REVIEW);
  if (lstatSync(path, { throwIfNoEntry: false })?.isFile() === false) return refused(409, `${path} is not a file of its own (a link, a directory): the review is not written through it.`);
  const beside = `${path}.${process.pid}.part`;
  try {
    writeFileSync(beside, markdown, { flag: 'wx' });
    renameSync(beside, path);
  } finally {
    rmSync(beside, { force: true });
  }
  return { status: 200, body: { path } };
}
