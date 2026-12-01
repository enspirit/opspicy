// What `opspicy upgrade` does to a suite of opspicy 0.6, whose areas were described by areas.yml
// and read by name, `_shared` first, and whose state was said by one state.yml, of no area.
//
//   areas.yml    its areas are the modules of the system: system.yml lists them, as its `modules`,
//                in the order they were read, so that every type is still declared before it is used
//   state.yml    each state is said by the module that keeps it, in its own state.yml: the module
//                whose predicates and functions read it, or whose operations and conditions do,
//                where one alone does; one that none or several read is put in the first, and told
//
// Each citizen is kept as it was written otherwise: its comments, its quotes. What a file said as
// its description, which nothing reads any more, is kept as a comment.
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, YAMLMap, YAMLSeq, isMap, isSeq, parseDocument } from 'yaml';
import type { Node } from 'yaml';
import { written } from './upgrading-state.ts';

interface Done {
  rewritten: string[];
  found: string[];
  unseen: string[];
}

/** What changed from 0.6 and that no file of a suite shows. */
const UNSEEN = [
  'The modules are read in the order system.yml lists them, no longer by name: a type is declared in a module listed before those that use it, and may now be at home where it belongs.',
  '`_shared` is a module as any other: it is listed where it is to be read, and may be called otherwise.',
  'The explorer calls a module what it called an area, in its addresses too: `#module-boards` was `#area-boards`, and `POST /api/runs` takes `{module}` where it took `{area}`. A note a reader took on the page of an area is told at an address that is no more.',
  'Five pages of the explorer are titled and addressed as its menu names them: States, Formal mapping, Dependency analysis, Runs, Review comments. An address kept of one of them leads nowhere.',
];

type Item = YAMLMap<unknown, unknown>;
/** The citizens of a list. What is said above the first of them, which the parser gives to the list, is said above it still, wherever it goes. */
function items(list: unknown): Item[] {
  if (!isSeq(list)) return [];
  const all = list.items.filter(isMap) as Item[];
  if (list.commentBefore && all[0]) {
    all[0].commentBefore = [list.commentBefore, all[0].commentBefore].filter(Boolean).join('\n');
    list.commentBefore = undefined;
  }
  return all;
}
const text = (map: Item, key: string): string => String(map.get(key) ?? '').trim();
const quoted = (names: string[]): string => names.map((name) => `"${name}"`).join(', ');
/** A text nothing reads any more, as a comment. */
const comment = (said: string): string => said.trim().split('\n').map((line) => (line.trim() ? ` ${line.trimEnd()}` : '')).join('\n');

/** A YAML file as it is written, when it is there and reads. */
function documentAt(path: string): Document | null {
  if (!existsSync(path)) return null;
  const document = parseDocument(readFileSync(path, 'utf8'));
  return document.errors.length ? null : document;
}

/** The directories of a specification as opspicy 0.6 read them: `_shared` first, then by name. */
function directoriesOf(root: string): string[] {
  const all = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  return [...all.filter((one) => one === '_shared'), ...all.filter((one) => one !== '_shared')];
}

/** The areas of areas.yml become the modules of system.yml, in the order they were read. */
function listed(root: string): Done {
  const areas = documentAt(join(root, 'areas.yml'));
  if (!areas) return { rewritten: [], found: [], unseen: [] };
  const system = documentAt(join(root, 'system.yml')) ?? (existsSync(join(root, 'system.yml')) ? null : new Document(new YAMLMap()));
  if (!system || (system.contents !== null && !isMap(system.contents))) return { rewritten: [], found: ['specification/system.yml cannot be read: the areas of areas.yml are to be listed in it, as its "modules"'], unseen: [] };
  if (system.contents === null) system.contents = new YAMLMap() as never;
  if (system.has('modules')) return { rewritten: [], found: ['specification/areas.yml is no longer read, and system.yml already lists its "modules": remove it'], unseen: [] };
  const list = isSeq(areas.contents) ? areas.contents : areas.get('areas', true);
  const order = directoriesOf(root);
  const at = (one: Item): number => (order.includes(text(one, 'name')) ? order.indexOf(text(one, 'name')) : order.length);
  const modules = new YAMLSeq();
  modules.items = items(list).map((one, written) => [one, written] as const).sort(([a, first], [b, second]) => at(a) - at(b) || first - second).map(([one]) => one);
  const key = system.createNode('modules');
  const described = isMap(areas.contents) ? areas.get('description') : undefined;
  const found: string[] = [];
  if (typeof described === 'string' && described.trim()) {
    key.commentBefore = comment(described);
    found.push('specification/system.yml: what areas.yml said as its description is a comment above "modules", which nothing reads: say it in the description of the system, or leave it out');
  }
  (system.contents as unknown as Item).items.push(system.createPair(key, modules) as never);
  writeFileSync(join(root, 'system.yml'), written(system));
  rmSync(join(root, 'areas.yml'));
  const names = modules.items.map((one) => text(one as Item, 'name'));
  return { rewritten: [`specification/system.yml: it lists the modules of the system, as its "modules", in the order they are read: ${names.join(', ')}`, 'specification/areas.yml: its areas are the modules of system.yml, and it is removed'], found, unseen: UNSEEN };
}

/** What a module says, as text, without what it only describes: its words, then everything else of it. */
function saidBy(root: string, module: string): { words: string; others: string } {
  const formal = (file: string): string => (existsSync(join(root, module, file)) ? readFileSync(join(root, module, file), 'utf8').replace(/^\s*(?:- )?(?:description|when):.*$/gm, '') : '');
  const filed = ['operations', 'observations'].flatMap((as) => (existsSync(join(root, module, as)) ? readdirSync(join(root, module, as), { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.yml')).map((file) => join(as, file)) : []));
  return { words: ['predicates.yml', 'functions.yml'].map(formal).join('\n'), others: ['conditions.yml', ...filed].map(formal).join('\n') };
}

/** Each state of state.yml is said by the module that keeps it. */
function kept(root: string): Done {
  const state = documentAt(join(root, 'state.yml'));
  if (!state || !isMap(state.contents)) return { rewritten: [], found: existsSync(join(root, 'state.yml')) ? ['specification/state.yml cannot be read: each of its states is to be said by the module that keeps it, in its state.yml'] : [], unseen: [] };
  const modules = directoriesOf(root);
  const listedBy = documentAt(join(root, 'system.yml'))?.get('modules', true);
  const order = [...items(listedBy).map((one) => text(one, 'name')).filter((name) => modules.includes(name)), ...modules.filter((name) => !items(listedBy).some((one) => text(one, 'name') === name))];
  const [first] = order;
  if (first === undefined) return { rewritten: [], found: ['specification/state.yml: a state is said by the module that keeps it, and the specification has no module'], unseen: [] };
  const said = new Map(order.map((module) => [module, saidBy(root, module)]));
  const found: string[] = [];
  const homes = new Map<string, Item[]>();
  for (const one of items(state.get('state', true))) {
    const name = text(one, 'name');
    const item = /^\s*([A-Za-z_]\w*)\s*\(/.exec(text(one, 'item'))?.[1];
    const names = new RegExp(`(?<![\\w.])(?:${[name, ...(item ? [item] : [])].join('|')})(?!\\w)`);
    const reading = (what: 'words' | 'others'): string[] => order.filter((module) => names.test(said.get(module)?.[what] ?? ''));
    const readers = [reading('words'), reading('others')].find((all) => all.length) ?? [];
    const home = readers.length === 1 ? readers[0]! : first;
    if (readers.length !== 1) found.push(`specification/${home}/state.yml: state "${name}" is ${readers.length ? `read by ${readers.join(' and ')}` : 'read by no module'}: it is put in ${home}, the first of them: move it to the state.yml of the module that keeps it`);
    homes.set(home, [...(homes.get(home) ?? []), one]);
  }
  // What the file said above its states, and as its description, is said above the first of the files they go to.
  const above = state.commentBefore ?? state.contents.commentBefore ?? (state.contents.items[0]?.key as Node | undefined)?.commentBefore;
  const described = [above?.split('\n').map((line) => line.replace(/^ /, '')).join('\n'), state.get('description')].filter((one): one is string => typeof one === 'string' && Boolean(one.trim())).join('\n\n');
  const rewritten: string[] = [];
  for (const [at, [module, states]] of [...homes].entries()) {
    const path = join(root, module, 'state.yml');
    const document = documentAt(path) ?? new Document(new YAMLSeq());
    if (!isSeq(document.contents)) {
      found.push(`specification/${module}/state.yml is there, and is no list: ${quoted(states.map((one) => text(one, 'name')))} of state.yml ${states.length === 1 ? 'is' : 'are'} to be said in it`);
      continue;
    }
    // The first of a file is at its top: the empty line that set it apart from the one before is no more.
    if (!document.contents.items.length && states[0]) states[0].spaceBefore = false;
    for (const one of states) document.contents.items.push(one as Node);
    if (at === 0 && described) {
      document.commentBefore = [document.commentBefore, comment(described)].filter(Boolean).join('\n');
      if (typeof state.get('description') === 'string') found.push(`specification/${module}/state.yml: what state.yml said as its description is a comment above it, which nothing reads: say it in the description of the system or of a module, or leave it out`);
    }
    writeFileSync(path, written(document));
    rewritten.push(`specification/${module}/state.yml: the module keeps ${quoted(states.map((one) => text(one, 'name')))}, which state.yml said`);
  }
  if (found.some((one) => one.includes('is no list'))) return { rewritten, found, unseen: [] };
  rmSync(join(root, 'state.yml'));
  return { rewritten: [...rewritten, 'specification/state.yml: each of its states is said by the module that keeps it, and it is removed'], found, unseen: [] };
}

/** Rewrites what a suite of opspicy 0.6 said of its areas and of its state: says what it rewrote, what is left to look at, and what no file shows. */
export function modulesUpgraded(root: string): Done {
  const [modules, state] = [listed(root), kept(root)];
  return { rewritten: [...modules.rewritten, ...state.rewritten], found: [...modules.found, ...state.found], unseen: modules.rewritten.length || state.rewritten.length ? UNSEEN : [] };
}
