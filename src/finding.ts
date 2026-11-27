// What a case shows that does not hold, as it is told. Pure.
//
// A finding is in two parts. What it says is in the suite's own words: the clause that does not
// hold, the status that was said. What was seen is what made it so: what was answered, a value,
// a message. The first is the suite's to keep; the second went over the wire, and is told to who
// runs the case and kept nowhere (report-file.ts).

export interface Finding {
  says: string;
  /** What was seen of the system that made it so: not kept. */
  saw?: string;
}

/** A finding as who runs the case is told it: whole. */
export const whole = (finding: Finding): string => (finding.saw === undefined ? finding.says : `${finding.says}: ${finding.saw}`);

/**
 * What keeps a case from running, in the runner's own words: a sentence that holds nothing of
 * what was answered, and so is kept as it is. What anything else throws (the configuration, the
 * network, Elo) is what was seen.
 */
export class Unrunnable extends Error {}

/** A case that could not be run, as a finding: told in other words than a failure of the system. */
export const unrun = (error: unknown): Finding =>
  error instanceof Unrunnable ? { says: `the case could not be run: ${error.message}` } : { says: 'the case could not be run', saw: error instanceof Error ? error.message : String(error) };
