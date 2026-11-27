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

/** A report as it was written, or nothing when the text is not one. Read, never trusted: what it lacks is told by the explorer. */
export function parseReport(text: string): Report | null {
  try {
    const value = JSON.parse(text) as Partial<Report> | null;
    if (!value || value.format !== FORMAT || !Array.isArray(value.operations)) return null;
    return value as Report;
  } catch {
    return null;
  }
}
