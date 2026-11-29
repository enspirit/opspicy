// The names a formaldef reads, and how Elo is given them. Pure.
//
// A formaldef is said at a moment: a precondition of the state the call starts from, a
// postcondition of the state it reaches. So the state has no prefix: `boards` is the boards at
// the moment of the clause, and a postcondition reads what was through `old`.
//
//   a precondition    input · world · <state> · <item>(key) · seenBy.<actor>.<state>
//                     · db.<state>, db.<item>(key) · <predicate> · <function>
//   a postcondition   the same, of the state reached · output · old.<state>, old.<function>, …
//                     · nothingChanged: everything observed is as it was
//   an input given    world · <state> · … of the state the call starts from
//
// A state is a variable of state.yml, as the front door tells it; `db.<state>` is the same
// variable as the database shows it. A collection says its item, which is read by its key:
// `board(1)` is the board of that number among `boards`, and `db.board(1)` its row.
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

/** The item of a collection, as a formaldef reads one: its name, the state it is of, what it is known by, and the columns the database knows it by. */
export interface ItemNamed {
  name: string;
  of: string;
  key: string[];
  web: boolean;
  /** The columns of its key in the database, in the order of the key; nothing where the database does not show it. */
  db?: string[];
}

/** What a suite names, that a formaldef may read. */
export interface Names {
  /** The states the front door tells. */
  states: string[];
  /** Those the database shows: `db.<state>`. */
  relations: string[];
  /** The items of the collections. */
  items?: ItemNamed[];
  actors: string[];
  definitions: Definition[];
  /** The type of what the route of a state tells, where the suite says it, and the member of it that is the state; and the columns read of a table. */
  types?: Record<string, string>;
  members?: Record<string, string[]>;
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
export const RESERVED = ['input', 'output', 'world', 'old', 'seenBy', 'db', 'nothingChanged', 'the_state', 'the_view', 'the_moment', 'the_now', 'the_db', 'the_rows', 'the_item'];

/** An expression without what its texts hold: a name in a text names nothing. */
export const bare = (source: string): string => source.replace(/'(?:[^'\\]|\\.)*'/g, "''");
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

/** Those through whose eyes an expression looks: `seenBy.admin.boards`. */
export const witnessesNamed = (source: string): string[] => [...new Set([...bare(source).matchAll(/\bseenBy\.(\w+)/g)].map((match) => match[1] ?? ''))];

// The closing parenthesis is on a line of its own: a formaldef may end with a comment.
const bound = (one: Definition): string => (one.parameters.length ? `fn(${one.parameters.join(', ')} ~> ${one.formaldef}\n)` : `(${one.formaldef}\n)`);

/** The item of a collection, by its key: among the items of `from`, the one whose columns are the key. */
const found = (key: string[], columns: string[], from: string): string => `fn(${key.join(', ')} ~> find(${from}, the_item ~> ${columns.map((column, at) => `the_item.${column} == ${key[at]}`).join(' && ')}))`;

const webItems = (names: Names): ItemNamed[] => (names.items ?? []).filter((one) => one.web);
const dbItems = (names: Names): (ItemNamed & { db: string[] })[] => (names.items ?? []).filter((one): one is ItemNamed & { db: string[] } => Boolean(one.db));

/** What the database shows, as a formaldef reads it: each table, and each item by its key. */
function shown(names: Names): string {
  const tables = names.relations.map((name) => `${name}: the_rows.${name}`);
  const items = dbItems(names).map((one) => `${one.name}: ${found(one.key, one.db, `the_rows.${one.of} | []`)}`);
  return `fn(the_rows ~> { ${[...tables, ...items].join(', ')} })`;
}

/** A moment as somebody sees it: the state, its items, and the predicates and functions said of it. */
function view(names: Names, used: Definition[]): string {
  const items = webItems(names);
  const members = [...names.states, 'db', ...items.map((one) => one.name), ...used.map((one) => one.name)];
  const state = [...names.states.map((name) => `${name} = the_state.${name}`), 'db = the_db(the_state.db)', ...items.map((one) => `${one.name} = ${found(one.key, one.key, `${one.of} | []`)}`)].join(', ');
  return [`fn(the_state ~> let ${state}`, ...used.map((one) => `, ${one.name} = ${bound(one)}`), `in { ${members.map((name) => `${name}: ${name}`).join(', ')} })`].join('\n');
}

/** The expression as Elo reads it: under the names of its moment. */
export function sourceOf(expression: string, moment: Moment, all: Names): string {
  const used = definitionsUsed(expression, all.definitions);
  // An item is bound where it is named, and there only: a view that names none is data, which `==` compares.
  const said = new Set([expression, ...used.map((one) => one.formaldef)].flatMap((text) => [...wordsOf(text)]));
  const names = { ...all, items: (all.items ?? []).filter((one) => said.has(one.name)) };
  const seen = witnessesNamed(expression).map((actor) => `${actor}: the_view(the_state.seenBy.${actor})`).join(', ');
  const at = moment === 'post' ? 'old = the_moment(_.before), the_now = the_moment(_.after), input = _.input, output = _.output, nothingChanged = _.after == _.before' : `the_now = the_moment(_.before)${moment === 'pre' ? ', input = _.input' : ''}`;
  const read = [...names.states, 'db', 'seenBy', ...webItems(names).map((one) => one.name), ...used.map((one) => one.name)].map((name) => `${name} = the_now.${name}`).join(', ');
  return `let world = _.world, the_db = ${shown(names)}, the_view = ${view(names, used)}, the_moment = fn(the_state ~> merge(the_view(the_state), { seenBy: { ${seen} } })), ${at}, ${read} in\n${expression}`;
}

/** An expression changed outside what its texts hold. */
const rewritten = (source: string, change: (code: string) => string): string => source.split(/('(?:[^'\\]|\\.)*')/).map((part, at) => (at % 2 ? part : change(part))).join('');

/** Without `old.` and `seenBy.<actor>.`: the same names, which have the same types. An item of the database is read under a name of its own, `the_db_board`. */
const here = (source: string): string => rewritten(source, (code) => code.replace(/(?<![\w.])old\./g, '').replace(/(?<![\w.])seenBy\.\w+\./g, '').replace(/(?<![\w.])db\.(\w+)(?=\s*\()/g, 'the_db_$1'));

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
  // What a route tells is of its type, and the state is that, or the member of it the suite names.
  const told = (name: string): string => (names.types?.[name] ? `(${of(`_.after.${name}`, names.types[name])})${(names.members?.[name] ?? []).map((member) => `.${member}`).join('')}` : `_.after.${name}`);
  const states = names.states.map((name) => `${name} = ${told(name)}`);
  const items = webItems(names).map((one) => `${one.name} = ${found(one.key, one.key, one.of)}`);
  const rows = dbItems(names).map((one) => `the_db_${one.name} = ${found(one.key, one.db, `db.${one.of}`)}`);
  const used = definitionsUsed(expression, names.definitions).map((one) => `${one.name} = ${here(bound(one))}`);
  return `let ${['world = _.world', ...given, ...answered, ...states, `db = ${of('_.after.db', names.columns ? RELATIONS : undefined)}`, ...items, ...rows, ...used].join(',\n')} in\n${here(expression)}`;
}

/**
 * A name that names nothing, where Elo would give `null` and say nothing: a member of `old`,
 * of somebody's view, of the database.
 */
export function misnamed(expression: string, names: Names): string | null {
  const text = bare(expression);
  const told = [...names.states, ...webItems(names).map((one) => one.name), ...names.definitions.map((one) => one.name)];
  const kept = [...names.relations, ...dbItems(names).map((one) => one.name)];
  for (const [, name = ''] of text.matchAll(/(?<![\w.])old\.(\w+)/g)) if (![...told, 'db', 'seenBy'].includes(name)) return `"old.${name}" is neither a state, a predicate nor a function`;
  for (const [, actor = '', name] of text.matchAll(/(?<![\w.])(?:old\.)?seenBy\.(\w+)(?:\.(\w+))?/g)) {
    if (!names.actors.includes(actor)) return `"seenBy.${actor}": nobody is called "${actor}"`;
    if (name && !told.includes(name)) return `"seenBy.${actor}.${name}" is neither a state, a predicate nor a function`;
  }
  for (const [, name = ''] of text.matchAll(/(?<![\w.])(?:old\.)?db\.(\w+)/g)) if (!kept.includes(name)) return told.includes(name) ? `"db.${name}": the database does not show "${name}": state.yml says no "db" of it` : `"db.${name}" is not a state the database shows`;
  return null;
}

/**
 * What Elo says of a name nobody bound, said as the suite would where the name is one of its
 * own: a state the database alone shows, or the item of one, read as if the front door told it.
 */
export function explained(problem: string | null, names: Names): string | null {
  const [, name = ''] = problem?.match(/^(?:Undefined variable: '(\w+)'|Unknown function (\w+))/)?.filter(Boolean) ?? [];
  const told = [...names.states, ...webItems(names).map((one) => one.name)];
  const kept = [...names.relations, ...dbItems(names).map((one) => one.name)];
  return name && kept.includes(name) && !told.includes(name) ? `"${name}" is shown by the database alone, and is read as "db.${name}"` : problem;
}
