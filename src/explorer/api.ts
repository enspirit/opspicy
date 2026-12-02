// What the served explorer does when its page asks: says what it serves, runs one case, or every
// case of the suite or of a module, telling each as it is run, calls an operation as an actor of
// the world, and writes the review beside the specification. It is the
// runner, asked from a page: a case is run as main.ts runs it, through the front door, against
// the system the suite's configuration names.
//
// What the suite says is asked of the disk at each asking, so what was just edited is what is run:
// it is read again whenever its files are no longer what they were (afresh.ts). Nothing told
// here holds what an actor signs in with: a sign-in is neither logged nor answered, and what a
// run tells is told without what the world holds (telling.ts, masking.ts).
import { lstatSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Configuration } from '../configuration.ts';
import { namesOf } from '../files.ts';
import { gapsOf } from '../planning.ts';
import { parseReport, reportOf } from '../report-file.ts';
import type { Report, RunFacts } from '../report-file.ts';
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
import type { Scope, Told } from './asking.ts';
import { secretsOf } from './masking.ts';
import { amongOf, ranOf } from './telling.ts';
import type { Mode, Ran as RanTold } from './telling.ts';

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
    const told = ranOf(found.operation, outcome, found.mode, secretsOf(suite.model));
    keptOf(bench).set(idOf('case', found.kase.name), told);
    return { status: 200, body: told };
  } finally {
    await reach.database?.end();
  }
}

/**
 * What the last run of each case told, whole: its call, its answer, what did not hold and its
 * log. A run of many cases tells each in a line, and keeps the rest here, for the page to ask for
 * the case it opens. Kept for as long as the server runs, by the suite it is of, and nowhere else:
 * a log holds what the system answered.
 */
const KEPT = new Map<string, Map<string, RanTold>>();
function keptOf(bench: Bench): Map<string, RanTold> {
  const kept = KEPT.get(bench.root) ?? new Map<string, RanTold>();
  KEPT.set(bench.root, kept);
  return kept;
}

/**
 * What the last run of a case told, by its anchor: of one that was run alone or among others,
 * since this server started. Of one it did not run it keeps nothing, and says so as `null`: that
 * is an answer and no failure, and a page that asks of each case it opens is told so quietly.
 */
export function ran(bench: Bench, ref: string | null): Told {
  if (!ref) return refused(400, 'What a run told is asked by the anchor of its case: ?case=case-CreateBoard-examples-1.');
  return { status: 200, body: keptOf(bench).get(ref) ?? null };
}

/** The report a run is added to, when there is one that reads. */
function reportBefore(file: string): Report | null {
  try {
    return parseReport(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** A run in words, as a report says what was asked of it. */
const asked = (scope: Scope): string[] => (scope.of === 'suite' ? [] : scope.of === 'module' ? [`module ${scope.module}`] : scope.of === 'operation' ? [`operation ${scope.operation}`] : [`operation ${scope.operation}, case "${scope.kase}"`]);

/**
 * The report after a run. A run of the whole suite is the report, as the runner writes it. A run
 * of less is added to the report there was: each operation it ran takes the place of what the
 * report said of it, and a case run alone the place of that case, so that what was run before is
 * still told. Such a report is of several runs: it says so, unless it was one of the whole suite,
 * which it still is.
 */
export function reportAfter(before: Report | null, ran: Ran[], facts: RunFacts, scope: Scope): Report {
  // The explorer runs cases: what a run of the command said of the scenarios is kept as it was.
  const now = { ...reportOf(ran, { ...facts, narrowed: asked(scope) }), scenarios: before?.scenarios ?? [] };
  if (scope.of === 'suite' || !before) return now;
  const operations = before.operations.map((one) => ({ ...one, cases: [...one.cases] }));
  for (const run of now.operations) {
    const at = operations.findIndex((one) => one.file === run.file);
    if (at < 0) operations.push(run);
    else if (scope.of !== 'case') operations[at] = run;
    else {
      const was = operations[at]!;
      for (const kase of run.cases) {
        const same = was.cases.findIndex((one) => one.kind === kase.kind && one.when === kase.when && one.generated === kase.generated);
        if (same < 0) was.cases.push(kase);
        else was.cases[same] = kase;
      }
    }
  }
  return { ...now, narrowed: before.narrowed.length ? ['several runs from the explorer'] : [], operations };
}

/** The report of a run, in its file: written beside and put in its place, so that who reads it meanwhile reads a whole one. What kept it from being written is said. */
function reported(file: string, ran: Ran[], facts: RunFacts, scope: Scope): { report: string } | { report: null; unwritten: string } {
  const beside = `${file}.${process.pid}.part`;
  try {
    writeFileSync(beside, JSON.stringify(reportAfter(reportBefore(file), ran, facts, scope), null, 2) + '\n');
    renameSync(beside, file);
    return { report: file };
  } catch (error) {
    return { report: null, unwritten: `The report could not be written to ${file}: ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    rmSync(beside, { force: true });
  }
}

/**
 * Runs every case of the suite, of one module or of one operation, or one case, and tells each as
 * it is run. What is told, a message at a time: `started`, with what is to be run; `running`, a
 * case, before it is; `ran`, the same case, with its result and what did not hold; `ended`, with
 * the counts. The whole telling of each case, its log among it, is kept for the page to ask for
 * (`ran`). A run that ended is written to the report of the explorer, when it has one: the whole
 * suite as the runner writes it, less than that added to what the report told. Its pages then
 * tell that run. One that whoever asked did not wait for stops, and writes nothing.
 */
export async function runs(bench: Bench, asked: unknown): Promise<Told | Streamed> {
  const suite = suiteAt(bench.root);
  const found = runsAsked(suite, asked, bench.lastMode());
  if (isTold(found)) return found;
  if (isProtected(bench.config)) return refused(403, `${PROTECTED}, and running a case sets its Background, which empties it.`);
  if (found.mode === 'complete' && !completes(suite, bench.config)) return refused(400, 'The complete run reads what the database shows of the state, and the configuration names no database to read it from.');
  const reach = await reachOf(suite, bench.config, found.mode === 'fast').catch((error: unknown) => (error instanceof NotStarted ? refused(503, error.message) : Promise.reject(error)));
  if (isTold(reach)) return reach;
  const { mode, scope, plan } = found;
  const kept = keptOf(bench);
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
        ...(scope.of === 'module' ? { module: idOf('module', scope.module) } : {}),
        cases: plan.reduce((sum, one) => sum + one.cases.length, 0),
        operations: plan.map(({ operation, cases }) => ({ ref: idOf('op', operation.name), name: operation.name, cases: cases.map((kase) => idOf('case', kase.name)) })),
      });
      for (const { operation, cases, all } of plan) {
        const outcomes = [];
        for (const kase of cases) {
          if ((stopped = gone())) break;
          say({ is: 'running', ref: idOf('case', kase.name) });
          const outcome = await runCase(reach, suite.model, meaning, operation, kase, { run: process.pid, n: made++, listening: true });
          const told = ranOf(operation, outcome, mode, secrets);
          kept.set(idOf('case', kase.name), told);
          counts[told.result] += 1;
          outcomes.push(outcome);
          say({ is: 'ran', ...amongOf(operation, kase, told) });
        }
        if (stopped) break;
        ran.push({ operation, outcomes, gaps: gapsOf(operation, all) });
      }
      const written = !stopped && bench.report ? reported(bench.report, ran, { when: new Date(started).toISOString(), narrowed: [], fast: mode === 'fast', stopped: false }, scope) : { report: null };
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
