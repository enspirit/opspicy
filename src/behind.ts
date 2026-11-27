// Whether a formaldef reads behind the front door: the relations of the database, `db`. What
// does is checked in the complete run only, and says so with `(+)`: the fast run reads no
// relation, and a clause that compared nothing with nothing would hold. Pure: Elo's parser is
// asked how the expression reads, and nothing is run.
import { parse } from '@enspirit/elo';
import { bare, definitionsUsed } from './naming.ts';
import type { Definition } from './suite.ts';

type Tree = Record<string, unknown>;
const isTree = (value: unknown): value is Tree => Boolean(value) && typeof value === 'object';

/** Where the relations are, beside the name `db`: in what there was, `old`, and in what was observed, `_.before` and `_.after`. */
const holdsRelations = (node: unknown): boolean =>
  isTree(node) && ((node.type === 'variable' && node.name === 'old') || (node.type === 'member_access' && ['before', 'after'].includes(String(node.property)) && isTree(node.object) && node.object.name === '_'));

/** `fetch(old, 'db')`: the member read by its key. */
const fetchesRelations = (args: unknown): boolean => Array.isArray(args) && holdsRelations(args[0]) && isTree(args[1]) && args[1].type === 'string' && args[1].value === 'db';

/**
 * Whether a tree of Elo reads the relations: it names `db` where nothing it binds itself is called
 * so, or reads it of `old` or of what was observed. As Elo's parser reads it: a member `.db` of
 * anything else, a text and a comment are not it. `_` handed whole to something is not followed.
 */
function reads(node: unknown, bound: ReadonlySet<string>): boolean {
  if (Array.isArray(node)) return node.some((one) => reads(one, bound));
  if (!isTree(node)) return false;
  if (node.type === 'variable') return node.name === 'db' && !bound.has('db');
  if (node.type === 'member_access' && node.property === 'db' && holdsRelations(node.object)) return true;
  if (node.type === 'function_call' && node.name === 'fetch' && fetchesRelations(node.args)) return true;
  if (node.type === 'lambda') return reads(node.body, new Set([...bound, ...(node.params as string[])]));
  if (node.type === 'let') return readsLet(node.bindings as { name: string; value: unknown }[], node.body, bound);
  return Object.values(node).some((child) => reads(child, bound));
}

/** A `let`: each name is bound for those after it, and in its body. */
function readsLet(bindings: { name: string; value: unknown }[], body: unknown, bound: ReadonlySet<string>): boolean {
  let inner = bound;
  for (const one of bindings) {
    if (reads(one.value, inner)) return true;
    inner = new Set([...inner, one.name]);
  }
  return reads(body, inner);
}

/** The same of a text. One Elo cannot read is told elsewhere: here it reads the database if it says the word at all. */
function readsRelations(text: string, given: string[]): boolean {
  try {
    return reads(parse(text), new Set(given));
  } catch {
    return /(?<![\w.])db\b/.test(bare(text));
  }
}

/** Asked once of each text: a predicate is named by many clauses, and each asks again. */
const asked = new Map<string, boolean>();
function relationsRead(text: string, given: string[] = []): boolean {
  const key = `${given.join(',')}\n${text}`;
  if (!asked.has(key)) asked.set(key, readsRelations(text, given));
  return asked.get(key)!;
}

/** Whether an expression reads what only the database shows: itself, or through a predicate or a function it names. */
export function readsDatabase(source: string, definitions: Definition[]): boolean {
  return relationsRead(source) || definitionsUsed(source, definitions).some((one) => relationsRead(one.formaldef, one.parameters));
}
