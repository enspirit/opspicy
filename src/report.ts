// What a run is told as: each operation with its clauses, what checks them, and its cases.
// Pure: lines of text.
import type { Exchange, Outcome } from './running.ts';
import type { Asked } from './selecting.ts';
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

/** What was sent or answered, laid out to be read; nothing for nothing. */
const laid = (value: unknown): string[] => (value === undefined || value === null ? [] : (typeof value === 'string' ? value : JSON.stringify(value, null, 2)).split('\n').map((line) => `          ${line}`));

/** The call of the case: what it sent, and what it was answered. */
const called = (one: Exchange): string[] => [`      → ${one.method} ${one.path}${dim(`  as ${one.who}`)}`, ...laid(one.sent), `      ← ${one.status}`, ...laid(one.body)];

/** A call around it, in a line: who observed what. What is sent and answered to sign in is not shown. */
const around = (one: Exchange): string => dim(`      · ${one.who} ${one.doing}: ${one.method} ${one.path} ← ${one.status}${one.doing === 'signs in' ? '' : ` ${JSON.stringify(one.body)}`}`);

/** What went over the wire for a case, as much as was asked: its own call, or every call around it too. */
export function wireLines(wire: Exchange[], log: Level): string[] {
  if (log !== 'debug' && log !== 'trace') return [];
  return wire.filter((one) => log === 'trace' || one.doing === 'calls').flatMap((one) => (one.doing === 'calls' ? called(one) : [around(one)]));
}

function caseLines({ kase, findings, ms, wire }: Outcome, log: Level): string[] {
  const what = `${kase.description}${kase.for ? dim(`  — for "${kase.for}"`) : ''}${kase.generated ? dim('  [from a condition]') : ''}${slow(ms)}`;
  const told = findings.length ? [`  ${red('✗')} ${kase.kind}: ${what}`, ...findings.map((finding) => `      ${red(finding)}`)] : [`  ${green('✓')} ${kase.kind}: ${what}`];
  return [...told, ...wireLines(wire, log)];
}

const header = (operation: Operation): string => `${operation.name} ${dim(`— ${operation.agent} · ${operation.entry.method} ${operation.entry.path} · ${operation.file}`)}`;

/** One operation, as it ran. Asked for what fails only, one that passes is not told, and of another only the cases that fail. */
export function operationLines({ operation, outcomes, gaps }: Ran, log: Level = 'info'): string[] {
  const lost = outcomes.filter((outcome) => outcome.findings.length > 0);
  if (log === 'warn') return lost.length ? ['', header(operation), ...lost.flatMap((outcome) => caseLines(outcome, log))] : [];
  return ['', header(operation), ...operation.clauses.map(clauseLine), ...outcomes.flatMap((outcome) => caseLines(outcome, log)), ...gaps.map((gap) => dim(`  · ${gap}`))];
}

export const failed = (ran: Ran[]): Outcome[] => ran.flatMap((one) => one.outcomes).filter((outcome) => outcome.findings.length > 0);

/** The run in three lines: the cases, the clauses, the gaps. */
export function summaryLines(ran: Ran[]): string[] {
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
    '',
    `${ran.length - observing} operations, ${observing} observations, ${outcomes.length} cases: ${outcomes.length - lost} pass${lost ? red(`, ${lost} fail`) : ''}, in ${seconds} s`,
    `${clauses.length} clauses: ${checked} checked${only}, ${left ? `${left} checked in the complete run only, ` : ''}${clauses.length - checked - left} told and not checked`,
    `${ran.reduce((sum, one) => sum + one.gaps.length, 0)} gaps: a precondition no counterexample violates, an operation no example shows`,
  ];
}
