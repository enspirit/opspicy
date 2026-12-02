// What a run is told as: each operation with its clauses, what checks them, and its cases.
// Pure: lines of text.
import type { ScenarioOutcome, StepOutcome } from './chaining.ts';
import type { Exchange, Heard, Outcome, Step } from './running.ts';
import type { Asked } from './selecting.ts';
import { isForType } from './suite.ts';
import type { Clause, Operation } from './suite.ts';

type Level = Asked['log'];

export interface Ran {
  operation: Operation;
  outcomes: Outcome[];
  gaps: string[];
}

const color = (code: number, text: string): string => (process.stdout.isTTY ? `\u001b[${code}m${text}\u001b[0m` : text);
const green = (text: string): string => color(32, text);
const red = (text: string): string => color(31, text);
const dim = (text: string): string => color(2, text);

const unchecked = (clause: Clause): string => (clause.mark === 'complete' ? '  (checked in the complete run only)' : '  (told, not checked)');
const clauseLine = (clause: Clause): string => `  ${clause.kind.padEnd(7)} ${clause.formaldef ? green('✓') : dim('·')} ${clause.description}${clause.formaldef ? '' : dim(unchecked(clause))}`;

/** A case that takes a second or more says so: it waited for something. */
const slow = (ms: number): string => (ms >= 1000 ? dim(`  ${(ms / 1000).toFixed(1)} s`) : '');

const took = (ms: number): string => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);

/** How a line of what a case did begins: how long that took, in a column of its own, empty for a line that goes on with the one above. */
const timed = (ms?: number): string => `${(ms === undefined ? '' : took(ms)).padStart(9)}  `;

/** What was sent or answered, laid out to be read; nothing for nothing. */
const laid = (value: unknown): string[] => (value === undefined || value === null ? [] : (typeof value === 'string' ? value : JSON.stringify(value, null, 2)).split('\n').map((line) => `${timed()}    ${line}`));

/** The call of the case: how long it took, what it sent, and what it was answered. */
const called = (one: Exchange): string[] => [`${dim(timed(one.ms))}→ ${one.method} ${one.path}${dim(`  as ${one.who}`)}`, ...laid(one.sent), `${timed()}← ${one.status}`, ...laid(one.body)];

/** A call around it, in a line: how long it took, and who observed what. What is sent and answered to sign in is not shown. */
const around = (one: Exchange): string => dim(`${timed(one.ms)}· ${one.who} ${one.doing}: ${one.method} ${one.path} ← ${one.status}${one.doing === 'signs in' ? '' : ` ${JSON.stringify(one.body)}`}`);

const isStep = (one: Heard): one is Step => !('method' in one);

/** A step that put the case where it starts, in a line: how long it took, and what it was, the Background set or the server waited for. */
const step = (one: Step): string => dim(`${timed(one.ms)}· ${one.doing === 'sets the Background' ? `the Background ${one.seed} is set` : 'the server is at rest'}`);

const line = (one: Heard): string[] => (isStep(one) ? [step(one)] : one.doing === 'calls' ? called(one) : [around(one)]);

/**
 * What a case did, as much as was asked: the Background it was set in and its own call, or
 * everything around them too, the waits for the server and every other call.
 */
export function wireLines(wire: Heard[], log: Level): string[] {
  if (log !== 'debug' && log !== 'trace') return [];
  return wire.filter((one) => log === 'trace' || one.doing === 'calls' || one.doing === 'sets the Background').flatMap(line);
}

function caseLines({ kase, findings, ms, wire }: Outcome, log: Level, operation: Pick<Operation, 'input'>): string[] {
  const what = `${kase.description}${kase.for ? dim(isForType(operation, kase) ? `  — for its type, ${kase.for}` : `  — for "${kase.for}"`) : ''}${kase.generated ? dim(kase.mutation ? '  [from the type]' : '  [from a condition]') : ''}${slow(ms)}`;
  const told = findings.length ? [`  ${red('✗')} ${kase.kind}: ${what}`, ...findings.map((finding) => `      ${red(finding)}`)] : [`  ${green('✓')} ${kase.kind}: ${what}`];
  return [...told, ...wireLines(wire, log)];
}

const header = (operation: Operation): string => `${operation.name} ${dim(`— ${operation.agent} · ${operation.entry.method} ${operation.entry.path} · ${operation.file}`)}`;

/** One operation, as it ran. Asked for what fails only, one that passes is not told, and of another only the cases that fail. */
export function operationLines({ operation, outcomes, gaps }: Ran, log: Level = 'info'): string[] {
  const lost = outcomes.filter((outcome) => outcome.findings.length > 0);
  if (log === 'warn') return lost.length ? ['', header(operation), ...lost.flatMap((outcome) => caseLines(outcome, log, operation))] : [];
  return ['', header(operation), ...operation.clauses.map(clauseLine), ...outcomes.flatMap((outcome) => caseLines(outcome, log, operation)), ...gaps.map((gap) => dim(`  · ${gap}`))];
}

export const failed = (ran: Ran[]): Outcome[] => ran.flatMap((one) => one.outcomes).filter((outcome) => outcome.findings.length > 0);

/** Whether a scenario fails: it could not start, or a step of it does not pass. */
export const failedScenario = (one: ScenarioOutcome): boolean => one.findings.length > 0 || one.steps.some((step) => step.findings.length > 0);

/** A step, as it ran: who called what, how long what it says holds eventually took, and what did not hold. One that was not reached says so. */
function stepLines({ step, ran, findings, ms, waited, wire }: StepOutcome, log: Level): string[] {
  const what = `${step.description}${dim(`  — ${step.kase.given.actor} · ${step.call}${step.kase.for ? `, refused for "${step.kase.for}"` : ''}${step.triggered ? ', triggered' : ''}`)}`;
  if (!ran) return log === 'warn' ? [] : [dim(`  · step: ${step.description}  (not run)`)];
  const later = waited === undefined ? '' : dim(`  eventually, after ${took(waited)}`);
  if (findings.length) return [`  ${red('✗')} step: ${what}${slow(ms)}`, ...findings.map((finding) => `      ${red(finding)}`), ...wireLines(wire, log)];
  return log === 'warn' ? [] : [`  ${green('✓')} step: ${what}${later}${slow(ms)}`, ...wireLines(wire, log)];
}

/** One scenario, as it ran: where it starts, then its steps. Asked for what fails only, one that passes is not told. */
export function scenarioLines(one: ScenarioOutcome, log: Level = 'info'): string[] {
  if (log === 'warn' && !failedScenario(one)) return [];
  const { scenario } = one;
  return ['', `${scenario.name} ${dim(`— a scenario · from ${scenario.given} · ${scenario.file}`)}`, ...wireLines(one.wire, log), ...one.findings.map((finding) => `  ${red('✗')} ${red(finding)}`), ...one.steps.flatMap((step) => stepLines(step, log))];
}

/** The scenarios of a run in a line: how many, and what became of their steps. */
function scenariosLine(scenarios: ScenarioOutcome[]): string {
  const steps = scenarios.flatMap((one) => one.steps);
  const lost = scenarios.filter(failedScenario).length;
  const unrun = steps.filter((step) => !step.ran).length;
  const fell = steps.filter((step) => step.ran && step.findings.length).length;
  const seconds = Math.round(scenarios.reduce((sum, one) => sum + one.ms, 0) / 1000);
  return `${scenarios.length} scenarios: ${scenarios.length - lost} pass${lost ? red(`, ${lost} fail`) : ''}; ${steps.length} steps, ${steps.filter((step) => step.ran && !step.findings.length).length} pass${fell ? `, ${fell} fail` : ''}${unrun ? `, ${unrun} not run` : ''}, in ${seconds} s`;
}

/** The run in its last lines: the cases, the clauses and the gaps of the operations that ran, then the scenarios. */
export function summaryLines(ran: Ran[], scenarios: ScenarioOutcome[] = []): string[] {
  return ['', ...(ran.length || !scenarios.length ? casesLines(ran) : []), ...(scenarios.length ? [scenariosLine(scenarios)] : [])];
}

function casesLines(ran: Ran[]): string[] {
  const outcomes = ran.flatMap((one) => one.outcomes);
  const observing = ran.filter((one) => one.operation.observes).length;
  const clauses = ran.flatMap((one) => one.operation.clauses);
  const checked = clauses.filter((clause) => clause.formaldef).length;
  const complete = clauses.filter((clause) => clause.mark === 'complete');
  const left = complete.filter((clause) => !clause.formaldef).length;
  const only = complete.length - left ? ` (${complete.length - left} of them in the complete run only)` : '';
  const lost = failed(ran).length;
  const seconds = Math.round(outcomes.reduce((sum, outcome) => sum + outcome.ms, 0) / 1000);
  return [
    `${ran.length - observing} operations, ${observing} observations, ${outcomes.length} cases: ${outcomes.length - lost} pass${lost ? red(`, ${lost} fail`) : ''}, in ${seconds} s`,
    `${clauses.length} clauses: ${checked} checked${only}, ${left ? `${left} checked in the complete run only, ` : ''}${clauses.length - checked - left} told and not checked`,
    `${ran.reduce((sum, one) => sum + one.gaps.length, 0)} gaps: an operation that does not say its transition, a ReqPre no counterexample violates, an operation no example shows`,
  ];
}
