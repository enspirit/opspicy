// What a specification is made of, once read: its citizens. Each has a name and a description,
// and some a formal definition, its formaldef: what the suite speaks of (modules, agents, Backgrounds,
// actors, the state), its words (predicates, functions, conditions, types), its operations.

/**
 * What every citizen is. A sentence (a clause, a condition, a case) is its own description, and
 * is named after where it stands when its file gives it no name: `CreateBoard/ReqPre/2`.
 */
export interface Citizen {
  name: string;
  description: string;
  /** Its formal definition, for those that have one: an expression in Elo, a type, a route. */
  formaldef?: string;
  /** Where it is written: its file, from the specification, and its line: `boards/conditions.yml:12`. The file alone where no line is known. */
  source?: string;
}

/** A part of the system: a directory of the specification, with the state it keeps, what it says and its operations. `system.yml` lists them, in the order they are read. */
export type Module = Citizen;

/** Who performs operations. One may be another: an Administrator is a Member. */
export interface Agent extends Citizen {
  is?: string;
}

/** A state a case starts from, by the name of its seed. */
export type Background = Citizen;
/** What somebody signs in with: whatever the configuration of the suite knows how to use. */
export type Credentials = Record<string, unknown>;

/** Somebody of the Backgrounds, who calls: the agent they are, and what they sign in with, or nothing for somebody who is not signed in. */
export interface Actor extends Citizen {
  is: string;
  with: Credentials | null;
}

/** How the front door tells a state: the route that tells it whole, and the one that tells one of its items, when there is one. */
export interface ToldByWeb {
  /** The `GET` route that tells it whole, with nothing to fill in. */
  path: string;
  /** The type of what the route tells, when the suite says one. */
  type?: string;
  /** The member of what the route tells that is the state, when it is not the whole of it: `emails` of `-> EmailsOfBox.emails`. */
  member?: string[];
  /** The route that tells one item, by its key: `GET /api/boards/:id`, and the type of what it tells. */
  one?: { path: string; type?: string };
}

/** How the database shows a state: a table, the columns its rows are known by, in the order of the item's key, and those read of it. */
export interface ShownByDatabase {
  table: string;
  key: string[];
  attributes: string[];
  /** The attribute a column is, where the state calls it otherwise than the table does: `filter_json` is the `filter` of a board. */
  named?: Record<string, string>;
}

/**
 * A state variable: something the system keeps, whatever shows it. A collection says its item,
 * `board(id)`, and is then read whole (`boards`), an item at a time (`board(1)`), or an attribute
 * of one (`board(1).name`). It is observed by mechanisms: through the front door (`web`), and
 * behind it (`db`), which read the same state.
 */
export interface StateVariable extends Citizen {
  /** The module that keeps it: the one whose `state.yml` says it. */
  module: string;
  /** Its items, of a collection: the name one is read by, and what it is known by. */
  item?: { name: string; key: string[] };
  web?: ToldByWeb;
  db?: ShownByDatabase;
}

/** The mechanisms a state is observed by: the front door, and the database behind it. */
export type Mechanism = 'web' | 'db';

/** A type of what is exchanged, as a module declares it in Elo: the comment above it describes it, and what follows `=` defines it. */
export interface Type extends Citizen {
  formaldef: string;
  module: string;
}

/** The clauses of an operation: the four that can be checked, what triggers it, and what one example alone also shows. And, of a step of a scenario, what holds a moment after its call. */
export type ClauseKind = 'DomPre' | 'ReqPre' | 'DomPost' | 'ReqPost' | 'ReqTrig' | 'and' | 'eventually';

export const PRE: ClauseKind[] = ['DomPre', 'ReqPre'];
export const POST: ClauseKind[] = ['DomPost', 'ReqPost'];
/** The four that can be checked, then when an operation is performed without being asked: told, since one call shows nothing of it. */
export const KINDS: ClauseKind[] = [...PRE, ...POST];
export const TRIGGER: ClauseKind = 'ReqTrig';
/** The clauses an operation says, each under its key, in the order they are shown: what it is, then what the rules demand of it. */
export const SAID: ClauseKind[] = ['DomPre', 'DomPost', 'ReqPre', 'ReqPost', TRIGGER];

/** A sentence, and what decides it when something does: its formaldef, an expression in Elo, true or false of what was observed. */
export interface Clause extends Citizen {
  kind: ClauseKind;
  /** Where the formaldef was found: beside the sentence, in a condition several operations share, or nowhere. */
  from: 'here' | 'shared' | 'nowhere';
  /** `(x)` checked, `(+)` checked in the complete run only, `( )` told only: what the short form says of it, and it must be true. The long form says none, and it is what the sentence is. */
  mark?: Mark;
  /** Of what a journey says a step shows: the word its line starts with, `Then`, `And` or `But`. */
  word?: string;
}

export type Mark = 'checked' | 'complete' | 'told';
/** How a mark is written. */
export const MARKS: Record<string, Mark> = { x: 'checked', '+': 'complete', ' ': 'told' };

/** What is answered: a status, and for a refusal the code the interface translates. */
export interface Then {
  status: number;
  code?: string;
}

/** Where a case starts: the Background, by its name, and who calls. */
export interface Given {
  seed: string;
  actor: string;
}

/**
 * A change to an input that makes it miss its type, in one way: what is given at a place, or what
 * is left out of it. A counterexample made from the type says one (fuzzing.ts).
 */
export interface Mutation {
  /** Where in the input, by the names and the positions that lead there: none for the input whole. */
  path: (string | number)[];
  /** What is put there, in place of what there was or where there was nothing. */
  gives?: { value: unknown };
  /** Or: what is there is left out. */
  leaves?: 'out';
  /** The change in a few words: `.shared: a text for a Bool`. */
  says: string;
  /** The label of the constraint it breaks, when the type gives it one: the code it is refused with. */
  label?: string;
}

/** An example or a counterexample. Its description is its `when`. */
export interface Case extends Citizen {
  kind: 'example' | 'counterexample';
  /** The precondition a counterexample violates, as the operation says it. */
  for?: string;
  given: Given;
  /** Plain data, or an Elo expression (a text) over `_.before` and `_.world` that gives it. */
  input: unknown;
  then: Then;
  /** What this example alone also shows. */
  and: Clause[];
  /** Made by the suite: from a condition that says how it is violated, or from the type of the input. */
  generated: boolean;
  /** Of a counterexample made from the type of the input: how the input of its example is changed, once it is known, to miss the type. */
  mutation?: Mutation;
}

export interface Entry {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Under the front door, with `:name` where the input gives a part of it. */
  path: string;
}

export interface Operation extends Citizen {
  /** Its file, in the specification of the suite, and the module that holds it. */
  file: string;
  module: string;
  /** The agent that performs it, by name. */
  agent: string;
  /** It is an observation: it only reads, and so is checked to change nothing, whatever the method it is entered by. */
  observes: boolean;
  entry: Entry;
  /** The names of its types. */
  input?: string;
  output?: string;
  clauses: Clause[];
  cases: Case[];
}

/** A sentence many operations say in the same words, and what decides it. */
export interface Condition extends Citizen {
  formaldef: string;
  module: string;
  /** Who calls for it not to hold, and what is answered then: a counterexample for every operation that says it. */
  violated?: { actor: string; then: Then };
}

/** A predicate is true or false of the state: `seesBoard(id)`. A function gives something of it: `board(id)`. */
export type DefinitionKind = 'predicate' | 'function';

/**
 * A predicate or a function: a name for something computed from the state at one moment, said
 * once and read by name in every formaldef. With what it is given, `board(id)`, or with nothing,
 * `signedIn`. Its formaldef is an expression in Elo over the state, the predicates and the functions.
 */
export interface Definition extends Citizen {
  kind: DefinitionKind;
  parameters: string[];
  formaldef: string;
  module: string;
}

/** What the operations of a suite are said of, and what they are said with. */
/** The files at the root of a specification: each the home of one section of the explorer, which its `description` leads. */
export type Home = 'system' | 'agents' | 'world' | 'backgrounds';

/** What the specified system is called, from `system.yml`. What it is, is its description. */
export interface System {
  name?: string;
  source?: string;
}

export interface Model {
  /** What the specified system is called. */
  system: System;
  /** What each file at the root says of its section, in the words of the domain, in Markdown: what the system is, who uses it, what it keeps. */
  descriptions: Partial<Record<Home, string>>;
  /** The modules, in the order `system.yml` lists them: the order they are read in, and shown. */
  modules: Module[];
  agents: Agent[];
  backgrounds: Background[];
  /** Who may call. What each signs in with is `world.actors` in a formaldef. */
  actors: Actor[];
  /** What else the runner itself knows of the world: tokens told once, addresses. `world` in a formaldef. */
  world: Record<string, unknown>;
  /** The state variables, of every module: what the system keeps, each with the mechanisms that observe it. */
  state: StateVariable[];
  /** The predicates and the functions, of every module. */
  definitions: Definition[];
  conditions: Condition[];
  types: Type[];
}

/**
 * A step of a scenario: an operation called where the chain has arrived. It is a case, an example
 * or, when it says what it is `for`, a counterexample, whose Background is the scenario's and
 * whose state is the one the steps before it left.
 */
export interface Step extends Citizen {
  /** The word its line of the journey starts with: `When`, `And` or `But`. */
  word: string;
  /** The operation called, by its name. */
  call: string;
  /** The case it is: who calls, what is given, what is answered, and what it alone also shows. Its seed is the scenario's Background. */
  kase: Case;
  /** What triggers the operation called, in its words: checked of the state before the call. */
  triggered?: Clause;
  /** What holds a moment after the call: sentences of a state observed again and again, until they all hold of one observation. */
  eventually: Clause[];
  /** How long what holds eventually is waited for, in milliseconds, when the step says it: the configuration's otherwise. */
  within?: number;
}

/** A chain of operations, from one Background: each step starts from the state the one before left. */
export interface Scenario extends Citizen {
  /** Its file, in the specification of the suite: `scenarios/<name>.yml`. */
  file: string;
  /** The Background it starts from, by its name: set once. */
  given: string;
  steps: Step[];
}

export interface Suite {
  model: Model;
  /** The types of what is exchanged, as one text Elo reads: every module's, in the order of the modules. */
  types: string;
  operations: Operation[];
  /** The scenarios: chains of operations, read from `scenarios/`, which is no module. */
  scenarios: Scenario[];
  /** What could not be read, and why: a suite with one does not run. */
  problems: string[];
}

/** A suite that says nothing. */
export const NOTHING_SAID: Model = { system: {}, descriptions: {}, modules: [], agents: [], backgrounds: [], actors: [], world: {}, state: [], definitions: [], conditions: [], types: [] };

/** Two sentences are the same whatever their case and spacing. */
export const sameSentence = (a: string, b: string): boolean => normal(a) === normal(b);
const normal = (sentence: string): string => sentence.trim().replace(/\s+/g, ' ').toLowerCase();
export const isPre = (clause: Clause): boolean => PRE.includes(clause.kind);
/** Whether a clause speaks of the state the call starts from: a precondition, and what triggers the operation, which holds before it is performed. */
export const isBefore = (clause: Clause): boolean => isPre(clause) || clause.kind === TRIGGER;

/**
 * Whether a counterexample is for the type of the input: its input is not one, on purpose. Every
 * operation refuses what is not of its type, a precondition no operation says; a counterexample
 * that shows it refused names the type, `for: BoardGiven`, where another names a precondition.
 */
export const isForType = (operation: Pick<Operation, 'input'>, kase: Pick<Case, 'kind' | 'for'>): boolean => kase.kind === 'counterexample' && Boolean(operation.input) && kase.for === operation.input;

/** The citizen of that name, among those of one kind. */
export const named = <T extends Citizen>(all: T[], name: string): T | undefined => all.find((one) => one.name === name);

/** The states a mechanism observes. */
export const observedBy = (model: Pick<Model, 'state'>, mechanism: Mechanism): StateVariable[] => model.state.filter((one) => one[mechanism]);

/** What each actor signs in with, by name: `world.actors`. */
export const credentialsOf = (model: Model): Record<string, Credentials | null> => Object.fromEntries(model.actors.map((actor) => [actor.name, actor.with]));

/** Whether an agent is another, itself or through what it is: an Administrator is a Member, who is a Visitor. */
export function isA(agents: Agent[], name: string, other: string, seen: string[] = []): boolean {
  if (name === other) return true;
  const next = named(agents, name)?.is;
  return next !== undefined && !seen.includes(name) && isA(agents, next, other, [...seen, name]);
}
