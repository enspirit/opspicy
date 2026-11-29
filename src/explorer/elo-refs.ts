// The names of a formaldef that lead to a citizen of the suite, as Elo's parser reads them. Pure.
//
// Elo's parser says where each expression stands (`parse(source, { locations: true })`), so a
// name is resolved from the tree: a free name, a member of `old`, of `seenBy.<actor>` or of `db`
// (a state or the item of one, as that mechanism shows it),
// a type a value is given to. What the expression binds (a lambda's parameters, a `let`'s names)
// is not the citizen of the same name, inside that scope only. A member and a record key are never
// a citizen. A type of a declaration has no position in the tree: it is found among the words of
// the code, outside texts and comments, and never where a key or a declared name stands.
import { parse, splitProgramHeader } from '@enspirit/elo';
import type { Expr, SourceLocation, TypeExpr } from '@enspirit/elo';
import { RESERVED } from '../naming.ts';
import type { Model } from '../suite.ts';
import { idOf } from './wiki.ts';

/** What a name in Elo may lead to: the anchors of the citizens of the suite, by name, without `#`. */
export interface Refs {
  /** Predicates, functions, states and their items: what a formaldef names bare, and after `old.` or `seenBy.<actor>.`. */
  names: Map<string, string>;
  types: Map<string, string>;
  /** The states the database shows, and their items: what a formaldef names after `db.`. */
  relations: Map<string, string>;
  actors: Map<string, string>;
}

/** Whose formaldef is shown: the anchor of the citizen itself, and the parameters it is given. */
export interface About {
  self?: string;
  given?: string[];
}

/** A name of the text that leads to a citizen: where it starts, how long it is, and its anchor. Called, when it is what a call names: a function of Elo's own is then no citizen (elo.ts). */
export interface Ref {
  at: number;
  length: number;
  anchor: string;
  called?: boolean;
}

/** A word of the code, outside texts and comments, and where it starts. */
export interface Word {
  at: number;
  text: string;
}

/** The anchors of the citizens a formaldef may name, from what a suite says. */
/** An item leads to the state it is one of. */
const items = (state: Model['state']): [string, string][] => state.flatMap((one): [string, string][] => (one.item ? [[one.item.name, idOf('state', one.name)]] : []));

export function refsOf(model: Model): Refs {
  const by = (kind: string, names: string[]): [string, string][] => names.map((name) => [name, idOf(kind, name)]);
  const definitions: [string, string][] = model.definitions.map((one) => [one.name, idOf(one.kind, one.name)]);
  return {
    names: new Map([...by('state', model.state.map((one) => one.name)), ...items(model.state.filter((one) => one.web)), ...definitions]),
    types: new Map(by('type', model.types.map((one) => one.name))),
    relations: new Map([...by('state', model.state.filter((one) => one.db).map((one) => one.name)), ...items(model.state.filter((one) => one.db))]),
    actors: new Map(by('actor', model.actors.map((one) => one.name))),
  };
}

/** What is never a citizen, whatever the suite calls its own: the names of the moment, and `_`. */
const UNLINKED = new Set([...RESERVED, '_']);

type Scope = ReadonlySet<string>;
const bind = (scope: Scope, names: string[]): Scope => new Set([...scope, ...names]);

/** What `old`, `seenBy`, `seenBy.<actor>` and `db` are, where the expression does not bind them. */
type Root = 'old' | 'seenBy' | 'view' | 'db' | null;

/** What a walk through the tree finds: names where the tree says, types by their name, and where a type is declared. */
interface Found {
  refs: Refs;
  located: { loc: SourceLocation; name: string; anchor: string; called: boolean }[];
  types: Set<string>;
  declared: SourceLocation[];
}

/** The tree of a text, a bare expression or type declarations, with positions; nothing when Elo cannot read it. */
function treeOf(text: string): Expr | null {
  try {
    const header = splitProgramHeader(text);
    const declarations = header.typeDefs.length > 0 && header.body.replace(/#[^\n]*/g, '').trim() === '';
    return parse(declarations ? `${text}\nnull` : text, { locations: true });
  } catch {
    return null;
  }
}

/** The names of a text that lead to a citizen, in the order of the text: none when Elo cannot read it. */
export function refsIn(text: string, words: Word[], refs: Refs, about: About = {}): Ref[] {
  const tree = treeOf(text);
  if (!tree) return [];
  const found: Found = { refs, located: [], types: new Set(), declared: [] };
  walk(tree, new Set(about.given ?? []), found);
  const offset = offsetsOf(text);
  const declared = new Set(found.declared.map(offset));
  const located = found.located.map(({ loc, name, anchor, called }) => ({ at: offset(loc), length: name.length, anchor, name, called })).filter((one) => isWordAt(text, one.name, one.at));
  const typed = words.filter((word) => found.types.has(word.text) && !declared.has(word.at) && !/^\s*:/.test(text.slice(word.at + word.text.length)));
  const all: Ref[] = [...located, ...typed.map((word) => ({ at: word.at, length: word.text.length, anchor: refs.types.get(word.text) ?? '' }))];
  const once = [...new Map(all.filter((one) => one.anchor !== about.self).map(({ at, length, anchor, called }) => [at, { at, length, anchor, ...(called ? { called } : {}) }])).values()];
  return once.sort((a, b) => a.at - b.at);
}

/** A position of the tree as an offset in the text: lines and columns count from 1. */
function offsetsOf(text: string): (loc: SourceLocation) => number {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
  return (loc) => (starts[loc.line - 1] ?? text.length) + loc.column - 1;
}

/** Whether the name the tree places is the whole word written there: a position that says otherwise links nothing. */
const isWordAt = (text: string, name: string, at: number): boolean => text.startsWith(name, at) && !/\w/.test(text.charAt(at - 1)) && !/\w/.test(text.charAt(at + name.length));

function note(found: Found, loc: SourceLocation | undefined, name: string, anchor: string | undefined, called = false): void {
  if (loc && anchor) found.located.push({ loc, name, anchor, called });
}

function walk(node: Expr, scope: Scope, found: Found): void {
  const { refs } = found;
  if (node.type === 'variable' && !scope.has(node.name) && !UNLINKED.has(node.name)) note(found, node.loc, node.name, refs.names.get(node.name));
  if (node.type === 'function_call' && !scope.has(node.name)) note(found, node.loc, node.name, refs.names.get(node.name) ?? refs.types.get(node.name), true);
  if (node.type === 'member_access') member(node.object, node.property, node.loc, scope, found);
  if (node.type === 'lambda') return walk(node.body, bind(scope, node.params), found);
  if (node.type === 'let') return walkLet(node.bindings, node.body, scope, found);
  if (node.type === 'typedef') return walkTypes(node.definitions, node.body, scope, found);
  for (const child of childrenOf(node)) walk(child, scope, found);
}

/** A `let`: each name is bound for the ones after it, and in its body. */
function walkLet(bindings: { name: string; value: Expr }[], body: Expr, scope: Scope, found: Found): void {
  let inner = scope;
  for (const one of bindings) {
    walk(one.value, inner, found);
    inner = bind(inner, [one.name]);
  }
  walk(body, inner, found);
}

/** Type declarations: their names are bound, where they are declared is no reference, and the types they name are found by name. */
function walkTypes(definitions: { name: string; typeExpr: TypeExpr; loc?: SourceLocation }[], body: Expr, scope: Scope, found: Found): void {
  const inner = bind(scope, definitions.map((one) => one.name));
  for (const one of definitions) {
    if (one.loc) found.declared.push(one.loc);
    walkType(one.typeExpr, inner, found);
  }
  walk(body, inner, found);
}

function walkType(type: TypeExpr, scope: Scope, found: Found): void {
  if (type.kind === 'type_ref' && !scope.has(type.name) && found.refs.types.has(type.name)) found.types.add(type.name);
  if (type.kind === 'type_schema') for (const one of type.properties) walkType(one.typeExpr, scope, found);
  if (type.kind === 'type_schema' && typeof type.extras === 'object') walkType(type.extras, scope, found);
  if (type.kind === 'array_type') walkType(type.elementType, scope, found);
  if (type.kind === 'union_type') for (const one of type.types) walkType(one, scope, found);
  if (type.kind !== 'subtype_constraint') return;
  walkType(type.baseType, scope, found);
  for (const one of type.constraints) walk(one.condition, bind(scope, [type.variable]), found);
}

/** A member: a citizen after `old.`, `seenBy.<actor>.` and `db.`, an actor after `seenBy.`, and nothing else. */
function member(object: Expr, property: string, loc: SourceLocation | undefined, scope: Scope, found: Found): void {
  const root = rootOf(object, scope);
  const { names, actors, relations } = found.refs;
  const anchor = root === 'old' || root === 'view' ? names.get(property) : root === 'seenBy' ? actors.get(property) : root === 'db' ? relations.get(property) : undefined;
  note(found, loc, property, anchor);
}

function rootOf(node: Expr, scope: Scope): Root {
  if (node.type === 'variable') return scope.has(node.name) ? null : node.name === 'old' || node.name === 'seenBy' || node.name === 'db' ? node.name : null;
  if (node.type !== 'member_access') return null;
  const of = rootOf(node.object, scope);
  if (of === 'seenBy') return 'view';
  if (of !== 'old' && of !== 'view') return null;
  return node.property === 'db' ? 'db' : node.property === 'seenBy' && of === 'old' ? 'seenBy' : null;
}

function childrenOf(node: Expr): Expr[] {
  switch (node.type) {
    case 'binary': return [node.left, node.right];
    case 'unary': return [node.operand];
    case 'if': return [node.condition, node.then, node.else];
    case 'function_call': return node.args;
    case 'apply': return [node.fn, ...node.args];
    case 'member_access': return [node.object];
    case 'object': return node.properties.map((one) => one.value);
    case 'array': return node.elements;
    case 'alternative': return node.alternatives;
    case 'guard': return [...node.constraints.map((one) => one.condition), node.body];
    default: return [];
  }
}
