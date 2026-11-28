// The wiki of a suite and of its last run, as data: the citizens each page shows, before it is
// written. Pure: a suite, and the report of a run when there is one, are given; nothing is read.
//
// A case of the specification is joined to the case the run reported for it, by its kind, its
// "when" and whether a condition gave it. A case the run did not reach is not run, and says so.
import { addressOf } from '../addresses.ts';
import { casesOf, gapsOf } from '../planning.ts';
import type { Report, ReportCase } from '../report-file.ts';
import { named, sameSentence } from '../suite.ts';
import type { Agent, Area, Background, Case, Citizen, Condition, Definition, DomainObject, Operation, Relation, StateVariable, Suite, System, Type, Model } from '../suite.ts';
import { definitionsUsed } from '../naming.ts';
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
}

/** An area, and the citizens that are at home in it. */
export interface AreaView extends Area {
  operations: OperationView[];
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
  /** The objects of the domain, each with what follows of it. */
  objects: ObjectView[];
  /** What each type is to the system: the shape of an object, what an operation exchanges, or other data. */
  typeKinds: Map<string, TypeKind>;
  problems: string[];
  areas: AreaView[];
  operations: OperationView[];
  agents: Agent[];
  actors: ActorView[];
  backgrounds: Background[];
  state: StateVariable[];
  relations: Relation[];
  /** The types of every area, in the order they are read: one is declared before it is used. */
  types: Type[];
  /** What the world holds, by name: never its values, which can be tokens. */
  worldKeys: string[];
  /** What a name in a formaldef leads to: the anchors of the citizens, by name. */
  refs: Refs;
  run: RunView | null;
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
  return { ...operation, cases: views, gaps: gapsOf(operation, cases), result: resultOf(matched) };
}

function runOf(report: Report, operations: OperationView[]): RunView {
  const cases = operations.flatMap((one) => one.cases);
  const ran = cases.filter((one) => one.result !== 'notrun');
  return { when: report.when, narrowed: report.narrowed, fast: report.fast, stopped: report.stopped, ran: ran.length, failed: ran.filter((one) => one.result === 'failed').length, notRun: cases.length - ran.length };
}

/** The areas the suite describes, then those it only has: each with what is at home in it. */
function areasOf(suite: Suite, operations: OperationView[]): AreaView[] {
  const { model } = suite;
  const homes = [...operations, ...model.definitions, ...model.conditions, ...model.types].map((one) => one.area);
  const names = [...new Set([...model.areas.map((one) => one.name), ...homes])];
  const of = <T extends { area: string }>(all: T[], area: string): T[] => all.filter((one) => one.area === area);
  return names.map((name) => ({
    name,
    description: named(model.areas, name)?.description ?? '',
    source: named(model.areas, name)?.source,
    operations: of(operations, name),
    predicates: of(model.definitions, name).filter((one) => one.kind === 'predicate'),
    functions: of(model.definitions, name).filter((one) => one.kind === 'function'),
    conditions: of(model.conditions, name),
    types: of(model.types, name),
  }));
}

/**
 * An object of the domain, with what follows of it: the states that observe it, the words that
 * read it, the operations whose transition is about it, and those that say something else of it.
 * None of it is written: it is read in the formaldefs, through the words they use.
 */
export interface ObjectView extends DomainObject {
  observedBy: StateVariable[];
  words: Definition[];
  transitions: OperationView[];
  saidIn: OperationView[];
}

/** What a type is to the system: the shape of an object or a list of one, what an operation exchanges, or other data. */
export type TypeKind = 'object' | 'message' | 'data';

/** The type a list type lists, `Expense` of `Expenses = [Expense]`; the type itself otherwise. */
const listed = (types: Type[], name: string): string => /^\[\s*(\w+)\s*\]$/.exec(types.find((one) => one.name === name)?.formaldef.trim() ?? '')?.[1] ?? name;

function typeKindsOf(model: Model, operations: Operation[]): Map<string, TypeKind> {
  const objects = new Set(model.objects.flatMap((one) => (one.type ? [one.type] : [])));
  const exchanged = new Set(operations.flatMap((one) => [one.input, one.output]).filter((one): one is string => Boolean(one)));
  return new Map(model.types.map((one) => [one.name, objects.has(listed(model.types, one.name)) ? 'object' : exchanged.has(one.name) ? 'message' : 'data']));
}

/** The states a formaldef reads: those it names, and those the predicates and the functions it names read in turn. */
function statesRead(text: string, model: Model): Set<string> {
  let used: Definition[] = [];
  try {
    used = definitionsUsed(text, model.definitions);
  } catch {
    // A word said in terms of itself is told where the suite is read: here, it reads what it names.
  }
  const words = new Set([text, ...used.map((one) => one.formaldef)].flatMap((source) => source.replace(/'(?:[^'\\]|\\.)*'/g, "''").match(/[A-Za-z_]\w*/g) ?? []));
  return new Set(model.state.map((one) => one.name).filter((name) => words.has(name)));
}

function objectView(object: DomainObject, model: Model, operations: OperationView[]): ObjectView {
  const observedBy = object.type ? model.state.filter((one) => one.type && listed(model.types, one.type) === object.type) : [];
  const observing = new Set(observedBy.map((one) => one.name));
  const reads = (text: string | undefined): boolean => Boolean(text) && [...statesRead(text ?? '', model)].some((name) => observing.has(name));
  const transitions = operations.filter((one) => one.clauses.some((clause) => (clause.kind === 'DomPre' || clause.kind === 'DomPost') && reads(clause.formaldef)));
  const saidIn = operations.filter((one) => !transitions.includes(one) && [...one.clauses, ...one.cases.flatMap((kase) => kase.and)].some((clause) => reads(clause.formaldef)));
  return { ...object, observedBy, words: model.definitions.filter((one) => reads(one.formaldef)), transitions, saidIn };
}

/** The wiki of a suite, and of its last run when there is one. */
export function wikiOf(suite: Suite, report: Report | null): Wiki {
  const { model } = suite;
  const operations = suite.operations.map((operation) => operationView(operation, suite, report)).sort((a, b) => a.area.localeCompare(b.area) || a.name.localeCompare(b.name));
  return {
    system: model.system,
    descriptions: model.descriptions,
    objects: model.objects.map((one) => objectView(one, model, operations)),
    typeKinds: typeKindsOf(model, suite.operations),
    problems: suite.problems,
    areas: areasOf(suite, operations),
    operations,
    agents: model.agents,
    actors: model.actors.map(({ name, description, source, is, with: held }) => ({ name, description, source, is, signsIn: held !== null })),
    backgrounds: model.backgrounds,
    state: model.state,
    relations: model.relations,
    types: model.types,
    worldKeys: Object.keys(model.world),
    refs: refsOf(model),
    run: report ? runOf(report, operations) : null,
  };
}

/** The counterexamples that violate a precondition: those that are "for" its sentence. */
export const violating = (operation: OperationView, sentence: string): CaseView[] => operation.cases.filter((kase) => kase.kind === 'counterexample' && sameSentence(kase.for ?? '', sentence));
