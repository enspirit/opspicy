// What a run leaves behind, as data: a JSON file the explorer reads, beside the console. Pure.
//
// It keeps what the run decided: for each operation that ran, its file and each case with what
// did not hold, and how long it took; and what its specification leaves unsaid, its gaps, which
// is all there is to keep of an operation that has no case.
//
// It keeps nothing that went over the wire: a sign-in is sent with a password, and a case's
// answer is not the suite's to keep. So a finding is kept in what the suite says of it, and not
// in what was seen of the system that made it so (finding.ts).
import type { Ran } from './report.ts';

export const FORMAT = 'opspicy-report/1';

export interface ReportCase {
  kind: 'example' | 'counterexample';
  when: string;
  /** The precondition a counterexample is for, as the operation says it. */
  for?: string;
  generated: boolean;
  /** What did not hold, in the suite's own words: nothing when the case passes. */
  findings: string[];
  ms: number;
}

export interface ReportOperation {
  /** Its file in the specification: the key the explorer joins on. */
  file: string;
  name: string;
  /** The cases that were run: none, for an operation that has none. */
  cases: ReportCase[];
  /** What nothing checks: a precondition no counterexample violates, an operation no example shows. */
  gaps: string[];
}

export interface Report {
  format: typeof FORMAT;
  /** When the run was made, as an ISO time. */
  when: string;
  /** What was asked of the run, when it was narrowed: the environment, as it was said. Empty for the whole suite. */
  narrowed: string[];
  fast: boolean;
  stopped: boolean;
  operations: ReportOperation[];
}

export interface RunFacts {
  when: string;
  narrowed: string[];
  fast: boolean;
  stopped: boolean;
}

/** What the run did, as a report. */
export function reportOf(ran: Ran[], facts: RunFacts): Report {
  return {
    format: FORMAT,
    ...facts,
    operations: ran.map(({ operation, outcomes, gaps }) => ({
      file: operation.file,
      name: operation.name,
      cases: outcomes.map(({ kase, kept: findings, ms }) => ({
        kind: kase.kind,
        when: kase.description,
        ...(kase.for ? { for: kase.for } : {}),
        generated: kase.generated,
        findings,
        ms,
      })),
      gaps,
    })),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const areTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

const isCase = (one: unknown): boolean =>
  isRecord(one) && (one.kind === 'example' || one.kind === 'counterexample') && isText(one.when) && (one.for === undefined || isText(one.for)) && typeof one.generated === 'boolean' && areTexts(one.findings) && typeof one.ms === 'number';

/** The gaps may be absent: a report written before they were kept says none. */
const isOperation = (one: unknown): boolean => isRecord(one) && isText(one.file) && isText(one.name) && Array.isArray(one.cases) && one.cases.every(isCase) && (one.gaps === undefined || areTexts(one.gaps));

const isReport = (value: unknown): value is Report =>
  isRecord(value) && value.format === FORMAT && isText(value.when) && areTexts(value.narrowed) && typeof value.fast === 'boolean' && typeof value.stopped === 'boolean' && Array.isArray(value.operations) && value.operations.every(isOperation);

/**
 * A report as it was written, or nothing when the text is not one. Read, never trusted: it is a
 * file somebody else may have written, and one that lacks a field or has one of another shape is
 * not a report, rather than one that fails whoever reads it further on.
 */
export function parseReport(text: string): Report | null {
  try {
    const value: unknown = JSON.parse(text);
    return isReport(value) ? { ...value, operations: value.operations.map((one) => ({ ...one, gaps: one.gaps ?? [] })) } : null;
  } catch {
    return null;
  }
}
