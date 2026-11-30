// What a run decided, as its page is told it: the result in a word, the call of the case and its
// answer, what did not hold, and the whole log. Pure: the outcome of a case is given, and nothing
// of what the world keeps to itself comes out (masking.ts).
import { operationLines } from '../report.ts';
import type { Exchange, Outcome } from '../running.ts';
import type { Clause, Operation } from '../suite.ts';
import { hidden, maskedWire } from './masking.ts';
import type { Secrets } from './masking.ts';
import { idOf } from './wiki.ts';

export type Mode = 'fast' | 'complete';

/** What a page is told of a run. */
export interface Ran {
  result: 'passed' | 'failed' | 'error';
  mode: Mode;
  seconds: number;
  /** The Background whose seed was installed. */
  background: string;
  request: { actor: string; method: string; path: string; sent?: unknown } | null;
  answer: { status: number; body: unknown } | null;
  failed: { ref?: string; says: string }[];
  log: string[];
}

/** What a page is told of one case among many that are run: which it is, its result, its time and what did not hold. Its call, its answer and its log are told when it is run alone. */
export interface RanAmong {
  /** The anchor of the case, and the name of its operation. */
  ref: string;
  operation: string;
  result: Ran['result'];
  seconds: number;
  failed: Ran['failed'];
}

/** A line of the log as a page reads it: without what colours it on a terminal. */
const plain = (line: string): string => line.replace(/\u001b\[\d+m/g, '');

/** What did not hold, each with the anchor of the clause it is said of, when it is said of one: a clause of the operation, or what the example alone also shows. */
function failures(clauses: Clause[], findings: string[]): Ran['failed'] {
  return findings.map((says) => {
    const clause = clauses.find((one) => says.startsWith(`${one.kind} "${one.description}"`));
    return clause ? { ref: idOf('clause', clause.name), says } : { says };
  });
}

const resultOf = (findings: string[]): Ran['result'] => (!findings.length ? 'passed' : findings[0]?.startsWith('the case could not be run') ? 'error' : 'failed');

/**
 * What a run decided, as the page is told it: nothing in it says what the world keeps to itself.
 * What did not hold is told in the suite's own words, as a report keeps it (finding.ts): the
 * clause, the status that was said. What was seen of the system that made it so is in the log,
 * which is the runner's, line for line, beside what the system answered.
 */
export function ranOf(operation: Operation, outcome: Outcome, mode: Mode, secrets: Secrets): Ran {
  const [findings, kept] = [outcome.findings, outcome.kept].map((all) => all.map((one) => hidden(one, secrets))) as [string[], string[]];
  const told: Outcome = { ...outcome, findings, kept, wire: maskedWire(outcome.wire, secrets) };
  const call = told.wire.filter((one): one is Exchange => one.doing === 'calls').at(-1);
  const request = call ? { actor: call.who, method: call.method, path: call.path, ...(call.sent === undefined ? {} : { sent: call.sent }) } : null;
  const log = operationLines({ operation, outcomes: [told], gaps: [] }, 'trace').map((line) => hidden(plain(line), secrets)).filter((line, at) => at > 0 || line !== '');
  return { result: resultOf(kept), mode, seconds: outcome.ms / 1000, background: outcome.kase.given.seed, request, answer: call ? { status: call.status, body: call.body } : null, failed: failures([...operation.clauses, ...outcome.kase.and], kept), log };
}

/** What a run decided of one case among many, as the page is told it while the others run. */
export function amongOf(operation: Operation, outcome: Outcome, mode: Mode, secrets: Secrets): RanAmong {
  const { result, seconds, failed } = ranOf(operation, outcome, mode, secrets);
  return { ref: idOf('case', outcome.kase.name), operation: operation.name, result, seconds, failed };
}
