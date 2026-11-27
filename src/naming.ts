// The names a formaldef reads, and how Elo is given them. Pure.
//
// A formaldef is said at a moment: a precondition of the state the call starts from, a
// postcondition of the state it reaches. So the state has no prefix: `boards` is the boards at
// the moment of the clause, and a postcondition reads what was through `old`.
//
//   a precondition    input · world · <state> · db.<relation> · seenBy.<actor>.<state>
//                     · <predicate> · <function>
//   a postcondition   the same, of the state reached · output · old.<state>, old.<function>, …
//                     · nothingChanged: everything observed is as it was
//   an input given    world · <state> · … of the state the call starts from
//
// A predicate or a function is said of the state at one moment, whichever: `board(id)` in a
// postcondition is the board reached, `old.board(id)` the one there was, `seenBy.admin.board(id)`
// the one somebody else sees.
//
// Elo gets all this as one `let` around the expression, which binds what the expression names
// and nothing else: a name nobody bound is refused when the expression is read, not met as a
// `null` when it is applied. `_` is still what was observed, whole.
import type { Definition } from './suite.ts';

/** When a formaldef is said: before the call, after it, or to give a case its input. */
export type Moment = 'pre' | 'post' | 'given';

/** What a suite names, that a formaldef may read. */
export interface Names {
  states: string[];
  relations: string[];
  actors: string[];
  definitions: Definition[];
  /** The type of a state, where the suite says it; and the columns read of a relation. */
  types?: Record<string, string>;
  columns?: Record<string, string[]>;
}

/** The types of what the operation of a clause is given, and of what it answers. */
export interface Exchanged {
  input?: string;
  output?: string;
}

/** The name the relations have as a type, for the checker. */
export const RELATIONS = 'TheRelations';

export const NOTHING_NAMED: Names = { states: [], relations: [], actors: [], definitions: [] };

/** What neither a state, a predicate nor a function may be called: the suite's own names, and those of the `let`. */
export const RESERVED = ['input', 'output', 'world', 'old', 'seenBy', 'db', 'nothingChanged', 'the_state', 'the_view', 'the_moment', 'the_now'];

/** An expression without what its texts hold: a name in a text names nothing. */
const bare = (source: string): string => source.replace(/'(?:[^'\\]|\\.)*'/g, "''");
const wordsOf = (source: string): Set<string> => new Set(bare(source).match(/[A-Za-z_]\w*/g) ?? []);

/** The predicates and the functions an expression names, and those these name in turn, each after what it uses. */
export function definitionsUsed(source: string, definitions: Definition[]): Definition[] {
  const ordered: Definition[] = [];
  const visit = (text: string, path: string[]): void => {
    const words = wordsOf(text);
    for (const one of definitions) {
      if (!words.has(one.name) || ordered.includes(one)) continue;
      if (path.includes(one.name)) throw new Error(`${one.kind} "${one.name}" is said in terms of itself: ${[...path, one.name].join(' → ')}`);
      visit(one.formaldef, [...path, one.name]);
      ordered.push(one);
    }
  };
  visit(source, []);
  return ordered;
}

/** Whether an expression reads what only the database shows: itself, or through a predicate or a function it names. */
export function readsDatabase(source: string, definitions: Definition[]): boolean {
  const reads = (text: string): boolean => /(?<![\w.])(?:old\.|_\.(?:before|after)\.)?db\./.test(bare(text));
  return reads(source) || definitionsUsed(source, definitions).some((one) => reads(one.formaldef));
}

/** Those through whose eyes an expression looks: `seenBy.admin.boards`. */
export const witnessesNamed = (source: string): string[] => [...new Set([...bare(source).matchAll(/\bseenBy\.(\w+)/g)].map((match) => match[1] ?? ''))];

// The closing parenthesis is on a line of its own: a formaldef may end with a comment.
const bound = (one: Definition): string => (one.parameters.length ? `fn(${one.parameters.join(', ')} ~> ${one.formaldef}\n)` : `(${one.formaldef}\n)`);

/** A moment as somebody sees it: the state, and the predicates and functions said of it. */
function view(names: Names, used: Definition[]): string {
  const members = [...names.states, 'db', ...used.map((one) => one.name)];
  const state = [...names.states, 'db'].map((name) => `${name} = the_state.${name}`).join(', ');
  return [`fn(the_state ~> let ${state}`, ...used.map((one) => `, ${one.name} = ${bound(one)}`), `in { ${members.map((name) => `${name}: ${name}`).join(', ')} })`].join('\n');
}

/** The expression as Elo reads it: under the names of its moment. */
export function sourceOf(expression: string, moment: Moment, names: Names): string {
  const used = definitionsUsed(expression, names.definitions);
  const seen = witnessesNamed(expression).map((actor) => `${actor}: the_view(the_state.seenBy.${actor})`).join(', ');
  const at = moment === 'post' ? 'old = the_moment(_.before), the_now = the_moment(_.after), input = _.input, output = _.output, nothingChanged = _.after == _.before' : `the_now = the_moment(_.before)${moment === 'pre' ? ', input = _.input' : ''}`;
  const read = [...names.states, 'db', 'seenBy', ...used.map((one) => one.name)].map((name) => `${name} = the_now.${name}`).join(', ');
  return `let world = _.world, the_view = ${view(names, used)}, the_moment = fn(the_state ~> merge(the_view(the_state), { seenBy: { ${seen} } })), ${at}, ${read} in\n${expression}`;
}

/** An expression changed outside what its texts hold. */
const rewritten = (source: string, change: (code: string) => string): string => source.split(/('(?:[^'\\]|\\.)*')/).map((part, at) => (at % 2 ? part : change(part))).join('');

/** Without `old.` and `seenBy.<actor>.`: the same names, which have the same types. */
const here = (source: string): string => rewritten(source, (code) => code.replace(/(?<![\w.])old\./g, '').replace(/(?<![\w.])seenBy\.\w+\./g, ''));

/** The relations as a type: each a list of rows, of the columns the suite reads. */
export const relationsType = (names: Names): string => `${RELATIONS} = { ${Object.entries(names.columns ?? {}).map(([name, columns]) => `${name}: [{ ${columns.map((column) => `${column}: .`).join(', ')} }]`).join(', ')} }`;

/**
 * The expression as Elo's checker reads it, and as nothing runs it: each name of the moment
 * with its type, where the suite says one. Flat: `old.boards` and `seenBy.admin.boards` are read
 * as `boards`, which has the same type, so that a member misspelt is told through whatever eyes
 * and at whatever moment.
 */
export function typedSourceOf(expression: string, moment: Moment, names: Names, exchanged: Exchanged = {}): string {
  const of = (value: string, type?: string): string => (type ? `${value} |> ${type}` : value);
  const given = moment === 'given' ? [] : [`input = ${of('_.input', exchanged.input)}`];
  const answered = moment === 'post' ? [`output = ${of('_.output', exchanged.output)}`, 'nothingChanged = _.after == _.before'] : [];
  const states = names.states.map((name) => `${name} = ${of(`_.after.${name}`, names.types?.[name])}`);
  const used = definitionsUsed(expression, names.definitions).map((one) => `${one.name} = ${here(bound(one))}`);
  return `let ${['world = _.world', ...given, ...answered, ...states, `db = ${of('_.after.db', names.columns ? RELATIONS : undefined)}`, ...used].join(',\n')} in\n${here(expression)}`;
}

/**
 * A name that names nothing, where Elo would give `null` and say nothing: a member of `old`,
 * of somebody's view, of the database.
 */
export function misnamed(expression: string, names: Names): string | null {
  const text = bare(expression);
  const told = [...names.states, ...names.definitions.map((one) => one.name)];
  for (const [, name = ''] of text.matchAll(/(?<![\w.])old\.(\w+)/g)) if (![...told, 'db', 'seenBy'].includes(name)) return `"old.${name}" is neither a state, a predicate nor a function`;
  for (const [, actor = '', name] of text.matchAll(/(?<![\w.])(?:old\.)?seenBy\.(\w+)(?:\.(\w+))?/g)) {
    if (!names.actors.includes(actor)) return `"seenBy.${actor}": nobody is called "${actor}"`;
    if (name && !told.includes(name)) return `"seenBy.${actor}.${name}" is neither a state, a predicate nor a function`;
  }
  for (const [, name = ''] of text.matchAll(/(?<![\w.])(?:old\.)?db\.(\w+)/g)) if (!names.relations.includes(name)) return `"db.${name}" is not a relation of the state`;
  return null;
}
