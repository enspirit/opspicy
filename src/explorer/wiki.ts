// The wiki of a suite and of its last run, as data: what each page says, before it is written.
// Pure: a suite, and the report of a run when there is one, are given; nothing is read here.
//
// A case of the specification is joined to the case the run reported for it, by its kind, its
// "when" and whether a condition gave it. A case the run did not reach is not run, and says so.
import { casesOf, gapsOf } from '../planning.ts';
import type { Report, ReportCase } from '../report-file.ts';
import { sameSentence } from '../suite.ts';
import type { Case, Clause, ClauseKind, Condition, Definition, Operation, Suite, Then } from '../suite.ts';

export type Result = 'passed' | 'failed' | 'notrun';

/** A sentence, and how it is checked: `checked` by its meaning, `complete` only in the complete run, `told` with no meaning. */
export interface ClauseView {
  kind: ClauseKind;
  says: string;
  means?: string;
  how: 'checked' | 'complete' | 'told';
}

export interface CaseView {
  kind: Case['kind'];
  when: string;
  for?: string;
  generated: boolean;
  given: { seed: string; actor: string };
  /** The data sent, or the Elo expression that gives it (a text). */
  input: unknown;
  then: Then;
  and: ClauseView[];
  result: Result;
  findings: string[];
  ms?: number;
}

/** A type of the suite: its name, and its declaration in the suite's types, as written, with the comment above it. */
export interface TypeView {
  name: string;
  declaration?: string;
}

export interface OperationView {
  /** Its name, made safe for an anchor. */
  id: string;
  name: string;
  file: string;
  area: string;
  agent: string;
  observes: boolean;
  entry: string;
  description?: string;
  input?: TypeView;
  output?: TypeView;
  clauses: ClauseView[];
  cases: CaseView[];
  gaps: string[];
  result: Result;
}

export interface AreaView {
  id: string;
  title: string;
  operations: OperationView[];
  /** What the area says, in its `predicates.yml` and `functions.yml`: kept apart, as the files keep them. */
  predicates: Definition[];
  functions: Definition[];
  /** What the area says in its `conditions.yml`. */
  conditions: Condition[];
}

export interface RunView {
  when: string;
  narrowed: string[];
  fast: boolean;
  stopped: boolean;
  /** Cases the run reached, and of them the failing ones; the others of the specification were not run. */
  ran: number;
  failed: number;
  notRun: number;
}

export interface Wiki {
  problems: string[];
  areas: AreaView[];
  operations: OperationView[];
  predicates: Definition[];
  functions: Definition[];
  conditions: Condition[];
  state: { name: string; route: string; type?: string }[];
  relations: { name: string; table: string; key: string[]; attributes: string[] }[];
  /** Who calls, by name: never what they sign in with. */
  actors: string[];
  /** What the world holds, by name: never its values, which can be tokens. */
  worldKeys: string[];
  types: string;
  run: RunView | null;
}

export const idOf = (name: string): string => name.replace(/[^A-Za-z0-9_-]/g, '-');
const areaOf = (file: string): string => file.split('/')[0] ?? file;

const clauseView = (clause: Clause): ClauseView => ({
  kind: clause.kind,
  says: clause.says,
  means: clause.means,
  how: !clause.means ? 'told' : clause.mark === 'complete' ? 'complete' : 'checked',
});

/** Each case of the specification, with the one the run reported for it: first unused, of the same kind, sentence and origin. */
function joined(cases: Case[], reported: ReportCase[]): (ReportCase | undefined)[] {
  const left = [...reported];
  return cases.map((kase) => {
    const at = left.findIndex((one) => one.kind === kase.kind && one.when === kase.when && one.generated === kase.generated);
    return at < 0 ? undefined : left.splice(at, 1)[0];
  });
}

const resultOf = (ran: (ReportCase | undefined)[]): Result => {
  const done = ran.filter((one): one is ReportCase => one !== undefined);
  if (!done.length) return 'notrun';
  return done.some((one) => one.findings.length > 0) ? 'failed' : 'passed';
};

function caseView(kase: Case, reported: ReportCase | undefined): CaseView {
  return {
    kind: kase.kind,
    when: kase.when,
    for: kase.for,
    generated: kase.generated,
    given: kase.given,
    input: kase.input,
    then: kase.then,
    and: kase.and.map(clauseView),
    result: reported ? resultOf([reported]) : 'notrun',
    findings: reported?.findings ?? [],
    ms: reported?.ms,
  };
}

function operationView(operation: Operation, suite: Suite, report: Report | null): OperationView {
  const reported = report?.operations.find((one) => one.file === operation.file)?.cases ?? [];
  const cases = casesOf(operation, suite.model);
  const matched = joined(cases, reported);
  const views = cases.map((kase, at) => caseView(kase, matched[at]));
  return {
    id: idOf(operation.name),
    name: operation.name,
    file: operation.file,
    area: areaOf(operation.file),
    agent: operation.agent,
    observes: operation.observes,
    entry: `${operation.entry.method} ${operation.entry.path}`,
    description: operation.description,
    input: operation.input ? typeOf(operation.input, suite.types) : undefined,
    output: operation.output ? typeOf(operation.output, suite.types) : undefined,
    clauses: operation.clauses.map(clauseView),
    cases: views,
    gaps: gapsOf(operation, cases),
    result: resultOf(matched),
  };
}

/** The declaration of a type, from the line it starts at up to the next declaration or comment, with the comments written just above. Pure: the text of `types.elo` is given. */
export function declarationOf(types: string, name: string): string | undefined {
  const lines = types.split('\n');
  const at = lines.findIndex((line) => line.startsWith(`${name} `) || line.startsWith(`${name}=`));
  if (at < 0) return undefined;
  let first = at;
  while (first > 0 && lines[first - 1]!.startsWith('#')) first--;
  let last = at + 1;
  while (last < lines.length && !/^[A-Za-z_]\w*\s*=/.test(lines[last]!) && !lines[last]!.startsWith('#')) last++;
  return lines.slice(first, last).join('\n').trimEnd();
}

const typeOf = (name: string, types: string): TypeView => ({ name, declaration: declarationOf(types, name) });

const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function runOf(report: Report, operations: OperationView[]): RunView {
  const cases = operations.flatMap((one) => one.cases);
  const ran = cases.filter((one) => one.result !== 'notrun');
  return {
    when: report.when,
    narrowed: report.narrowed,
    fast: report.fast,
    stopped: report.stopped,
    ran: ran.length,
    failed: ran.filter((one) => one.result === 'failed').length,
    notRun: cases.length - ran.length,
  };
}

/** The wiki of a suite, and of its last run when there is one. */
export function wikiOf(suite: Suite, report: Report | null): Wiki {
  const operations = suite.operations
    .map((operation) => operationView(operation, suite, report))
    .sort((a, b) => a.area.localeCompare(b.area) || a.name.localeCompare(b.name));
  const areaIds = [...new Set([...operations.map((one) => one.area), ...suite.model.definitions.map((one) => one.area ?? '_shared'), ...suite.model.conditions.map((one) => one.area ?? '_shared')])].filter((id) => id !== '_shared').sort();
  const definitionsOf = (id: string, kind: Definition['kind']): Definition[] => suite.model.definitions.filter((one) => one.area === id && one.kind === kind);
  const { model } = suite;
  return {
    problems: suite.problems,
    areas: areaIds.map((id) => ({ id, title: capitalised(id), operations: operations.filter((one) => one.area === id), predicates: definitionsOf(id, 'predicate'), functions: definitionsOf(id, 'function'), conditions: suite.model.conditions.filter((one) => one.area === id) })),
    operations,
    predicates: model.definitions.filter((one) => one.kind === 'predicate'),
    functions: model.definitions.filter((one) => one.kind === 'function'),
    conditions: model.conditions,
    state: Object.entries(model.state).map(([name, path]) => ({ name, route: `GET ${path}`, type: model.told[name] })),
    relations: Object.entries(model.relations).map(([name, relation]) => ({ name, ...relation })),
    actors: Object.keys(model.actors),
    worldKeys: Object.keys(model.world),
    types: suite.types,
    run: report ? runOf(report, operations) : null,
  };
}

/** Whether a clause is one a counterexample violates: the sentence a counterexample is "for". */
export const violatedBy = (operation: OperationView, clause: ClauseView): CaseView[] =>
  operation.cases.filter((kase) => kase.kind === 'counterexample' && sameSentence(kase.for ?? '', clause.says));
