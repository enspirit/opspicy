// What a specification is made of, once read: what the suite speaks of (the world, the state),
// the words it speaks with (predicates, functions, conditions), and each operation with its
// clauses and its cases. Nothing here does anything.

/** The four clauses that can be checked: what must hold before the call, and after it. */
export type ClauseKind = 'DomPre' | 'ReqPre' | 'DomPost' | 'ReqPost';

export const PRE: ClauseKind[] = ['DomPre', 'ReqPre'];
export const POST: ClauseKind[] = ['DomPost', 'ReqPost'];
export const KINDS: ClauseKind[] = [...PRE, ...POST];

/** A sentence, and what it means when something says so: an expression in Elo, true or false of what was observed. */
export interface Clause {
  kind: ClauseKind;
  says: string;
  /** The Elo expression that decides it. Without one, the sentence is told and not checked. */
  means?: string;
  /** Where the meaning was found: beside the sentence, in a condition several operations share, or nowhere. */
  from: 'here' | 'shared' | 'nowhere';
  /** What the file itself says of it: `(x)` checked, `(+)` checked in the complete run only, `( )` told only. Said, it must be true. */
  mark?: Mark;
}

export type Mark = 'checked' | 'complete' | 'told';

/** How a mark is written. */
export const MARKS: Record<string, Mark> = { x: 'checked', '+': 'complete', ' ': 'told' };

/** What is answered: a status, and for a refusal the code the interface translates. */
export interface Then {
  status: number;
  code?: string;
}

/** The Background: the seed the database is put into, and who calls. */
export interface Given {
  seed: string;
  actor: string;
}

export interface Case {
  kind: 'example' | 'counterexample';
  when: string;
  /** The precondition a counterexample violates, as the operation says it. */
  for?: string;
  given: Given;
  /** Plain data, or an Elo expression (a text) over `_.before` and `_.world` that gives it. */
  input: unknown;
  then: Then;
  /** What this example alone also shows. */
  and: Clause[];
  /** Made by the suite, from a condition that says how it is violated. */
  generated: boolean;
}

export interface Entry {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Under the front door, with `:name` where the input gives a part of it. */
  path: string;
}

export interface Operation {
  /** Its file, in the specification of the suite. */
  file: string;
  name: string;
  agent: string;
  /** It is an observation: it only reads, and so is checked to change nothing, whatever the method it is entered by. */
  observes: boolean;
  /** What it is, in a sentence or two, as the specification says it. */
  description?: string;
  entry: Entry;
  /** The names of its types. */
  input?: string;
  output?: string;
  clauses: Clause[];
  cases: Case[];
}

/** A condition many operations say in the same words: the sentence, and its meaning. */
export interface Condition {
  says: string;
  means: string;
  /** The area it is said in: the directory of the `conditions.yml` that holds it, `_shared` for every area. */
  area?: string;
  /** Who calls for it not to hold, and what is answered then: a counterexample for every operation that says it. */
  violated?: { actor: string; then: Then };
}

/** A predicate is true or false of the state: `seesBoard(id)`. A function gives something of it: `board(id)`. */
export type DefinitionKind = 'predicate' | 'function';

/**
 * A predicate or a function: a name for something computed from the state at one moment, said
 * once and read by name in every meaning. With what it is given, `board(id)`, or with nothing,
 * `signedIn`.
 */
export interface Definition {
  kind: DefinitionKind;
  name: string;
  parameters: string[];
  /** The area it is said in: the directory of the `predicates.yml` or `functions.yml` that holds it, `_shared` for every area. */
  area?: string;
  /** The Elo expression that gives it, over the state, the predicates and the functions. */
  means: string;
}

/** A table read from the outside: behind the API, so what it shows may move when the schema does. */
export interface Relation {
  table: string;
  key: string[];
  attributes: string[];
}

/** What somebody signs in with: whatever the configuration of the suite knows how to use. */
export type Actor = Record<string, unknown>;

/** What the operations of a suite are said of, and what they are said with. */
export interface Model {
  /** Who may call, by name. One with nothing to sign in with is not signed in. `world.actors` in a meaning. */
  actors: Record<string, Actor | null>;
  /** What else the runner itself knows of the world: tokens told once, addresses. `world` in a meaning. */
  world: Record<string, unknown>;
  /** What a requester can observe: a name, and the route that tells it. `_.before.<name>`, `_.after.<name>`. */
  state: Record<string, string>;
  /** The type of what such a route tells, for the states that say one: `boards: GET /api/boards -> Boards`. */
  told: Record<string, string>;
  /** What only the database shows. `_.before.db.<name>`. */
  relations: Record<string, Relation>;
  /** The predicates and the functions, of every area. */
  definitions: Definition[];
  conditions: Condition[];
}

export interface Suite {
  model: Model;
  /** The types of what is exchanged, as Elo declares them. */
  types: string;
  operations: Operation[];
  /** What could not be read, and why: a suite with one does not run. */
  problems: string[];
}

/** Two sentences are the same whatever their case and spacing. */
export const sameSentence = (a: string, b: string): boolean => normal(a) === normal(b);
const normal = (sentence: string): string => sentence.trim().replace(/\s+/g, ' ').toLowerCase();

export const isPre = (clause: Clause): boolean => PRE.includes(clause.kind);
