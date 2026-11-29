// What an operation monitors and controls, in the terms of KAOS: the state variables it must read
// to meet its clauses, and those it may change. An operation says them, `monitors` and `controls`,
// or they are derived from the formaldefs of its clauses (doc/derived.md). Pure: Elo's parser
// reads each expression, and nothing is run.
//
// A formaldef is followed as Elo would apply it, with what each name stands for in place of a
// value: a collection, one item of it by a key that is said, a variable that is no collection, or
// something of what the operation is given. So what is read is named as narrowly as it is said:
// `board(input.id).name` reads one attribute of one board, `count(boards)` which boards there are,
// `map(boards, b ~> b.count)` one attribute of every board, and `boards == old.boards` all of them.
// A predicate or a function reads what its formaldef reads, of what it is given.
//
// A variable is read at a moment, before the call or after it, and through a mechanism: the front
// door, as who calls or as somebody else (`seenBy.<actor>.`), or the database (`db.`).
import { parse } from '@enspirit/elo';
import type { Expr } from '@enspirit/elo';
import { TRIGGER, isBefore } from './suite.ts';
import type { Case, Clause, Definition, Mechanism, StateVariable } from './suite.ts';
import { covers, narrowed, refOf, shown, unparsed } from './variables.ts';
import type { Ref } from './variables.ts';

export type When = 'before' | 'after';

/** Through what a state is read: the front door, as who calls or as somebody else, or the database. */
export interface Eyes {
  via: Mechanism;
  /** Somebody else than who calls, by their name in the world. */
  by?: string;
}

/** A variable an expression reads: which, through what, and at which moment. */
export interface Read extends Eyes {
  ref: Ref;
  when: When;
}

/** What expressions read; and whether one reads what was observed whole, which no variable says (`nothingChanged`, `_` handed on). */
export interface Reads {
  reads: Read[];
  whole: boolean;
}

/** What the reading of an expression needs: the state variables, and the words that may read them. */
export interface Readable {
  state: Pick<StateVariable, 'name' | 'item' | 'db'>[];
  definitions: Pick<Definition, 'name' | 'formaldef' | 'parameters'>[];
}

type View = Eyes & { when: When };

/** What a name stands for, while an expression is followed. */
type Value =
  | { is: 'unknown' }
  /** Something of what the operation is given, answers or knows of the world: an expression that reads no state. */
  | { is: 'given'; source: string; answered: boolean }
  /** Each of a list that is given, as a lambda names it: `w` of `all(input.sharedBy, w ~> …)`. As a key, it names each of them. */
  | { is: 'each'; source: string; answered: boolean }
  | { is: 'collection'; view: View; variable: string }
  /** One item of a collection: by a key that is said, or any of them. */
  | { is: 'item'; view: View; variable: string; key: string[] | null }
  | { is: 'value'; view: View; variable: string }
  /** `old`, `db`, `seenBy.<actor>`, `_.before`: where a state is then named. */
  | { is: 'view'; view: View }
  | { is: 'seenBy'; view: View }
  | { is: 'observed' };

type Scope = ReadonlyMap<string, Value>;

const UNKNOWN: Value = { is: 'unknown' };
const given = (source: string, answered = false): Value => ({ is: 'given', source, answered });
const isGiven = (value: Value): value is Value & { is: 'given' } => value.is === 'given';
/** What may be a key: something given, or each of a list that is. */
const isKey = (value: Value): value is Value & { is: 'given' | 'each' } => value.is === 'given' || value.is === 'each';
/** What Elo applies to each item of a list: what it gives then says how the list is read. */
const OVER = ['map', 'all', 'any', 'filter', 'find'];

function treeOf(text: string): Expr | null {
  try {
    return parse(text);
  } catch {
    // What Elo cannot read is told where the suite is read: here, it reads nothing.
    return null;
  }
}

/** The variables an expression reads, said at a moment: before the call (a precondition, an input), or after it (a postcondition, which reads before through `old`). */
export function readsOf(text: string, at: When, readable: Readable): Reads {
  const reads = new Map<string, Read>();
  let whole = false;
  const variables = new Map(readable.state.map((one) => [one.name, one]));
  const items = new Map(readable.state.flatMap((one) => (one.item ? [[one.item.name, one] as const] : [])));
  const words = new Map(readable.definitions.map((one) => [one.name, one]));
  let depth = 0;

  const read = (view: View, ref: Ref): void => void reads.set(`${view.via} ${view.by ?? ''} ${view.when} ${JSON.stringify(ref)}`, { via: view.via, ...(view.by ? { by: view.by } : {}), when: view.when, ref });

  /** A value that is used whole: everything it stands for is read. */
  const used = (value: Value): void => {
    if (value.is === 'collection') (read(value.view, { variable: value.variable, of: 'whole' }), read(value.view, { variable: value.variable, of: 'every' }));
    if (value.is === 'item') read(value.view, value.key ? { variable: value.variable, of: 'item', key: value.key } : { variable: value.variable, of: 'every' });
    if (value.is === 'value') read(value.view, { variable: value.variable, of: 'whole' });
    if (value.is === 'view' || value.is === 'seenBy' || value.is === 'observed') whole = true;
  };

  /** A predicate or a function, applied to what it is given, as seen from where it is named. */
  const said = (word: Readable['definitions'][number], args: Value[], view: View): Value => {
    const tree = depth < 32 ? treeOf(word.formaldef) : null;
    if (!tree) return UNKNOWN;
    depth++;
    const gives = follow(tree, new Map(word.parameters.map((name, at) => [name, args[at] ?? UNKNOWN])), view);
    depth--;
    // What reads no state is said by its name: `me`, not what `me` is made of.
    if (!isGiven(gives) || !args.every(isGiven)) return gives;
    return given(word.parameters.length ? `${word.name}(${args.map((one) => one.source).join(', ')})` : word.name, gives.answered || args.some((one) => one.answered));
  };

  /** One item, by what it is known by: a key that reads no state, and that is known when the item is read. */
  const itemOf = (collection: Readable['state'][number], args: Value[], view: View): Value => {
    for (const one of args) used(one);
    const keyed = args.length === collection.item!.key.length && args.every(isKey) && !(view.when === 'before' && args.filter(isKey).some((one) => one.answered));
    return { is: 'item', view, variable: collection.name, key: keyed ? args.filter(isKey).map((one) => one.source) : null };
  };

  /** What a name is, where it is said: a state variable, or a predicate or a function that is given nothing. */
  const named = (name: string, view: View): Value | null => {
    const variable = variables.get(name);
    if (variable) return { is: variable.item ? 'collection' : 'value', view, variable: name };
    const word = words.get(name);
    if (word && !word.parameters.length) return said(word, [], view);
    const collection = items.get(name);
    // An item that is given no key is any of them.
    if (collection) return (used({ is: 'item', view, variable: collection.name, key: null }), UNKNOWN);
    return null;
  };

  const variable = (name: string, scope: Scope, view: View): Value => {
    const bound = scope.get(name);
    if (bound) return bound;
    if (name === 'input' || name === 'world') return given(name);
    if (name === 'output') return given(name, true);
    if (name === 'old') return { is: 'view', view: { ...view, when: 'before' } };
    if (name === 'db') return { is: 'view', view: { via: 'db', when: view.when } };
    if (name === 'seenBy') return { is: 'seenBy', view };
    if (name === '_') return { is: 'observed' };
    if (name === 'nothingChanged') whole = true;
    return named(name, view) ?? UNKNOWN;
  };

  const member = (of: Value, property: string): Value => {
    switch (of.is) {
      case 'view':
        if (property === 'db') return { is: 'view', view: { via: 'db', when: of.view.when } };
        if (property === 'seenBy') return { is: 'seenBy', view: of.view };
        return named(property, of.view) ?? UNKNOWN;
      case 'seenBy': return { is: 'view', view: { via: 'web', by: property, when: of.view.when } };
      case 'observed':
        if (property === 'before' || property === 'after') return { is: 'view', view: { via: 'web', when: property } };
        if (property === 'input' || property === 'world' || property === 'output') return given(property, property === 'output');
        whole = true;
        return UNKNOWN;
      case 'item': return (read(of.view, { variable: of.variable, of: of.key ? 'item' : 'every', ...(of.key ? { key: of.key } : {}), attribute: property }), UNKNOWN);
      case 'value': return (read(of.view, { variable: of.variable, of: 'whole', attribute: property }), UNKNOWN);
      case 'given': return given(`${of.source}.${property}`, of.answered);
      default: return (used(of), UNKNOWN);
    }
  };

  /** What a name gives when it is applied: an item by its key, a predicate or a function of what it is given. */
  const applied = (name: string, args: Value[], view: View): Value | null => {
    const collection = items.get(name);
    if (collection) return itemOf(collection, args, view);
    const word = words.get(name);
    return word ? said(word, args, view) : null;
  };

  /** `find(boards, b ~> b.id == input.id)`: the key such a lambda says, when it says the key of the item and nothing else. */
  const keySaid = (lambda: Expr & { type: 'lambda' }, collection: Value & { is: 'collection' }, scope: Scope, view: View): string[] | null => {
    const state = variables.get(collection.variable)!;
    // The database knows an item by columns of its own, in the order of the key.
    const columns = collection.view.via === 'db' ? state.db?.key ?? [] : state.item!.key;
    const [item = ''] = lambda.params;
    const parts = (node: Expr): Expr[] => (node.type === 'binary' && node.operator === '&&' ? [...parts(node.left), ...parts(node.right)] : [node]);
    const isColumn = (node: Expr): string | null => (node.type === 'member_access' && node.object.type === 'variable' && node.object.name === item ? node.property : null);
    const key = new Map<string, string>();
    for (const part of parts(lambda.body)) {
      if (part.type !== 'binary' || part.operator !== '==') return null;
      const [column, other] = isColumn(part.left) ? [isColumn(part.left), part.right] : [isColumn(part.right), part.left];
      if (!column || !columns.includes(column) || key.has(column) || mentions(other, item)) return null;
      const value = follow(other, scope, view);
      if (!isGiven(value) || (collection.view.when === 'before' && value.answered)) return null;
      key.set(column, value.source);
    }
    return columns.length && key.size === columns.length ? columns.map((column) => key.get(column)!) : null;
  };

  /** A function of Elo's: what it reads of a collection it is given follows from what it does with each item. */
  const builtIn = (name: string, args: Expr[], scope: Scope, view: View): Value => {
    const [first, ...others] = args;
    const of = first ? follow(first, scope, view) : UNKNOWN;
    const lambda = others[0]?.type === 'lambda' ? others[0] : null;
    if (of.is === 'collection' && name === 'count' && !others.length) return (read(of.view, { variable: of.variable, of: 'whole' }), UNKNOWN);
    if (of.is === 'collection' && lambda && others.length === 1 && OVER.includes(name)) {
      const key = name === 'find' ? keySaid(lambda, of, scope, view) : null;
      if (key) return { is: 'item', view: of.view, variable: of.variable, key };
      const each = new Map([...scope, ...lambda.params.map((param, at): [string, Value] => [param, at === 0 ? { is: 'item', view: of.view, variable: of.variable, key: null } : UNKNOWN])]);
      used(follow(lambda.body, each, view));
      return name === 'find' ? { is: 'item', view: of.view, variable: of.variable, key: null } : name === 'filter' ? of : UNKNOWN;
    }
    // Over a list that is given, a lambda names each of it: an item it reads by that is each of those items.
    if (isGiven(of) && lambda && others.length === 1 && OVER.includes(name)) {
      const each = new Map([...scope, ...lambda.params.map((param, at): [string, Value] => [param, at === 0 ? { is: 'each', source: of.source, answered: of.answered } : UNKNOWN])]);
      used(follow(lambda.body, each, view));
      return UNKNOWN;
    }
    const values = [of, ...others.map((one) => follow(one, scope, view))];
    for (const one of values) used(one);
    return first && values.every(isGiven) ? given(`${name}(${values.map((one) => one.source).join(', ')})`, values.some((one) => one.answered)) : UNKNOWN;
  };

  const follow = (node: Expr, scope: Scope, view: View): Value => {
    switch (node.type) {
      case 'literal': case 'null': case 'string': return given(unparsed(node) ?? 'null');
      case 'variable': return variable(node.name, scope, view);
      case 'member_access': return member(follow(node.object, scope, view), node.property);
      case 'function_call': {
        if (scope.has(node.name)) return (node.args.forEach((one) => used(follow(one, scope, view))), UNKNOWN);
        // What a function of Elo's is given is followed by what it does with it, and once.
        return items.has(node.name) || words.has(node.name) ? applied(node.name, node.args.map((one) => follow(one, scope, view)), view) ?? UNKNOWN : builtIn(node.name, node.args, scope, view);
      }
      case 'apply': {
        // `old.board(input.id)`, `seenBy.cy.owed(me)`: named where it is seen from, and given what is said where it is written.
        const from = node.fn.type === 'member_access' ? follow(node.fn.object, scope, view) : UNKNOWN;
        const args = node.args.map((one) => follow(one, scope, view));
        const gives = from.is === 'view' && node.fn.type === 'member_access' ? applied(node.fn.property, args, from.view) : null;
        if (gives) return gives;
        for (const one of [node.fn.type === 'member_access' ? from : follow(node.fn, scope, view), ...args]) used(one);
        return UNKNOWN;
      }
      case 'binary': {
        const [left, right] = [follow(node.left, scope, view), follow(node.right, scope, view)];
        // Whether a collection is told at all, `boards != null`, reads nothing of its items.
        const asked = node.left.type === 'null' ? right : node.right.type === 'null' ? left : null;
        if (asked?.is === 'collection' && (node.operator === '==' || node.operator === '!=')) return (read(asked.view, { variable: asked.variable, of: 'whole' }), UNKNOWN);
        used(left);
        used(right);
        return isGiven(left) && isGiven(right) ? given(`(${left.source} ${node.operator} ${right.source})`, left.answered || right.answered) : UNKNOWN;
      }
      case 'unary': {
        const of = follow(node.operand, scope, view);
        used(of);
        return isGiven(of) ? given(`(${node.operator}${of.source})`, of.answered) : UNKNOWN;
      }
      case 'let': {
        const inner = new Map(scope);
        for (const one of node.bindings) inner.set(one.name, follow(one.value, inner, view));
        return follow(node.body, inner, view);
      }
      case 'lambda':
        used(follow(node.body, new Map([...scope, ...node.params.map((param): [string, Value] => [param, UNKNOWN])]), view));
        return UNKNOWN;
      case 'alternative': {
        // `emails | []`: what is read, where the rest is given.
        const values = node.alternatives.map((one) => follow(one, scope, view));
        const state = values.filter((one) => !isGiven(one));
        if (state.length === 1 && state[0]!.is !== 'unknown') return state[0]!;
        for (const one of values) used(one);
        return UNKNOWN;
      }
      case 'array': {
        const values = node.elements.map((one) => follow(one, scope, view));
        for (const one of values) used(one);
        return values.every(isGiven) ? given(`[${values.map((one) => one.source).join(', ')}]`, values.some((one) => one.answered)) : UNKNOWN;
      }
      case 'typedef': return follow(node.body, new Map([...scope, ...node.definitions.map((one): [string, Value] => [one.name, UNKNOWN])]), view);
      default:
        for (const child of childrenOf(node)) used(follow(child, scope, view));
        return UNKNOWN;
    }
  };

  const tree = treeOf(text);
  if (tree) used(follow(tree, new Map(), { via: 'web', when: at }));
  return { reads: [...reads.values()], whole };
}

/** Whether an expression names something, where it does not bind it itself: as a text would, which is enough to say that it may. */
const mentions = (node: Expr, name: string): boolean => new RegExp(`"name":"${name}"`).test(JSON.stringify(node));

function childrenOf(node: Expr): Expr[] {
  switch (node.type) {
    case 'if': return [node.condition, node.then, node.else];
    case 'object': return node.properties.map((one) => one.value);
    case 'guard': return [...node.constraints.map((one) => one.condition), node.body];
    default: return [];
  }
}

/** What an operation monitors and controls: each a list of state variables, said by its file or derived. */
export interface Reach {
  monitors: Ref[];
  controls: Ref[];
  /** Which of the two its file says; the other is derived. */
  said: { monitors: boolean; controls: boolean };
  /** Whether a formaldef of it reads what was observed whole: a case of it then observes every state. */
  whole?: boolean;
}

const together = (all: Reads[]): Reads => ({ reads: all.flatMap((one) => one.reads), whole: all.some((one) => one.whole) });

/** What clauses read: a precondition, and what triggers the operation, before the call; a postcondition, and what an example alone also shows, before and after it. */
export const readByClauses = (clauses: Clause[], readable: Readable): Reads => together(clauses.filter((clause) => clause.formaldef).map((clause) => readsOf(clause.formaldef ?? '', isBefore(clause) ? 'before' : 'after', readable)));

/**
 * What a case of an operation reads, to be judged: what the clauses of the operation read, but
 * what triggers it, which no case checks; what the case alone also shows; and its input, when the
 * state gives it. What is checked nowhere but in
 * a case is the case's own: it is observed for that case, and says nothing of what the operation
 * monitors and controls.
 */
export const readByCase = (operation: { clauses: Clause[] }, kase: Pick<Case, 'and' | 'input'>, readable: Readable): Reads =>
  together([readByClauses(operation.clauses.filter((clause) => clause.kind !== TRIGGER), readable), readByClauses(kase.and, readable), ...(typeof kase.input === 'string' ? [readsOf(kase.input, 'before', readable)] : [])]);

/**
 * Its reach, said or derived from its clauses: its DomPre, DomPost, ReqPre, ReqPost and what
 * triggers it, ReqTrig, which it must read to know that it is to be performed; and nothing a case
 * says. Derived, it controls what a postcondition reads after the call (an
 * observation, nothing): what it may change, since a postcondition that reads a variable after the
 * call may as well say it is unchanged. It monitors what it reads before the call, and what it
 * reads after it and does not control. Each list names a variable once, by the widest that is read.
 */
export function reachOf(operation: { observes: boolean; clauses: Clause[] }, readable: Readable, said: { monitors?: Ref[]; controls?: Ref[] } = {}): Reach {
  const { reads, whole } = readByClauses(operation.clauses, readable);
  const after = reads.filter((one) => one.when === 'after').map((one) => one.ref);
  const controls = said.controls ?? (operation.observes ? [] : narrowed(after, readable));
  const uncontrolled = after.filter((ref) => !controls.some((control) => covers(control, ref)));
  const monitors = said.monitors ?? narrowed([...reads.filter((one) => one.when === 'before').map((one) => one.ref), ...uncontrolled], readable);
  return { monitors, controls, said: { monitors: said.monitors !== undefined, controls: said.controls !== undefined }, ...(whole ? { whole: true } : {}) };
}

/** The variables an operation says it monitors, or controls, each as its file names it. What cannot be read is told. */
export function refsSaid(written: unknown, key: 'monitors' | 'controls', readable: Readable, problems: string[]): Ref[] | undefined {
  if (written === undefined || written === null) return undefined;
  if (!Array.isArray(written) || written.some((one) => typeof one !== 'string' || !one.trim())) {
    problems.push(`"${key}" says a list of state variables, as in [boards, board(input.id).name], got ${JSON.stringify(written)}`);
    return undefined;
  }
  return written.flatMap((one: string) => {
    try {
      return [refOf(one, readable)];
    } catch (error) {
      problems.push(`"${key}": ${error instanceof Error ? error.message : error}`);
      return [];
    }
  });
}

/** What an operation says of its reach that cannot be: an observation that controls, a variable its clauses read and that it says it neither monitors nor controls. */
export function reachProblems(operation: { observes: boolean; clauses: Clause[] }, readable: Readable, reach: Reach): string[] {
  const problems = operation.observes && reach.controls.length ? ['an observation changes nothing: it controls no state'] : [];
  if (!reach.said.monitors) return problems;
  const said = [...reach.monitors, ...reach.controls];
  const unreached = narrowed(readByClauses(operation.clauses, readable).reads.map((one) => one.ref), readable).filter((ref) => !said.some((one) => covers(one, ref)));
  return [...problems, ...unreached.map((ref) => `it reads "${shown(ref, readable)}", which it says it neither monitors nor controls`)];
}
