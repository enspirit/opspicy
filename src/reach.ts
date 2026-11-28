// What an operation monitors and controls, in the terms of KAOS: the states it must read to meet
// its clauses, and those it may change. An operation says them, `monitors` and `controls`, or they
// are derived from its formaldefs (doc/derived.md). Pure: Elo's parser reads each expression, and
// nothing is run.
//
// A state is read at a moment: before the call, in a precondition, after `old.` in a postcondition,
// in the input of a case; after the call, bare in a postcondition. What a predicate or a function
// reads, it reads at the moment of the expression that names it. `seenBy.<actor>.` reads the same
// state through other eyes, and `_.before.` and `_.after.` at that moment; `db` is no state.
import { parse } from '@enspirit/elo';
import type { Expr } from '@enspirit/elo';
import { RESERVED } from './naming.ts';
import { isPre } from './suite.ts';
import type { Case, Clause, Definition, StateVariable } from './suite.ts';

export type When = 'before' | 'after';

/** The states an expression reads, by the moment it reads them at; and whether it reads what was observed whole, which no list of states says (`nothingChanged`, `_` handed on). */
export interface Read {
  before: Set<string>;
  after: Set<string>;
  whole?: boolean;
}

/** What the reading of an expression needs: the states, and the words that may read them. */
export interface Readable {
  state: Pick<StateVariable, 'name'>[];
  definitions: Pick<Definition, 'name' | 'formaldef'>[];
}

type Scope = ReadonlySet<string>;
const bind = (scope: Scope, names: string[]): Scope => new Set([...scope, ...names]);
const FREE = new Set([...RESERVED, '_']);

function treeOf(text: string): Expr | null {
  try {
    return parse(text);
  } catch {
    // What Elo cannot read is told where the suite is read: here, it reads nothing.
    return null;
  }
}

/** The states an expression reads, said at a moment: before the call (a precondition, an input), or after it (a postcondition, which reads before through `old`). */
export function statesRead(text: string, at: When, readable: Readable): Read {
  const read: Read = { before: new Set(), after: new Set(), whole: false };
  const states = new Set(readable.state.map((one) => one.name));
  const words = new Map(readable.definitions.map((one) => [one.name, one.formaldef]));
  const followed = new Set<string>();

  /** A name of the suite, read at a moment: a state is read; a word reads what its formaldef reads, at that moment, once. */
  const named = (name: string, when: When): void => {
    if (states.has(name)) read[when].add(name);
    const formaldef = words.get(name);
    if (formaldef === undefined || followed.has(`${when} ${name}`)) return;
    followed.add(`${when} ${name}`);
    const tree = treeOf(formaldef);
    if (tree) walk(tree, new Set(), when);
  };

  /** What a chain of members leads to: a name of the suite after `old.`, `seenBy.<actor>.` or `old.seenBy.<actor>.`, and the moment it is read at. */
  const reached = (node: Expr, scope: Scope, when: When): { name: string; when: When } | null => {
    if (node.type !== 'member_access') return null;
    const { object, property } = node;
    if (object.type === 'variable' && object.name === 'old' && !scope.has('old')) return { name: property, when: 'before' };
    // What was observed, whole: `_.before.<state>` and `_.after.<state>`.
    if (object.type === 'member_access' && object.object.type === 'variable' && object.object.name === '_' && !scope.has('_') && (object.property === 'before' || object.property === 'after')) return { name: property, when: object.property };
    const seen = object.type === 'member_access' ? object.object : null;
    if (seen?.type === 'variable' && seen.name === 'seenBy' && !scope.has('seenBy')) return { name: property, when };
    const old = seen?.type === 'member_access' && seen.property === 'seenBy' ? seen.object : null;
    if (old?.type === 'variable' && old.name === 'old' && !scope.has('old')) return { name: property, when: 'before' };
    return null;
  };

  const walk = (node: Expr, scope: Scope, when: When): void => {
    switch (node.type) {
      case 'variable':
        if (!scope.has(node.name) && (node.name === 'nothingChanged' || node.name === '_')) read.whole = true;
        if (!scope.has(node.name) && !FREE.has(node.name)) named(node.name, when);
        return;
      case 'function_call':
        if (!scope.has(node.name)) named(node.name, when);
        for (const one of node.args) walk(one, scope, when);
        return;
      case 'member_access': {
        const to = reached(node, scope, when);
        if (to) return named(to.name, to.when);
        return walk(node.object, scope, when);
      }
      case 'apply': {
        const to = reached(node.fn, scope, when);
        if (to) named(to.name, to.when);
        else walk(node.fn, scope, when);
        for (const one of node.args) walk(one, scope, when);
        return;
      }
      case 'lambda':
        return walk(node.body, bind(scope, node.params), when);
      case 'let': {
        let inner = scope;
        for (const one of node.bindings) {
          walk(one.value, inner, when);
          inner = bind(inner, [one.name]);
        }
        return walk(node.body, inner, when);
      }
      case 'typedef':
        return walk(node.body, bind(scope, node.definitions.map((one) => one.name)), when);
      default:
        for (const child of childrenOf(node)) walk(child, scope, when);
    }
  };

  const tree = treeOf(text);
  if (tree) walk(tree, new Set(), at);
  return read;
}

function childrenOf(node: Expr): Expr[] {
  switch (node.type) {
    case 'binary': return [node.left, node.right];
    case 'unary': return [node.operand];
    case 'if': return [node.condition, node.then, node.else];
    case 'object': return node.properties.map((one) => one.value);
    case 'array': return node.elements;
    case 'alternative': return node.alternatives;
    case 'guard': return [...node.constraints.map((one) => one.condition), node.body];
    default: return [];
  }
}

/** What an operation monitors and controls: each a list of states, said by its file or derived. */
export interface Reach {
  monitors: string[];
  controls: string[];
  /** Which of the two its file says; the other is derived. */
  said: { monitors: boolean; controls: boolean };
  /** Whether a formaldef of it reads what was observed whole: the fast run then observes every state for it. */
  whole?: boolean;
}

/**
 * The states a case of an operation observes in the fast run: those it monitors and controls,
 * which hold every state its formaldefs read; every state when one reads what was observed whole.
 * Nothing narrows what the complete run observes.
 */
export const observedIn = (reach: Reach, all: string[]): string[] => (reach.whole ? all : all.filter((name) => reach.monitors.includes(name) || reach.controls.includes(name)));

const ordered = (all: Set<string>, readable: Readable): string[] => readable.state.map((one) => one.name).filter((name) => all.has(name));

/**
 * What an operation reads, from its formaldefs: what each precondition reads, before the call;
 * what each postcondition, and what an example alone also shows, reads before and after it; what
 * the input of a case reads, before it.
 */
export function readBy(operation: { clauses: Clause[]; cases: Case[] }, readable: Readable): Read {
  const all: Read = { before: new Set(), after: new Set(), whole: false };
  const add = (read: Read): void => {
    for (const name of read.before) all.before.add(name);
    for (const name of read.after) all.after.add(name);
    all.whole ||= Boolean(read.whole);
  };
  for (const clause of [...operation.clauses, ...operation.cases.flatMap((kase) => kase.and)]) if (clause.formaldef) add(statesRead(clause.formaldef, isPre(clause) ? 'before' : 'after', readable));
  for (const kase of operation.cases) if (typeof kase.input === 'string') add(statesRead(kase.input, 'before', readable));
  return all;
}

/**
 * Its reach, said or derived. Derived, it controls what a postcondition reads after the call (an
 * observation, nothing): what it may change, since a postcondition that reads a state after the call
 * may as well say it is unchanged. It monitors what it reads before the call, and what it reads
 * after it and does not control.
 */
export function reachOf(operation: { observes: boolean; clauses: Clause[]; cases: Case[] }, readable: Readable, said: { monitors?: string[]; controls?: string[] } = {}): Reach {
  const read = readBy(operation, readable);
  const controls = said.controls ?? (operation.observes ? [] : ordered(read.after, readable));
  const monitors = said.monitors ?? ordered(new Set([...read.before, ...[...read.after].filter((name) => !controls.includes(name))]), readable);
  return { monitors, controls, said: { monitors: said.monitors !== undefined, controls: said.controls !== undefined }, ...(read.whole ? { whole: true } : {}) };
}

/** What an operation says of its reach that cannot be: a state that is none, an observation that controls, a state it reads and says it neither monitors nor controls. */
export function reachProblems(operation: { observes: boolean; clauses: Clause[]; cases: Case[] }, readable: Readable, reach: Reach): string[] {
  const states = readable.state.map((one) => one.name);
  const named = [...(reach.said.monitors ? reach.monitors : []), ...(reach.said.controls ? reach.controls : [])];
  const problems = [...new Set(named.filter((name) => !states.includes(name)))].map((name) => `"${name}" is not a state of state.yml: an operation monitors and controls states`);
  if (operation.observes && reach.controls.length) problems.push('an observation changes nothing: it controls no state');
  if (!reach.said.monitors) return problems;
  const read = readBy(operation, readable);
  const unreached = ordered(new Set([...read.before, ...read.after]), readable).filter((name) => !reach.monitors.includes(name) && !reach.controls.includes(name));
  return [...problems, ...unreached.map((name) => `it reads "${name}", which it says it neither monitors nor controls`)];
}
