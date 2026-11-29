// What `opspicy upgrade` does to a suite of opspicy 0.3, whose state.yml said the routes of the
// state and, apart, the relations of the database: it is one state, which mechanisms observe.
//
//   a state      says its route as `web`, no longer as `formaldef`
//   a relation   is the `db` of the state of its name, or a state of its own that the database
//                alone shows
//   an item      a function that finds one item of a state by its key, `board(id)`, is said by
//                the state, as its `item`, and no longer by a functions.yml; a state the database
//                shows, and that no function reads so, is given one after its name
//   a link       an operation that said it monitors or controls a state that is now a collection
//                says the same: the collection and every item of it, `boards, boards(*)`
//
// Each file is kept as it was written otherwise: its comments, its order, its quotes.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as elo } from '@enspirit/elo';
import type { Expr } from '@enspirit/elo';
import { isMap, isScalar, isSeq, parseDocument } from 'yaml';
import type { Document, YAMLMap, YAMLSeq } from 'yaml';
import { signatureOf } from './notation.ts';

interface Done {
  rewritten: string[];
  found: string[];
  unseen: string[];
}

/** What changed from 0.3 and that no file of a suite shows. */
const UNSEEN = [
  'What an example alone also shows, and an input the state gives, no longer say what their operation monitors and controls: only its DomPre, DomPost, ReqPre and ReqPost do. An operation that controlled a state for what a case says of it now says so: `controls: [...]`.',
  'What the database shows is the state: after an example, a row that changed is held against what the operation controls, as what a route tells always was. A run tells `"session(7)" changed, which SignIn does not control`.',
  'What changed is named as narrowly as it is seen, `board(7)`, `board(1).name`: an operation says what it controls as narrowly, `controls: [board(input.id).name]`, and a clause that only said that nothing else moved may go.',
];

/**
 * A document, written as it was: a list said in a line has no space within its brackets, and
 * stays in its line however long it is.
 */
function written(document: Document): string {
  const inLine = (_all: string, key: string, items: string): string => `${key} [${items.split('\n').map((item) => item.trim().replace(/,$/, '')).filter(Boolean).join(', ')}]`;
  return document.toString({ flowCollectionPadding: false }).replace(/^(\s*[\w-]+:)\n\s*\[\n((?:[^\n\]]*\n)+?)\s*\]$/gm, inLine);
}

type Item = YAMLMap<unknown, unknown>;
const text = (map: Item, key: string): string => String(map.get(key) ?? '').trim();
const items = (list: unknown): Item[] => (isSeq(list) ? (list.items.filter(isMap) as Item[]) : []);

/** A YAML file as it is written, when it is there and reads. */
function documentAt(path: string): Document | null {
  if (!existsSync(path)) return null;
  const document = parseDocument(readFileSync(path, 'utf8'));
  return document.errors.length ? null : document;
}

/** What a collection is read whole by, in a formaldef: its name, or its name with what stands for it when nobody is told it. */
const names = (node: Expr, state: string): boolean => (node.type === 'variable' && node.name === state) || (node.type === 'alternative' && node.alternatives[0] !== undefined && names(node.alternatives[0], state));

/** The attribute a lambda finds one item by, `b ~> b.id == id`, given the one thing the function is given. */
function keyFound(lambda: Expr | undefined, given: string): string | null {
  if (lambda?.type !== 'lambda' || lambda.body.type !== 'binary' || lambda.body.operator !== '==') return null;
  const [each = ''] = lambda.params;
  const column = (node: Expr): string | null => (node.type === 'member_access' && node.object.type === 'variable' && node.object.name === each ? node.property : null);
  const isGiven = (node: Expr): boolean => node.type === 'variable' && node.name === given;
  const { left, right } = lambda.body;
  return isGiven(right) ? column(left) : isGiven(left) ? column(right) : null;
}

/** The key a function finds one item of a state by, when that is all it does: `find(boards, b ~> b.id == id)`, or the first of those a filter keeps. */
function findsBy(formaldef: string, given: string[], state: string): string | null {
  if (given.length !== 1) return null;
  try {
    const tree = elo(formaldef);
    const found = tree.type === 'function_call' && tree.name === 'first' && tree.args.length === 1 ? tree.args[0]! : tree;
    if (found.type !== 'function_call' || !['find', 'filter'].includes(found.name) || (found.name === 'filter') !== (found !== tree)) return null;
    return found.args[0] && names(found.args[0], state) ? keyFound(found.args[1], given[0]!) : null;
  } catch {
    return null;
  }
}

/** A function of the suite, where it is written: its file, its document, and its place in its list. */
interface Written {
  file: string;
  document: Document;
  list: YAMLSeq;
  at: Item;
  name: string;
  given: string[];
}

/** The predicates and the functions of every area, each where it is written. */
function wordsOf(root: string): Written[] {
  const areas = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  return areas.flatMap((area) => ['functions.yml', 'predicates.yml'].flatMap((name) => {
    const file = join(area, name);
    const document = documentAt(join(root, file));
    if (!document || !isSeq(document.contents)) return [];
    const list = document.contents;
    return items(list).flatMap((at): Written[] => {
      try {
        const { name: called, parameters } = signatureOf(text(at, 'name'));
        return [{ file, document, list, at, name: called, given: parameters }];
      } catch {
        return [];
      }
    });
  }));
}

/** One of a collection, after its name: `board` of `boards`, `category` of `categories`. */
const one = (name: string): string => (name.endsWith('ies') ? `${name.slice(0, -3)}y` : name.endsWith('s') ? name.slice(0, -1) : `${name}Item`);

/** Says something of a state right after its description. */
function said(document: Document, state: Item, key: string, value: unknown): void {
  const after = state.items.findIndex((pair) => isScalar(pair.key) && pair.key.value === 'description');
  state.items.splice(after + 1, 0, document.createPair(key, value));
}

/**
 * A list of citizens without those of these names, as it was written otherwise: each goes with
 * the comment right above it. Nothing when the file is not written as a list of `- name:` at
 * the margin, or holds nothing else: it is then written anew.
 */
function without(file: string, gone: string[]): string | null {
  const lines = file.split('\n');
  const starts = lines.flatMap((line, at) => (/^- /.test(line) ? [at] : []));
  const cut = new Set<number>();
  for (const name of gone) {
    const at = starts.find((start) => lines[start]!.replace(/\s+/g, '') === `-name:${name.replace(/\s+/g, '')}`);
    if (at === undefined) return null;
    let [first, last] = [at, at + 1];
    while (first > 0 && /^#/.test(lines[first - 1]!)) first--;
    while (last < lines.length && !/^(- |#)/.test(lines[last]!)) last++;
    for (let line = first; line < last; line++) cut.add(line);
  }
  const kept = lines.filter((_line, at) => !cut.has(at)).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '');
  return starts.length > gone.length ? kept : null;
}

/** What a link names, with every item of each collection it names: `boards` is `boards, boards(*)`. */
const widened = (named: string[], collections: string[]): string[] => named.flatMap((name) => (collections.includes(name) && !named.includes(`${name}(*)`) ? [name, `${name}(*)`] : [name]));

/**
 * The links of the operations: one that names a state that is now a collection named everything
 * of it, and says so still, `boards, boards(*)`. Its line is rewritten, and nothing else of its file.
 */
function linksUpgraded(root: string, collections: string[]): string[] {
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((file) => /[\\/](operations|observations)[\\/][^\\/]+\.yml$/.test(file)).sort();
  return files.flatMap((file) => {
    const before = readFileSync(join(root, file), 'utf8');
    const after = before.replace(/^(monitors|controls):([ \t]*)\[([^\]\n]*)\]/gm, (_all, key: string, space: string, said: string) => `${key}:${space}[${widened(said.split(',').map((one) => one.trim()).filter(Boolean), collections).join(', ')}]`);
    if (after !== before) writeFileSync(join(root, file), after);
    return after !== before ? [`specification/${file}: what it monitors and controls of a collection is said as it was meant, the collection and every item of it`] : [];
  });
}

/** Rewrites the state of a suite of opspicy 0.3, and what follows from it: says what it rewrote, what is left to look at, and what no file shows. */
export function stateUpgraded(root: string): Done {
  const document = documentAt(join(root, 'state.yml'));
  const states = items(document?.get('state', true));
  const relations = items(document?.get('relations', true));
  if (!document || !isMap(document.contents) || (!relations.length && !states.some((state) => state.has('formaldef')) && !document.has('relations'))) return { rewritten: [], found: [], unseen: [] };
  const words = wordsOf(root);
  const taken = new Set([...states.map((state) => text(state, 'name')), ...relations.map((relation) => text(relation, 'name')), ...words.map((word) => word.name)]);
  const [found, rewritten, touched]: [string[], string[], Set<Written>] = [[], ['specification/state.yml: each state says what observes it, its route as "web" and its table as "db", and a collection its item'], new Set()];
  if (!isSeq(document.get('state', true))) document.set('state', document.createNode([]));
  const list = document.get('state', true) as YAMLSeq;
  for (const state of states) {
    const route = state.items.find((pair) => isScalar(pair.key) && pair.key.value === 'formaldef');
    if (route && isScalar(route.key)) route.key.value = 'web';
    const name = text(state, 'name');
    const word = words.find((each) => findsBy(text(each.at, 'formaldef'), each.given, name));
    if (!word) continue;
    said(document, state, 'item', `${word.name}(${findsBy(text(word.at, 'formaldef'), word.given, name)})`);
    word.list.items.splice(word.list.items.indexOf(word.at), 1);
    touched.add(word);
  }
  for (const relation of relations) {
    const name = text(relation, 'name');
    const key = (relation.toJSON() as { key?: unknown[] }).key ?? [];
    const existing = states.find((state) => text(state, 'name') === name);
    // A relation that is no state yet becomes one as it was written, its comments and its place among the others kept.
    const state = existing ?? relation;
    if (!existing) list.add(relation);
    if (!state.has('item')) {
      const item = taken.has(one(name)) ? `${one(name)}Kept` : one(name);
      taken.add(item);
      said(document, state, 'item', `${item}(${key.join(', ')})`);
      found.push(`specification/state.yml: state "${name}": its item is called "${item}", after its name: call it as the suite would, and say a function that reads one so no longer`);
    }
    const known = signatureOf(text(state, 'item')).parameters;
    if (String(known) !== String(key)) found.push(`specification/state.yml: state "${name}": its item is known by its ${known.join(', ')}, and its rows by their ${key.join(', ')}: "db" says, as its "key", the columns that hold the ${known.join(', ')} of the item`);
    const shown = document.createNode({}) as Item;
    for (const said of ['table', 'key', 'attributes']) {
      const pair = relation.items.find((each) => isScalar(each.key) && each.key.value === said);
      if (pair && (said !== 'key' || String(known) !== String(key))) shown.items.push(pair as never);
      relation.delete(said);
    }
    state.add(document.createPair('db', shown));
  }
  document.delete('relations');
  writeFileSync(join(root, 'state.yml'), written(document));
  for (const file of new Set([...touched].map((word) => word.file))) {
    const gone = [...touched].filter((word) => word.file === file);
    writeFileSync(join(root, file), without(readFileSync(join(root, file), 'utf8'), gone.map((word) => text(word.at, 'name'))) ?? (gone[0]!.list.items.length ? written(gone[0]!.document) : '[]\n'));
    rewritten.push(`specification/${file}: ${gone.map((word) => `"${word.name}"`).join(', ')} ${gone.length === 1 ? 'is' : 'are'} said by the state, as the item of a collection`);
  }
  const collections = items(document.get('state', true)).filter((state) => state.has('item')).map((state) => text(state, 'name'));
  const whole = items(document.get('state', true)).filter((state) => !state.has('item')).map((state) => text(state, 'name'));
  if (whole.length) found.push(`specification/state.yml: ${whole.map((name) => `"${name}"`).join(', ')} say${whole.length === 1 ? 's' : ''} no item, and ${whole.length === 1 ? 'is' : 'are'} read whole: one that is a collection says what an item of it is known by, as in \`item: board(id)\``);
  return { rewritten: [...rewritten, ...linksUpgraded(root, collections)], found, unseen: UNSEEN };
}
