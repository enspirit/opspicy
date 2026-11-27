// node src/main.ts <suite>            runs the suite of that directory against the stack it is in
// node src/main.ts <suite> --check    reads it and says what cannot be read: needs no stack
//
// What of it is run, and how much is told, is asked through the environment (selecting.ts):
// O, METHOD, CASE, ROBUST, FAILFAST, FAST (or --fast), LOG_LEVEL.
// --report=<file>: also writes what the run decided, as JSON, for the explorer (report-file.ts).
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NotConfigured, configurationOf } from './configuration.ts';
import type { Configuration } from './configuration.ts';
import { namesOf, readSuite } from './files.ts';
import { meaningOf } from './meaning.ts';
import { casesOf, gapsOf, mustOnly } from './planning.ts';
import { reportOf } from './report-file.ts';
import { failed, operationLines, summaryLines } from './report.ts';
import type { Ran } from './report.ts';
import { runCase } from './running.ts';
import { askedOf, casesAsked, narrowed, operationAsked } from './selecting.ts';
import type { Suite } from './suite.ts';
import { reader } from './world.ts';
import type { Reach } from './world.ts';

const root = resolve(process.argv.slice(2).find((argument) => !argument.startsWith('--')) ?? '.');
const reportFile = process.argv.find((argument) => argument.startsWith('--report='))?.slice('--report='.length);

function stop(lines: string[], code: number): never {
  for (const line of lines) console.error(line);
  process.exit(code);
}

const { asked, problems: misasked } = askedOf(process.env, process.argv);
if (misasked.length) stop(['What is asked of the run is not understood:', ...misasked.map((problem) => `  ${problem}`)], 2);

/** Setting a Background empties the database: only a stack that says its database may be emptied is run against. Said as `true` and nothing else: a text, "no" among them, is not a yes. */
function mayEmptyOrStop(config: Configuration): void {
  if (config.mayEmptyTheDatabase === true) return;
  stop(['This stack does not say that its database may be emptied, and every case sets a Background, which empties it.', 'Run the suite on a stack whose database is the suites\' own.'], 2);
}

/** The configuration of the suite; what keeps it from being one is told, and nothing is run. */
const configured = (): Promise<Configuration> => configurationOf(root).catch((error) => (error instanceof NotConfigured ? stop([error.message], 2) : Promise.reject(error)));

async function reach(suite: Suite, config: Configuration): Promise<Reach> {
  const relations = suite.model.relations.length > 0;
  if (relations && !asked.fast && !config.database) stop(['The state names relations, and the configuration no database to read them from.'], 2);
  return { config, database: config.database ? await reader(config.database) : null, relations: !asked.fast };
}

/** Runs what was asked of the suite, telling each operation as it is done; stops at the first case that fails when asked to. */
async function run(suite: Suite, config: Configuration): Promise<{ ran: Ran[]; stopped: boolean }> {
  const operations = suite.operations.filter((operation) => operationAsked(operation, asked)).map((operation) => (asked.fast ? mustOnly(operation) : operation));
  const meaning = meaningOf(suite.types, namesOf(suite.model));
  const where = await reach(suite, config);
  const listening = asked.log === 'debug' || asked.log === 'trace';
  const ran: Ran[] = [];
  let n = 0;
  let stopped = false;
  for (const operation of operations) {
    const all = casesOf(operation, suite.model);
    const outcomes = [];
    for (const kase of casesAsked(all, asked)) {
      outcomes.push(await runCase(where, suite.model, meaning, operation, kase, { run: process.pid, n: n++, listening }));
      stopped = asked.failfast && outcomes[outcomes.length - 1]!.findings.length > 0;
      if (stopped) break;
    }
    if (!outcomes.length) continue;
    ran.push({ operation, outcomes, gaps: gapsOf(operation, all) });
    for (const line of operationLines(ran[ran.length - 1]!, asked.log)) console.log(line);
    if (stopped) break;
  }
  await where.database?.end();
  return { ran, stopped };
}

/** What cannot be read, of what is run: a run narrowed to some operations is not stopped by the file of another. */
function problemsOf(suite: Suite): string[] {
  const others = suite.operations.filter((operation) => !operationAsked(operation, asked)).map((operation) => `${operation.file}:`);
  return suite.problems.filter((problem) => !others.some((file) => problem.includes(file)));
}

const suite = readSuite(root);
const problems = problemsOf(suite);
if (problems.length) stop(['The specifications cannot be read:', ...problems.map((problem) => `  ${problem}`)], 2);
if (process.argv.includes('--check')) {
  console.log(`${suite.operations.length} specifications read, ${suite.model.conditions.length} conditions, ${suite.model.definitions.length} predicates and functions`);
  process.exit(0);
}
const config = await configured();
mayEmptyOrStop(config);
const { ran, stopped } = await run(suite, config);
if (!ran.length) stop(['Nothing of the suite is what was asked for: no case was run.'], 2);
for (const line of summaryLines(ran)) console.log(line);
if (asked.fast) console.log('The fast run: nothing was read behind the front door.');
if (narrowed(asked).length) console.log(`Asked: ${narrowed(asked).join(' ')}. The rest of the suite was not run.`);
if (stopped) console.log('Stopped at the first case that fails.');
if (reportFile) writeFileSync(reportFile, JSON.stringify(reportOf(ran, { when: new Date().toISOString(), narrowed: narrowed(asked), fast: asked.fast, stopped }), null, 2) + '\n');
process.exit(failed(ran).length ? 1 : 0);
