// A state variable, as an operation names what it monitors and controls, and as a run names what
// changed. Pure.
//
// The state is made of variables (state.yml). A collection says its item, and is then named four
// ways, from the widest to the narrowest; a variable that is no collection, two:
//
//   boards               the collection: which boards there are, and in what order
//   boards(*)            every board: each as `board(id)` is
//   boards(*).count      one attribute, of every board
//   board(input.id)      one board: whether it is there, and everything of it
//   board(input.id).name one attribute of one board
//   me, me.language      a variable that is no collection, whole; one attribute of it
//
// What an item is known by is said in Elo, of what the operation is given, answers and knows of
// the world: `board(output.id)`, `balance(me)`. It is decided when a case runs, never from the state.
// A key that gives a list names each of them: `balance(input.sharedBy)`.
import { parse } from '@enspirit/elo';
import type { Expr } from '@enspirit/elo';
import type { StateVariable } from './suite.ts';

/** A variable as a link names it: the collection or the value, one item of it, or every item; and one attribute, when it names one. */
export interface Ref {
  variable: string;
  of: 'whole' | 'item' | 'every';
  /** Of an item: what it is known by, each an expression in Elo. */
  key?: string[];
  attribute?: string;
}

const quoted = (text: string): string => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/**
 * An expression as Elo reads it again, for those a key is made of: names, members, calls, and the
 * plain values. Nothing when it is made of anything else (a lambda, a `let`, a date): such a key
 * is not one a link can say.
 */
export function unparsed(node: Expr): string | null {
  const all = (nodes: Expr[]): string[] | null => {
    const texts = nodes.map(unparsed);
    return texts.every((text) => text !== null) ? (texts as string[]) : null;
  };
  const join = (nodes: Expr[], write: (texts: string[]) => string): string | null => {
    const texts = all(nodes);
    return texts ? write(texts) : null;
  };
  switch (node.type) {
    case 'literal': return String(node.value);
    case 'null': return 'null';
    case 'string': return quoted(node.value);
    case 'variable': return node.name;
    case 'member_access': return join([node.object], ([object]) => `${object}.${node.property}`);
    case 'function_call': return join(node.args, (args) => `${node.name}(${args.join(', ')})`);
    case 'binary': return join([node.left, node.right], ([left, right]) => `(${left} ${node.operator} ${right})`);
    case 'unary': return join([node.operand], ([operand]) => `(${node.operator}${operand})`);
    case 'array': return join(node.elements, (elements) => `[${elements.join(', ')}]`);
    default: return null;
  }
}

/** A value as Elo writes it: what a key was, when a case ran. */
export const valueText = (value: unknown): string => (typeof value === 'string' ? quoted(value) : JSON.stringify(value) ?? 'null');

/** A reference as it is written. */
export function refText(ref: Ref, key: string[] | undefined = ref.key): string {
  const attribute = ref.attribute ? `.${ref.attribute}` : '';
  if (ref.of === 'every') return `${ref.variable}(*)${attribute}`;
  return ref.of === 'item' ? `${ref.variable}(${(key ?? []).join(', ')})${attribute}` : `${ref.variable}${attribute}`;
}

/** The variables of a suite, as a reference finds them: by their name, and a collection by the name of its item too. */
export interface Variables {
  state: Pick<StateVariable, 'name' | 'item'>[];
}

const itemOf = ({ state }: Variables, name: string) => state.find((one) => one.item?.name === name);
const named = ({ state }: Variables, name: string) => state.find((one) => one.name === name);

/** How a reference is written with the names of the suite: an item by the name of its item, `board(1)`, anything else by the variable's. */
export function shown(ref: Ref, variables: Variables, key: string[] | undefined = ref.key): string {
  const item = named(variables, ref.variable)?.item?.name;
  return ref.of === 'item' && item ? refText({ ...ref, variable: item }, key) : refText(ref, key);
}

/** The keys of `board(input.id, 'x')`, each as Elo reads it again; throws when Elo cannot read them. */
function keysOf(inner: string): string[] {
  const tree = parse(`the_item(${inner})`);
  const args = tree.type === 'function_call' ? tree.args : [];
  return args.map((one) => {
    const text = unparsed(one);
    if (text === null) throw new Error('a key is said with names, members, calls and plain values');
    return text;
  });
}

const FORMS = 'as in "boards", "boards(*)", "boards(*).count", "board(input.id)" or "board(input.id).name"';

/** A reference as a file says it, under the variables of the suite. Throws what is wrong with it, in a line. */
export function refOf(text: string, variables: Variables): Ref {
  const [, name = '', inner, attribute] = text.match(/^\s*([A-Za-z_]\w*)\s*(?:\((.*)\))?\s*(?:\.\s*([A-Za-z_]\w*))?\s*$/s) ?? [];
  if (!name) throw new Error(`"${text}" names no state variable: ${FORMS}`);
  const [variable, collection] = [named(variables, name), itemOf(variables, name)];
  const more = attribute ? { attribute } : {};
  if (collection) {
    if (inner === undefined) throw new Error(`"${text}": "${name}" is one item of ${collection.name}, known by its ${collection.item!.key.join(', ')}: "${name}(${collection.item!.key.join(', ')})"`);
    if (inner.trim() === '*') throw new Error(`"${text}": every item of ${collection.name} is "${collection.name}(*)"`);
    const key = attempt(() => keysOf(inner), (why) => `"${text}": ${why}`);
    if (key.length !== collection.item!.key.length) throw new Error(`"${text}": ${a(name)} is known by its ${collection.item!.key.join(', ')}`);
    return { variable: collection.name, of: 'item', key, ...more };
  }
  if (!variable) throw new Error(`"${text}": "${name}" is not a state variable of state.yml, nor the item of one`);
  if (inner === undefined) {
    if (attribute && variable.item) throw new Error(`"${text}": ${name} is a collection, and an attribute is one of its items': "${name}(*).${attribute}", or "${variable.item.name}(…).${attribute}"`);
    return { variable: name, of: 'whole', ...more };
  }
  if (inner.trim() !== '*') throw new Error(`"${text}": ${variable.item ? `one item of ${name} is "${variable.item.name}(${variable.item.key.join(', ')})", and every item "${name}(*)"` : `${name} is no collection: state.yml says no item of it`}`);
  if (!variable.item) throw new Error(`"${text}": ${name} is no collection: state.yml says no item of it`);
  return { variable: name, of: 'every', ...more };
}

const a = (what: string): string => `${/^[aeiou]/i.test(what) ? 'an' : 'a'} ${what}`;

function attempt<T>(read: () => T, told: (why: string) => string): T {
  try {
    return read();
  } catch (error) {
    throw new Error(told(String(error instanceof Error ? error.message : error).split('\n')[0] ?? ''));
  }
}

const sameKey = (a: Ref, b: Ref): boolean => JSON.stringify(a.key ?? []) === JSON.stringify(b.key ?? []);
const reaches = (wide: Ref, narrow: Ref): boolean => !wide.attribute || wide.attribute === narrow.attribute;

/**
 * Whether a reference covers another: what the second names, the first names too. `boards(*)` is
 * every `board(id)`, and an item is every attribute of it; the collection itself, `boards`, is
 * which items there are and their order, and covers nothing of what an item is. Two items are the
 * same when their keys are said in the same words.
 */
export function covers(wide: Ref, narrow: Ref): boolean {
  if (wide.variable !== narrow.variable) return false;
  if (wide.of === 'whole') return narrow.of === 'whole' && reaches(wide, narrow);
  if (narrow.of === 'whole') return false;
  if (wide.of === 'every') return reaches(wide, narrow);
  return narrow.of === 'item' && sameKey(wide, narrow) && reaches(wide, narrow);
}

/** The references of a list that no other of the list covers, each once, in the order of the state. */
export function narrowed(refs: Ref[], variables: Variables): Ref[] {
  const texts = refs.map((ref) => refText(ref));
  const once = refs.filter((_ref, at) => texts.indexOf(texts[at]!) === at);
  const kept = once.filter((ref) => !once.some((other) => other !== ref && covers(other, ref)));
  const rank = (ref: Ref): number => variables.state.findIndex((one) => one.name === ref.variable) * 3 + ['whole', 'every', 'item'].indexOf(ref.of);
  return kept.map((ref, at) => ({ ref, at })).sort((a, b) => rank(a.ref) - rank(b.ref) || a.at - b.at).map(({ ref }) => ref);
}

/**
 * What changed of a variable, between two observations: an item that is there and was not, or was
 * and is no more; the order of the items; an attribute of an item, or of a variable that is no
 * collection; or the variable whole, where it has no parts to name.
 */
export interface Change {
  variable: string;
  what: 'item' | 'order' | 'attribute' | 'whole';
  /** Of an item, and of an attribute of one: what it is known by. */
  key?: unknown[];
  attribute?: string;
  /** It was told to nobody before the call, or after it: what changed is whether it is seen. */
  unseen?: boolean;
}

/** A reference whose keys were decided for a case: the items they name. A key that could not be decided names none, and covers nothing. */
export interface Decided extends Ref {
  keyed?: unknown[][] | null;
}

/**
 * A key as a text: what two keys are the same by. One mechanism tells a number where another tells
 * the text of it (a row of number 7, an item of key "7"), and both name one item, as Elo reads `7 == '7'`.
 */
export const keyText = (key: unknown[]): string => JSON.stringify(key.map(String));

const isPlain = (value: unknown): boolean => ['string', 'number', 'boolean'].includes(typeof value);

/**
 * The items a key names, from what each part of it gave: one item, or one for each of those a
 * part lists, `balance(input.sharedBy)`; of a key of several parts, one for each way to take one
 * of each. Nothing when a part gave nothing that names an item.
 */
export function itemsNamed(parts: unknown[]): unknown[][] | null {
  let keys: unknown[][] = [[]];
  for (const part of parts) {
    const each = Array.isArray(part) ? part : [part];
    if (!each.every(isPlain)) return null;
    keys = keys.flatMap((key) => each.map((one) => [...key, one]));
  }
  return keys;
}

const sameValues = (a: unknown[][] | null | undefined, b: unknown[] | undefined): boolean => (a ?? []).some((key) => keyText(key) === keyText(b ?? []));

/** Whether a reference covers what changed. */
export function allows(ref: Decided, change: Change): boolean {
  if (ref.variable !== change.variable) return false;
  const attribute = !ref.attribute || (change.what === 'attribute' && ref.attribute === change.attribute);
  if (ref.of === 'whole') return change.key === undefined ? attribute : !ref.attribute && change.what !== 'attribute';
  if (change.what === 'order' || change.what === 'whole' || change.key === undefined) return false;
  return attribute && (ref.of === 'every' || sameValues(ref.keyed, change.key));
}

/** What changed, as a reference names it: `board(7)`, `board(1).name`, `boards`, `me.language`. */
export function changeText(change: Change, variables: Variables): string {
  const item = named(variables, change.variable)?.item?.name ?? change.variable;
  const attribute = change.attribute ? `.${change.attribute}` : '';
  return change.key ? `${item}(${change.key.map(valueText).join(', ')})${attribute}` : `${change.variable}${attribute}`;
}
