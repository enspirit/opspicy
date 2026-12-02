// The counterexamples a type gives: an input of an example, changed so that it is no longer of the
// type of its operation's input, in one way and one only. Every operation refuses what is not of
// its type, a precondition none says, and these show it refused, of every way the type can be
// missed. Made when asked only: they are many. Pure: Elo reads the types, and says what is of one.
//
//   an attribute required left out            .label: left out
//   one the type does not name                .extra: an attribute the type does not name
//   a value of another kind                   .shared: a text for a Bool
//   a constraint broken                       .amount: 0 · .name: a blank text (boards.nameRequired)
//   …of a list among them                     .sharedBy: a list that repeats itself
//
// What is changed is where the example's input has something, when it is said as data. Of an input
// the state gives, which is known when the case runs, it is where the type says something must be.
import { functionCall, parse, typeDef, variable } from '@enspirit/elo';
import type { Constraint, Expr, TypeBinding, TypeExpr } from '@enspirit/elo';
import { Unrunnable } from './finding.ts';
import { applied, readFor } from './meaning.ts';
import { placeholders } from './notation.ts';
import type { Case, Entry, Mutation, Operation, Then } from './suite.ts';

export type { Mutation } from './suite.ts';

type Path = (string | number)[];

/** What is known of the value at a place: the value itself, of an input said as data; or only that the type says something is there. */
type Known = { known: true; value: unknown } | { known: false };

/** How what is at a place goes over the wire: as JSON in the body, or as a text, in the route or in the query of a GET. */
type Wire = 'json' | 'route' | 'query';

const at = (path: Path): string => (path.length ? path.map((part) => `.${part}`).join('') : '.');
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const a = (what: string): string => `${/^[aeiou]/i.test(what) ? 'an' : 'a'} ${what}`;

/** The kinds a value of JSON is of, as a sentence names one. */
function kindOf(value: unknown): string {
  if (typeof value === 'string') return 'text';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'Bool';
  return Array.isArray(value) ? 'list' : 'record';
}

/** A value that breaks a constraint, in a few words: what is wrong with it is what it is. */
function described(value: unknown, was: Known): string {
  if (typeof value === 'string') return value === '' ? 'an empty text' : !value.trim() ? 'a blank text' : `a text of ${value.length} character${value.length === 1 ? '' : 's'}`;
  if (Array.isArray(value)) return value.length === 0 ? 'an empty list' : was.known && Array.isArray(was.value) && value.length === was.value.length * 2 ? 'a list that repeats itself' : `a list of ${value.length}`;
  return JSON.stringify(value) ?? String(value);
}

const TEXTS = ['Date', 'Datetime', 'DateTime', 'Duration', 'Interval', 'String'];
const NUMBERS = ['Int', 'Float', 'Number'];

/** The types of a suite, as Elo reads them, and what it says of a value: of one of them, or not. */
interface Types {
  named(name: string): TypeExpr | undefined;
  /** Whether a value is of a type, as the suite holds an input to one: undressed, so that `"12"` is no Int. */
  accepts(type: TypeExpr, value: unknown): boolean;
}

function typesOf(text: string): Types {
  const tree = parse(`${text}\ntrue`);
  const definitions: TypeBinding[] = tree.type === 'typedef' ? tree.definitions : [];
  const known = new Map<TypeExpr, (value: unknown) => unknown>();
  const dressing = (type: TypeExpr): ((value: unknown) => unknown) => {
    if (!known.has(type)) known.set(type, applied(typeDef([...definitions, { name: 'FuzzedHere', typeExpr: type }], functionCall('FuzzedHere', [variable('_')]))));
    return known.get(type)!;
  };
  const accepts: Types['accepts'] = (type, value) => {
    try {
      return readFor(value, dressing(type)(value)) === null;
    } catch {
      return false;
    }
  };
  return { named: (name) => definitions.find((one) => one.name === name)?.typeExpr, accepts };
}

/** A type as it is, under the names it goes by: what a name of the suite declares, down to what Elo itself knows. */
function resolved(type: TypeExpr, types: Types, seen: string[] = []): TypeExpr {
  if (type.kind !== 'type_ref' || seen.includes(type.name)) return type;
  const declared = types.named(type.name);
  return declared ? resolved(declared, types, [...seen, type.name]) : type;
}

/** What a type is called where it is said: its name, or what it is made as. */
function called(type: TypeExpr): string {
  switch (type.kind) {
    case 'type_ref': return type.name;
    case 'array_type': return 'list';
    case 'type_schema': return 'record';
    case 'subtype_constraint': return called(type.baseType);
    case 'union_type': return type.types.map(called).join('|');
  }
}

/** The kind of what a type holds, under its names and its constraints. */
function heldBy(type: TypeExpr, types: Types): 'text' | 'number' | 'Bool' | 'list' | 'record' | 'any' | 'other' {
  const bare = resolved(type, types);
  switch (bare.kind) {
    case 'array_type': return 'list';
    case 'type_schema': return 'record';
    case 'subtype_constraint': return heldBy(bare.baseType, types);
    case 'union_type': return 'other';
    case 'type_ref': return bare.name === 'Any' ? 'any' : TEXTS.includes(bare.name) ? 'text' : NUMBERS.includes(bare.name) ? 'number' : bare.name === 'Bool' ? 'Bool' : 'other';
  }
}

/** What is tried where a value of another kind is wanted, the likeliest slip first: a text for a number, a list for a text. */
const OTHER_KINDS: Record<ReturnType<typeof heldBy>, unknown[]> = {
  number: ['x', []],
  text: [[], 12, true],
  Bool: ['x', 12],
  list: ['x', 12],
  record: ['x', []],
  other: ['x', 12, true, [], {}],
  any: [],
};

/**
 * What can be said where a value goes: anything, as JSON. A route and a query hold texts: a text,
 * which is not blank in a route, where it would lead to another one; and a number, which is its
 * digits there, so that it breaks a constraint and is of no other kind than a text.
 */
const sayable = (value: unknown, wire: Wire): boolean => wire === 'json' || (typeof value === 'string' && (wire === 'query' || (value.trim() !== '' && value !== '.' && value !== '..'))) || typeof value === 'number';

/** The numbers and the lengths a constraint names: what it holds a value to is around them. */
function namedBy(condition: Expr): number[] {
  const found: number[] = [];
  JSON.stringify(condition, (_key, value: unknown) => {
    if (isRecord(value) && value.type === 'literal' && typeof value.value === 'number') found.push(value.value);
    return value;
  });
  return found;
}

const around = (numbers: number[]): number[] => numbers.flatMap((n) => [n, n - 1, n + 1]);
const LONGEST = 100_000;

/** What is tried against a constraint: values of the kind its type holds, at its edges. */
function tried(held: ReturnType<typeof heldBy>, constraint: Constraint, was: Known): unknown[] {
  const named = namedBy(constraint.condition);
  if (held === 'number') return [...new Set([0, -1, ...around(named), 1, 2 ** 31, -(2 ** 31)])];
  if (held === 'text') return [...new Set(['', '   ', ...around(named).filter((n) => n > 0 && n <= LONGEST).map((n) => 'x'.repeat(n)), 'x'.repeat(300)])];
  if (held === 'list') return [[], ...(was.known && Array.isArray(was.value) && was.value.length ? [[...was.value, ...was.value]] : [])];
  return [];
}

/** A subtype without one of its constraints: what a value is still held to when that one is broken, and no other. */
const without = (type: TypeExpr & { kind: 'subtype_constraint' }, constraint: Constraint): TypeExpr =>
  type.constraints.length === 1 ? type.baseType : { ...type, constraints: type.constraints.filter((one) => one !== constraint) };

interface Walk {
  types: Types;
  found: Mutation[];
}

const given = (path: Path, value: unknown, says: string, label?: string): Mutation => ({ path, gives: { value }, says: `${at(path)}: ${says}`, ...(label ? { label } : {}) });

/** A value of another kind than the type holds, where one can be said. */
function otherKind(type: TypeExpr, path: Path, wire: Wire, walk: Walk): void {
  const value = OTHER_KINDS[heldBy(type, walk.types)].find((one) => (wire === 'json' || typeof one === 'string') && sayable(one, wire) && !walk.types.accepts(type, one));
  if (value !== undefined) walk.found.push(given(path, value, `${a(kindOf(value))} for ${a(called(type))}`));
}

/** The constraints of a type, each broken alone: under its names, and those of the type it constrains. */
function constraints(type: TypeExpr, path: Path, was: Known, wire: Wire, walk: Walk, whole: (inner: TypeExpr) => TypeExpr = (inner) => inner): void {
  const bare = resolved(type, walk.types);
  if (bare.kind !== 'subtype_constraint') return;
  for (const constraint of bare.constraints) {
    const others = whole(without(bare, constraint));
    const value = tried(heldBy(bare, walk.types), constraint, was).find((one) => sayable(one, wire) && walk.types.accepts(others, one) && !walk.types.accepts(whole(bare), one));
    if (value !== undefined) walk.found.push(given(path, value, `${described(value, was)}${constraint.label ? ` (${constraint.label})` : ''}`, constraint.label));
  }
  constraints(bare.baseType, path, was, wire, walk, (inner) => whole({ ...bare, baseType: inner }));
}

/** A name the record does not have, nor its type. */
function unnamed(taken: string[]): string {
  let name = 'extra';
  while (taken.includes(name)) name += '_';
  return name;
}

/** What a record is missed by: an attribute left out, one the type does not name, and each of its attributes missed in turn. */
function record(type: TypeExpr & { kind: 'type_schema' }, path: Path, was: Known, wires: (name: string) => Wire, walk: Walk): void {
  if (was.known && !isRecord(was.value)) return;
  const has = (name: string): boolean => was.known && Object.hasOwn(was.value as object, name);
  for (const { key, typeExpr, optional } of type.properties) {
    const wire = wires(key);
    const there: Known = was.known ? (has(key) ? { known: true, value: (was.value as Record<string, unknown>)[key] } : { known: false }) : { known: false };
    // What fills a part of the route cannot be left out: there would be no route to call.
    if (!optional && wire !== 'route' && (!was.known || has(key))) walk.found.push({ path: [...path, key], leaves: 'out', says: `${at([...path, key])}: left out` });
    if (optional && !has(key)) otherKind(typeExpr, [...path, key], wire, walk);
    else if (!was.known || has(key)) place(typeExpr, [...path, key], there, wire, walk);
  }
  if (type.extras === undefined || type.extras === 'closed') {
    const name = unnamed([...type.properties.map((one) => one.key), ...(was.known ? Object.keys(was.value as object) : [])]);
    walk.found.push(given([...path, name], 'x', 'an attribute the type does not name'));
  }
}

/** Every way the value at a place can miss its type: by its kind, by a constraint, by what it is made of. */
function place(type: TypeExpr, path: Path, was: Known, wire: Wire, walk: Walk): void {
  otherKind(type, path, wire, walk);
  constraints(type, path, was, wire, walk);
  // A text of the wire is made of nothing: a route and a query say no record and no list.
  if (wire !== 'json') return;
  let bare = resolved(type, walk.types);
  while (bare.kind === 'subtype_constraint') bare = resolved(bare.baseType, walk.types);
  if (bare.kind === 'type_schema') record(bare, path, was, () => 'json', walk);
  if (bare.kind === 'array_type' && was.known && Array.isArray(was.value) && was.value.length) place(bare.elementType, [...path, 0], { known: true, value: was.value[0] }, 'json', walk);
}

/**
 * The ways an input can miss the type of its operation, each in one change: of the input an
 * example gives when it is said as data (`{ known: true, value }`), which is then also checked to
 * be refused by the type once changed; or of whatever the state gives it, by the type alone. What
 * the entry takes from the input, in its route or as the query of a `GET`, is a text there: it is
 * changed as a text can be.
 */
export function mutationsOf(types: string, type: string, entry: Entry, was: Known): Mutation[] {
  const all = typesOf(types);
  const declared = all.named(type);
  if (!declared) return [];
  const inRoute = placeholders(entry.path);
  const walk: Walk = { types: all, found: [] };
  const whole: TypeExpr = { kind: 'type_ref', name: type };
  let bare = resolved(declared, all);
  while (bare.kind === 'subtype_constraint') bare = resolved(bare.baseType, all);
  // An input that fills a route, or is the query of a GET, is a record of texts: only what it holds is changed.
  const asRecord = inRoute.length > 0 || entry.method === 'GET';
  if (!asRecord) (otherKind(whole, [], 'json', walk), constraints(declared, [], was, 'json', walk));
  if (bare.kind === 'type_schema') record(bare, [], was, (name) => (inRoute.includes(name) ? 'route' : entry.method === 'GET' ? 'query' : 'json'), walk);
  else if (!asRecord && bare.kind === 'array_type' && was.known && Array.isArray(was.value) && was.value.length) place(bare.elementType, [0], { known: true, value: was.value[0] }, 'json', walk);
  const told = walk.found.filter((one, n, found) => found.findIndex((other) => other.says === one.says) === n);
  return was.known ? told.filter((one) => !all.accepts(whole, mutated(was.value, one))) : told;
}

/**
 * An input, changed: a copy of it, with what the mutation gives where it says, or without what it
 * leaves out. Where the input has nothing to change (the state gave one that has no such place),
 * the case cannot be run, and says so.
 */
export function mutated(input: unknown, mutation: Mutation): unknown {
  const { path } = mutation;
  if (!path.length) return mutation.gives ? mutation.gives.value : input;
  const copy: unknown = input === undefined ? null : JSON.parse(JSON.stringify(input));
  let holder: unknown = copy;
  for (const part of path.slice(0, -1)) holder = isRecord(holder) || Array.isArray(holder) ? (holder as Record<string | number, unknown>)[part] : undefined;
  if (!isRecord(holder) && !Array.isArray(holder)) throw new Unrunnable(`the input has nothing at ${at(path.slice(0, -1))} to change: ${mutation.says}`);
  const last = path[path.length - 1]!;
  if (mutation.gives) (holder as Record<string | number, unknown>)[last] = mutation.gives.value;
  else delete (holder as Record<string | number, unknown>)[last];
  return copy;
}

/**
 * The counterexamples the type of its input gives an operation: an example of it, the first that
 * says its input as data or else its first, with its Background and its actor, and its input
 * changed in one way. Each is for the type, and is refused as the suite says what is not of its
 * type is: with the label of the constraint it breaks as its code, where the type gives it one.
 */
export function fuzzedOf(operation: Operation, types: string, refused: Then): Case[] {
  const examples = operation.cases.filter((kase) => kase.kind === 'example');
  const example = examples.find((kase) => typeof kase.input !== 'string') ?? examples[0];
  if (!operation.input || !example) return [];
  const was: Known = typeof example.input === 'string' ? { known: false } : { known: true, value: example.input };
  return mutationsOf(types, operation.input, operation.entry, was).map((mutation, n) => ({
    kind: 'counterexample',
    name: `${operation.name}/fuzzed/${n + 1}`,
    ...(example.source ? { source: example.source } : {}),
    description: mutation.says,
    for: operation.input,
    given: example.given,
    input: example.input,
    mutation,
    then: { status: refused.status, code: mutation.label ?? refused.code },
    and: [],
    generated: true,
  }));
}
