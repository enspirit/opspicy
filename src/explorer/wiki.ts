// The wiki of a suite and of its last run, as data: the citizens each page shows, before it is
// written. Pure: a suite, and the report of a run when there is one, are given; nothing is read.
//
// A case of the specification is joined to the case the run reported for it, by its kind, its
// "when" and whether a condition gave it. A case the run did not reach is not run, and says so.
import { addressOf } from '../addresses.ts';
import { casesOf, gapsOf } from '../planning.ts';
import type { Report, ReportCase, ReportScenario } from '../report-file.ts';
import { named, sameSentence } from '../suite.ts';
import type { Agent, Module, Background, Case, Citizen, Condition, Definition, Operation, Scenario, StateVariable, Step, Suite, System, Type, Model } from '../suite.ts';
import { dependenciesOf } from './depending.ts';
import type { Dependencies } from './depending.ts';
import { refsOf } from './elo.ts';
import type { Refs } from './elo.ts';

export type Result = 'passed' | 'failed' | 'notrun';

/** A case, and what the last run decided of it. */
export interface CaseView extends Case {
  result: Result;
  findings: string[];
  ms?: number;
}

/** An operation, with the cases that are run for it, those its conditions give it too. */
export interface OperationView extends Omit<Operation, 'cases'> {
  cases: CaseView[];
  gaps: string[];
  result: Result;
  /** The scenarios that call it, by their name. */
  calledIn: string[];
}

/** A step of a scenario, and what the last run decided of it. */
export interface StepView extends Step {
  result: Result;
  findings: string[];
  ms?: number;
}

/** A scenario, with what the last run decided of it: what kept it from starting, when something did, and of each of its steps. */
export interface ScenarioView extends Omit<Scenario, 'steps'> {
  steps: StepView[];
  result: Result;
  findings: string[];
}

/** A module, and the citizens that are at home in it. */
export interface ModuleView extends Module {
  operations: OperationView[];
  state: StateVariable[];
  predicates: Definition[];
  functions: Definition[];
  conditions: Condition[];
  types: Type[];
}

/** An actor, as the wiki shows them: never what they sign in with. */
export interface ActorView extends Citizen {
  is: string;
  signsIn: boolean;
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
  /** What the specified system is called. */
  system: System;
  /** What each file at the root says of its section, in Markdown. */
  descriptions: Model['descriptions'];
  problems: string[];
  modules: ModuleView[];
  operations: OperationView[];
  /** The scenarios, in the order of their files. */
  scenarios: ScenarioView[];
  agents: Agent[];
  actors: ActorView[];
  backgrounds: Background[];
  state: StateVariable[];
  /** The types of every module, in the order they are read: one is declared before it is used. */
  types: Type[];
  /** What the world holds, by name: never its values, which can be tokens. */
  worldKeys: string[];
  /** What a name in a formaldef leads to: the anchors of the citizens, by name. */
  refs: Refs;
  run: RunView | null;
  /** What each type is to the system, as what is written says: what a state tells, what an operation exchanges, or other data. */
  typeKinds: Map<string, TypeKind>;
  /** What each module depends on, of the others: the names it says, the conditions, the types, and the states it reads. */
  dependencies: Dependencies;
}

/** A name, made safe for an anchor, as the suite is read to have no two at one (addresses.ts); and the anchor of a citizen of a kind: `predicate-seesBoard`. */
export const slug = addressOf;
export const idOf = (kind: string, name: string): string => `${kind}-${slug(name)}`;

/** Each case of the specification, with the one the run reported for it: first unused, of the same kind, sentence and origin. */
function joined(cases: Case[], reported: ReportCase[]): (ReportCase | undefined)[] {
  const left = [...reported];
  return cases.map((kase) => {
    const at = left.findIndex((one) => one.kind === kase.kind && one.when === kase.description && one.generated === kase.generated);
    return at < 0 ? undefined : left.splice(at, 1)[0];
  });
}

const resultOf = (ran: (ReportCase | undefined)[]): Result => {
  const done = ran.filter((one): one is ReportCase => one !== undefined);
  if (!done.length) return 'notrun';
  return done.some((one) => one.findings.length > 0) ? 'failed' : 'passed';
};

function operationView(operation: Operation, suite: Suite, report: Report | null): OperationView {
  const reported = report?.operations.find((one) => one.file === operation.file)?.cases ?? [];
  const cases = casesOf(operation, suite.model);
  const matched = joined(cases, reported);
  const views = cases.map((kase, at) => ({ ...kase, result: resultOf([matched[at]]), findings: matched[at]?.findings ?? [], ms: matched[at]?.ms }));
  const calledIn = suite.scenarios.filter((one) => one.steps.some((step) => step.call === operation.name)).map((one) => one.name);
  return { ...operation, cases: views, gaps: gapsOf(operation, cases), result: resultOf(matched), calledIn };
}

/**
 * A scenario, with what the run reported of it: joined by its file, and its steps by their place,
 * where the step there says the same sentence. A scenario rewritten since the run is not run.
 */
function scenarioView(scenario: Scenario, reported: ReportScenario | undefined): ScenarioView {
  const same = reported?.steps.length === scenario.steps.length && scenario.steps.every((step, at) => reported.steps[at]?.when === step.description && reported.steps[at]?.call === step.call) ? reported : undefined;
  const steps = scenario.steps.map((step, at): StepView => {
    const told = same?.steps[at];
    return { ...step, result: !told?.ran ? 'notrun' : told.findings.length ? 'failed' : 'passed', findings: told?.findings ?? [], ...(told?.ran ? { ms: told.ms } : {}) };
  });
  const result: Result = !same ? 'notrun' : same.findings.length || steps.some((step) => step.result === 'failed') ? 'failed' : 'passed';
  return { ...scenario, steps, result, findings: same?.findings ?? [] };
}

function runOf(report: Report, operations: OperationView[]): RunView {
  const cases = operations.flatMap((one) => one.cases);
  const ran = cases.filter((one) => one.result !== 'notrun');
  return { when: report.when, narrowed: report.narrowed, fast: report.fast, stopped: report.stopped, ran: ran.length, failed: ran.filter((one) => one.result === 'failed').length, notRun: cases.length - ran.length };
}

/** The modules the system lists, in its order, then those the suite only has: each with what is at home in it. */
function modulesOf(suite: Suite, operations: OperationView[]): ModuleView[] {
  const { model } = suite;
  const homes = [...model.state, ...operations, ...model.definitions, ...model.conditions, ...model.types].map((one) => one.module);
  const names = [...new Set([...model.modules.map((one) => one.name), ...homes])];
  const of = <T extends { module: string }>(all: T[], module: string): T[] => all.filter((one) => one.module === module);
  return names.map((name) => ({
    name,
    description: named(model.modules, name)?.description ?? '',
    source: named(model.modules, name)?.source,
    operations: of(operations, name),
    state: of(model.state, name),
    predicates: of(model.definitions, name).filter((one) => one.kind === 'predicate'),
    functions: of(model.definitions, name).filter((one) => one.kind === 'function'),
    conditions: of(model.conditions, name),
    types: of(model.types, name),
  }));
}

/** What a type is to the system: what a state tells, or an item of it; what an operation exchanges; or other data. */
export type TypeKind = 'state' | 'message' | 'data';

/**
 * The kind of each type, from what is written and nothing else: a type a `state.yml` says a state
 * tells, or the items of one that is a list (`Expense` of `Expenses = [Expense]`), is a state
 * type; a type an operation names as its input or its output, and no state tells, is a message.
 */
function typeKindsOf(model: Model, operations: Operation[]): Map<string, TypeKind> {
  const itemOf = (name: string): string | undefined => /^\[\s*(\w+)\s*\]$/.exec(model.types.find((one) => one.name === name)?.formaldef.trim() ?? '')?.[1];
  const told = new Set(model.state.flatMap((one) => [one.web?.type, one.web?.one?.type]).flatMap((type) => (type ? [type, itemOf(type) ?? type] : [])));
  const exchanged = new Set(operations.flatMap((one) => [one.input, one.output]).filter((one): one is string => Boolean(one)));
  return new Map(model.types.map((one) => [one.name, told.has(one.name) ? 'state' : exchanged.has(one.name) ? 'message' : 'data']));
}

/** The wiki of a suite, and of its last run when there is one. */
export function wikiOf(suite: Suite, report: Report | null): Wiki {
  const { model } = suite;
  const listed = model.modules.map((one) => one.name);
  /** Where a module stands: as the system lists it, and after those it lists when it does not. */
  const at = (module: string): number => (listed.includes(module) ? listed.indexOf(module) : listed.length);
  const operations = suite.operations.map((operation) => operationView(operation, suite, report)).sort((a, b) => at(a.module) - at(b.module) || a.module.localeCompare(b.module) || a.name.localeCompare(b.name));
  const refs = refsOf(model);
  return {
    system: model.system,
    descriptions: model.descriptions,
    problems: suite.problems,
    modules: modulesOf(suite, operations),
    operations,
    scenarios: suite.scenarios.map((one) => scenarioView(one, report?.scenarios.find((told) => told.file === one.file))),
    agents: model.agents,
    actors: model.actors.map(({ name, description, source, is, with: held }) => ({ name, description, source, is, signsIn: held !== null })),
    backgrounds: model.backgrounds,
    state: model.state,
    types: model.types,
    worldKeys: Object.keys(model.world),
    refs,
    run: report ? runOf(report, operations) : null,
    typeKinds: typeKindsOf(model, suite.operations),
    dependencies: dependenciesOf(model, suite.operations, refs),
  };
}

/** The counterexamples that violate a precondition: those that are "for" its sentence. */
export const violating = (operation: OperationView, sentence: string): CaseView[] => operation.cases.filter((kase) => kase.kind === 'counterexample' && sameSentence(kase.for ?? '', sentence));
