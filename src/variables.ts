
// A state variable, as a formaldef reads it and as a link or a key names it. Pure.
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
import type { Expr } from '@enspirit/elo';
import type { StateVariable } from './suite.ts';

/** A variable as a formaldef reads it: the collection or the value, one item of it, or every item; and one attribute, when it reads one. */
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

const named = ({ state }: Variables, name: string) => state.find((one) => one.name === name);

/** How a reference is written with the names of the suite: an item by the name of its item, `board(1)`, anything else by the variable's. */
export function shown(ref: Ref, variables: Variables, key: string[] | undefined = ref.key): string {
  const item = named(variables, ref.variable)?.item?.name;
  return ref.of === 'item' && item ? refText({ ...ref, variable: item }, key) : refText(ref, key);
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
