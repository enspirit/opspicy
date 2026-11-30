// What the served explorer does when its page asks: says what it serves, runs one case, or every
// case of the suite or of an area, telling each as it is run, calls an operation as an actor of
// the world, and writes the review beside the specification. It is the
// runner, asked from a page: a case is run as main.ts runs it, through the front door, against
// the system the suite's configuration names.
//
// What the suite says is asked of the disk at each asking, so what was just edited is what is run:
// it is read again whenever its files are no longer what they were (afresh.ts). Nothing told
// here holds what an actor signs in with: a sign-in is neither logged nor answered, and what a
// run tells is told without what the world holds (telling.ts, masking.ts).
import { lstatSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Configuration } from '../configuration.ts';
import { namesOf } from '../files.ts';
import { gapsOf } from '../planning.ts';
import { reportOf } from '../report-file.ts';
import type { Ran } from '../report.ts';
import { meaningOf } from '../meaning.ts';
import { addressed, queryOf } from '../notation.ts';
import { runCase } from '../running.ts';
import { observedBy } from '../suite.ts';
import type { Suite } from '../suite.ts';
import { NotStarted, reachOf } from '../starting.ts';
import { browserOf } from '../world.ts';
import { suiteAt } from './afresh.ts';
import { idOf } from './wiki.ts';
import { callAsked, isTold, refused, runAsked, runsAsked } from './asking.ts';
import type { Told } from './asking.ts';
import { secretsOf } from './masking.ts';
import { amongOf, ranOf } from './telling.ts';
import type { Mode } from './telling.ts';

export type { Told } from './asking.ts';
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
  /** The file of that report, when the explorer was given one: a run of every case is written there, and the pages then tell it. */
  report?: string;
}

/**
 * An answer that is told as it comes, a message at a time: what is run takes long enough for a
 * page to say how far it is. `say` tells one; `gone` says whether whoever asked is still there to
 * be told, which is asked before each case: a run nobody waits for stops.
 */
export interface Streamed {
  status: 200;
  stream(say: (message: Record<string, unknown>) => void, gone: () => boolean): Promise<void>;
}
export const isStreamed = (answer: Told | Streamed): answer is Streamed => 'stream' in answer;

const PROTECTED = 'This stack does not say that its database may be emptied';

/** Whether the database is somebody's: it is, unless the configuration says in so many words that it may be emptied. What only looks like yes (`'yes'`, `1`) is not. */
export const isProtected = (config: Configuration): boolean => config.mayEmptyTheDatabase !== true;

/** Whether the complete run can be made: it reads what the database shows of the state, which takes a database. */
const completes = (suite: Suite, config: Configuration): boolean => observedBy(suite.model, 'db').length === 0 || Boolean(config.database);

/** What is served: the specification, the system it is run against, whether its database is somebody's, and the runs that can be made. */
export function health(bench: Bench): Told {
  const suite = suiteAt(bench.root);
  const modes: Mode[] = completes(suite, bench.config) ? ['fast', 'complete'] : ['fast'];
  const mode = bench.lastMode() ?? 'fast';
  return { status: 200, body: { name: bench.name, ...(bench.version ? { version: bench.version } : {}), target: bench.config.api, protected: isProtected(bench.config), modes, mode: modes.includes(mode) ? mode : 'fast' } };
}

let made = 0;

/** Runs one case, by its anchor: its Background is set, which replaces what the database held, and the case is judged. */
export async function run(bench: Bench, asked: unknown): Promise<Told> {
  const suite = suiteAt(bench.root);
  const found = runAsked(suite, asked, bench.lastMode());
  if (isTold(found)) return found;
  if (isProtected(bench.config)) return refused(403, `${PROTECTED}, and running a case sets its Background, which empties it.`);
  if (found.mode === 'complete' && !completes(suite, bench.config)) return refused(400, 'The complete run reads what the database shows of the state, and the configuration names no database to read it from.');
  // What a run reads is reached as the runner reaches it, and a database that is not there is its sentence, not a failure of this server.
  const reach = await reachOf(suite, bench.config, found.mode === 'fast').catch((error: unknown) => (error instanceof NotStarted ? refused(503, error.message) : Promise.reject(error)));
  if (isTold(reach)) return reach;
  try {
    const outcome = await runCase(reach, suite.model, meaningOf(suite.types, namesOf(suite.model)), found.operation, found.kase, { run: process.pid, n: made++, listening: true });
    return { status: 200, body: ranOf(found.operation, outcome, found.mode, secretsOf(suite.model)) };
  } finally {
    await reach.database?.end();
  }
}

/** The report of a run, in its file: written beside and put in its place, so that who reads it meanwhile reads a whole one. What kept it from being written is said. */
function reported(file: string, ran: Ran[], facts: Parameters<typeof reportOf>[1]): { report: string } | { report: null; unwritten: string } {
  const beside = `${file}.${process.pid}.part`;
  try {
    writeFileSync(beside, JSON.stringify(reportOf(ran, facts), null, 2) + '\n');
    renameSync(beside, file);
    return { report: file };
  } catch (error) {
    return { report: null, unwritten: `The report could not be written to ${file}: ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    rmSync(beside, { force: true });
  }
}

/**
 * Runs every case of the suite, or of one area, and tells each as it is run. What is told, a
 * message at a time: `started`, with what is to be run; `running`, a case, before it is; `ran`,
 * the same case, with its result and what did not hold; `ended`, with the counts. A run that
 * ended is written as the report of the explorer, when it has one, as the runner writes it: its
 * pages then tell that run. One that whoever asked did not wait for stops, and writes none.
 */
export async function runs(bench: Bench, asked: unknown): Promise<Told | Streamed> {
  const suite = suiteAt(bench.root);
  const found = runsAsked(suite, asked, bench.lastMode());
  if (isTold(found)) return found;
  if (isProtected(bench.config)) return refused(403, `${PROTECTED}, and running a case sets its Background, which empties it.`);
  if (found.mode === 'complete' && !completes(suite, bench.config)) return refused(400, 'The complete run reads what the database shows of the state, and the configuration names no database to read it from.');
  const reach = await reachOf(suite, bench.config, found.mode === 'fast').catch((error: unknown) => (error instanceof NotStarted ? refused(503, error.message) : Promise.reject(error)));
  if (isTold(reach)) return reach;
  const { mode, area, plan } = found;
  const [meaning, secrets] = [meaningOf(suite.types, namesOf(suite.model)), secretsOf(suite.model)];
  const stream: Streamed['stream'] = async (say, gone) => {
    const started = Date.now();
    const counts = { passed: 0, failed: 0, error: 0 };
    const ran: Ran[] = [];
    let stopped = false;
    try {
      say({
        is: 'started',
        mode,
        ...(area === undefined ? {} : { area: idOf('area', area) }),
        cases: plan.reduce((sum, one) => sum + one.cases.length, 0),
        operations: plan.map(({ operation, cases }) => ({ ref: idOf('op', operation.name), name: operation.name, cases: cases.map((kase) => idOf('case', kase.name)) })),
      });
      for (const { operation, cases } of plan) {
        const outcomes = [];
        for (const kase of cases) {
          if ((stopped = gone())) break;
          say({ is: 'running', ref: idOf('case', kase.name) });
          const outcome = await runCase(reach, suite.model, meaning, operation, kase, { run: process.pid, n: made++, listening: true });
          const told = amongOf(operation, outcome, mode, secrets);
          counts[told.result] += 1;
          outcomes.push(outcome);
          say({ is: 'ran', ...told });
        }
        if (stopped) break;
        ran.push({ operation, outcomes, gaps: gapsOf(operation, cases) });
      }
      const written = !stopped && bench.report ? reported(bench.report, ran, { when: new Date(started).toISOString(), narrowed: area === undefined ? [] : [`area ${area}`], fast: mode === 'fast', stopped: false }) : { report: null };
      say({ is: 'ended', passed: counts.passed, failed: counts.failed, errors: counts.error, seconds: (Date.now() - started) / 1000, stopped, ...written });
    } finally {
      await reach.database?.end();
    }
  };
  return { status: 200, stream };
}

/** Calls an operation once, as an actor of the world, with an input: the route is filled from it, and the rest is sent. */
export async function call(bench: Bench, asked: unknown): Promise<Told> {
  const found = callAsked(suiteAt(bench.root), asked);
  if (isTold(found)) return found;
  const { operation, actor, held } = found;
  if (isProtected(bench.config) && operation.entry.method !== 'GET') return refused(403, `${PROTECTED}: only what is entered by GET is called on it.`);
  let sent: ReturnType<typeof addressed>;
  try {
    sent = addressed(operation.entry.path, found.input);
  } catch (error) {
    return refused(400, error instanceof Error ? error.message : String(error));
  }
  const started = Date.now();
  const theirs = await browserOf(bench.config, `10.254.${(made >> 8) % 256}.${made++ % 256}`, actor, held).catch(() => null);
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
