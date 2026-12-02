// node src/main.ts <suite>            runs the suite of that directory against the stack it is in
// node src/main.ts <suite> --check    reads it and says what cannot be read: needs no stack
//
// What of it is run, and how much is told, is asked through the environment (selecting.ts):
// O, METHOD, CASE, ROBUST, FAILFAST, FAST (or --fast), FUZZED (or --fuzzed), LOG_LEVEL.
// --report=<file>: also writes what the run decided, as JSON, for the explorer (report-file.ts).
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WITHIN, runScenario } from './chaining.ts';
import type { ScenarioOutcome } from './chaining.ts';
import { NotConfigured, configurationOf } from './configuration.ts';
import type { Configuration } from './configuration.ts';
import { namesOf, readSuite } from './files.ts';
import { fuzzedOf } from './fuzzing.ts';
import { meaningOf } from './meaning.ts';
import { thenOf } from './notation.ts';
import { casesOf, gapsOf, mustOnly, mustOnlySteps } from './planning.ts';
import { reportOf } from './report-file.ts';
import type { Report } from './report-file.ts';
import { failed, failedScenario, operationLines, scenarioLines, summaryLines } from './report.ts';
import type { Ran } from './report.ts';
import { runCase } from './running.ts';
import type { Outcome } from './running.ts';
import { withinOf } from './scenarios.ts';
import { NO_TYPE_REFUSAL, askedOf, casesAsked, casesRun, commandOf, narrowed, operationAsked, problemsAsked, scenariosAsked, toldWithNoCase } from './selecting.ts';
import { NotStarted, answering, reachOf, why, writable } from './starting.ts';
import type { Case, Operation, Scenario, Suite, Then } from './suite.ts';
import type { Reach } from './world.ts';

const { command, problems: misgiven } = commandOf(process.argv.slice(2));
const root = resolve(command.suite);

function stop(lines: string[], code: number): never {
  for (const line of lines) console.error(line);
  process.exit(code);
}

const { asked, problems: misasked } = askedOf(process.env, process.argv);
if (misasked.length || misgiven.length) stop(['What is asked of the run is not understood:', ...[...misgiven, ...misasked].map((problem) => `  ${problem}`)], 2);

/** Setting a Background empties the database: only a stack that says its database may be emptied is run against. Said as `true` and nothing else: a text, "no" among them, is not a yes. */
function mayEmptyOrStop(config: Configuration): void {
  if (config.mayEmptyTheDatabase === true) return;
  stop(['This stack does not say that its database may be emptied, and every case sets a Background, which empties it.', 'Run the suite on a stack whose database is the suites\' own.'], 2);
}

/**
 * How what is not of its type is refused, as the configuration says it, for a run that makes
 * counterexamples from the types; nothing for a run that makes none. Asked for and not said, or
 * said as no refusal, nothing is run: such a case would have nothing to be held to.
 */
function typeRefusalOrStop(config: Configuration): Then | undefined {
  if (!asked.fuzzed) return undefined;
  const said = config.refusal.notOfItsType;
  if (!said) stop([`The counterexamples made from the types are asked for, and ${NO_TYPE_REFUSAL}.`], 2);
  try {
    const then = thenOf(said);
    if (then.status >= 400) return then;
  } catch {
    // Told as what is not a refusal is, below.
  }
  stop([`The configuration says that what is not of its type is refused as "${said}", which is no refusal: a status of 400 or more, and, if it says one, its code, as in "400" or "400 request.invalid".`], 2);
}

/** An operation that was asked for: the cases it has, and those of them that are run. */
interface Planned {
  operation: Operation;
  all: Case[];
  cases: Case[];
}

/** What is run, decided before anything is called. The cases the type of an input gives are made when asked, and are no part of what the operation is told to have: no gap is said of them. */
const planOf = (suite: Suite, refused?: Then): Planned[] =>
  suite.operations.filter((operation) => casesRun(asked) && operationAsked(operation, asked)).map((written) => {
    const operation = asked.fast ? mustOnly(written) : written;
    const all = casesOf(operation, suite.model);
    return { operation, all, cases: casesAsked([...all, ...(refused ? fuzzedOf(operation, suite.types, refused) : [])], asked) };
  });

/** The scenarios that are run, as the run checks them: without their (+) sentences, in the fast run. */
const scenariosOf = (suite: Suite): Scenario[] => scenariosAsked(suite.scenarios, asked).map((scenario) => (asked.fast ? mustOnlySteps(scenario) : scenario));

/** How long what holds eventually is waited for, where a step does not say: as the configuration says, or ten seconds. What it says that is no time stops the run. */
function withinOrStop(config: Configuration): number {
  if (!config.eventually) return WITHIN;
  try {
    return withinOf(config.eventually.within);
  } catch {
    stop([`The configuration says that what holds eventually is waited for "${String(config.eventually.within)}", which is no time: as in "10s", "500ms" or "2m".`], 2);
  }
}

/** Runs the scenarios asked for, after the cases: each told as it is done; stops at the first that fails when asked to. */
async function chain(suite: Suite, where: Reach, scenarios: Scenario[], within: number, from: number): Promise<{ chained: ScenarioOutcome[]; stopped: boolean }> {
  const meaning = meaningOf(suite.types, namesOf(suite.model));
  const operations = suite.operations.map((operation) => (asked.fast ? mustOnly(operation) : operation));
  const chained: ScenarioOutcome[] = [];
  for (const [at, scenario] of scenarios.entries()) {
    chained.push(await runScenario(where, suite.model, meaning, scenario, operations, { run: process.pid, n: from + at, listening: asked.log === 'debug' || asked.log === 'trace', within }));
    for (const line of scenarioLines(chained[chained.length - 1]!, asked.log)) console.log(line);
    if (asked.failfast && failedScenario(chained[chained.length - 1]!)) return { chained, stopped: true };
  }
  return { chained, stopped: false };
}

/** Runs what was asked of the suite, telling each operation as it is done; stops at the first case that fails when asked to. */
async function run(suite: Suite, where: Reach, plan: Planned[]): Promise<{ ran: Ran[]; stopped: boolean; n: number }> {
  const meaning = meaningOf(suite.types, namesOf(suite.model));
  const listening = asked.log === 'debug' || asked.log === 'trace';
  const stops = (outcomes: Outcome[]): boolean => asked.failfast && outcomes.some((outcome) => outcome.findings.length > 0);
  const ran: Ran[] = [];
  let n = 0;
  for (const { operation, all, cases } of plan) {
    const outcomes: Outcome[] = [];
    for (const kase of cases) {
      outcomes.push(await runCase(where, suite.model, meaning, operation, kase, { run: process.pid, n: n++, listening }));
      if (stops(outcomes)) break;
    }
    if (!outcomes.length && !toldWithNoCase(all, asked)) continue;
    ran.push({ operation, outcomes, gaps: gapsOf(operation, all) });
    for (const line of operationLines(ran[ran.length - 1]!, asked.log)) console.log(line);
    if (stops(outcomes)) return { ran, stopped: true, n };
  }
  return { ran, stopped: false, n };
}

/** The suite, as it reads: what cannot be read of what is run is told, and nothing is run. Asked to check only, that is all. */
function read(): Suite {
  const suite = readSuite(root);
  const problems = problemsAsked(suite.problems, suite.operations, asked);
  if (problems.length) stop(['The specifications cannot be read:', ...problems.map((problem) => `  ${problem}`)], 2);
  if (!command.check) return suite;
  console.log(`${suite.operations.length} specifications read, ${suite.model.conditions.length} conditions, ${suite.model.definitions.length} predicates and functions${suite.scenarios.length ? `, ${suite.scenarios.length} scenarios` : ''}`);
  process.exit(0);
}

/**
 * What a run needs before its first case, in the order that calls nothing for nothing: a
 * configuration, a database that may be emptied, a case to run, somewhere to write the report,
 * the database to read, a system that answers.
 */
async function start(suite: Suite): Promise<{ where: Reach; plan: Planned[]; scenarios: Scenario[]; within: number }> {
  const config = await configurationOf(root);
  mayEmptyOrStop(config);
  const plan = planOf(suite, typeRefusalOrStop(config));
  const scenarios = scenariosOf(suite);
  if (!plan.some((one) => one.cases.length) && !scenarios.length) stop([asked.scenarios ? 'Nothing of the suite is what was asked for: no scenario was run.' : 'Nothing of the suite is what was asked for: no case was run.'], 2);
  const within = withinOrStop(config);
  if (command.report) writable(command.report);
  const where = await reachOf(suite, config, asked.fast);
  await answering(config);
  return { where, plan, scenarios, within };
}

/** The report, in its file. It could be written there when the run started: what keeps it from being so now is told, and the run did not do what was asked. */
function written(file: string, report: Report): void {
  try {
    writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
  } catch (error) {
    stop([`The report could not be written to ${file}: ${why(error)}`], 2);
  }
}

/** The run in its last lines, its report when one was asked, and its answer: 0 when every case passes, 1 when one does not. */
function tell(ran: Ran[], chained: ScenarioOutcome[], stopped: boolean): never {
  for (const line of summaryLines(ran, chained)) console.log(line);
  if (asked.fast) console.log('The fast run: nothing was read behind the front door, and each case observed what its clauses read.');
  if (asked.fuzzed) console.log(`Asked: the counterexamples made from the type of each input, ${ran.flatMap((one) => one.outcomes).filter((outcome) => outcome.kase.mutation).length} of the cases, told [from the type].`);
  if (narrowed(asked).length) console.log(`Asked: ${narrowed(asked).join(' ')}. The rest of the suite was not run.`);
  if (stopped) console.log('Stopped at the first case that fails.');
  if (command.report) written(command.report, reportOf(ran, { when: new Date().toISOString(), narrowed: narrowed(asked), fast: asked.fast, stopped }, chained));
  process.exit(failed(ran).length || chained.some(failedScenario) ? 1 : 0);
}

try {
  const suite = read();
  const { where, plan, scenarios, within } = await start(suite);
  const { ran, stopped, n } = await run(suite, where, plan);
  // The scenarios are run after the cases: not at all, once a run that stops at its first failure has stopped.
  const { chained, stopped: stoppedLater } = stopped ? { chained: [], stopped } : await chain(suite, where, scenarios, within, n);
  await where.database?.end();
  tell(ran, chained, stopped || stoppedLater);
} catch (error) {
  // What keeps a run from starting is a sentence. Anything else was not foreseen: it is told whole, and is no failure of a case either.
  if (error instanceof NotConfigured || error instanceof NotStarted) stop([error.message], 2);
  console.error(error);
  process.exit(2);
}
