// What `opspicy upgrade` does (upgrade.ts): rewrites a suite written for an earlier opspicy in
// the form this one reads, in place, and says what it changed. What it rewrites it keeps as it
// was written: its comments, its order, its quotes. Run again, it finds nothing to do.
//
// From 0.1 and 0.2, whose suites are written alike: agents.yml and backgrounds.yml were a list
// each, and so was areas.yml. Each is now a map, of its description and its list (CHANGELOG.md):
// the list is moved under its key, as it was. What it cannot decide, it finds and says: a counterexample whose input
// is not of its operation's type, a description that was a value of the world. What no file shows
// (a script that runs `opspicy` alone, a state an operation changes and does not control) it says too.
//
// From 0.3: state.yml said the routes of the state and, apart, the relations of the database.
// It is one state, which mechanisms observe (upgrading-state.ts).
//
// From 0.6: areas.yml described the areas, read by name, and one state.yml said the state. The
// areas are the modules of system.yml, read in its order, and each says the state it keeps
// (upgrading-modules.ts).
//
// From 0.7: a sentence said its formaldef after it, as `sentence: formaldef`. It says it in its
// long form (upgrading-sentences.ts).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { YAMLMap, isSeq, parseDocument } from 'yaml';
import { misgiven, readSuite } from './files.ts';
import { meaningOf } from './meaning.ts';
import { isForType } from './suite.ts';
import type { Suite } from './suite.ts';
import { modulesUpgraded } from './upgrading-modules.ts';
import { noLongerComplete, sentencesUpgraded } from './upgrading-sentences.ts';
import { stateUpgraded } from './upgrading-state.ts';

/** The files that were a list, and the key their list is now under. */
const LISTS: Record<string, string> = { 'agents.yml': 'agents', 'backgrounds.yml': 'backgrounds' };

/** A file as this opspicy reads it, or nothing when it already is: its list, as it was written, under its key. */
export function upgraded(text: string, key: string): string | null {
  const document = parseDocument(text);
  if (document.errors.length || !isSeq(document.contents)) return null;
  const map = new YAMLMap();
  map.add(document.createPair(key, document.contents));
  // What was said above the list is said above the file, still: the parser gives it to the list,
  // or to its first item.
  const list = document.contents;
  const first = list.items[0] as { commentBefore?: string | null } | undefined;
  document.commentBefore = [document.commentBefore, list.commentBefore, first?.commentBefore].filter(Boolean).join('\n') || null;
  list.commentBefore = undefined;
  if (first) first.commentBefore = undefined;
  (document as { contents: unknown }).contents = map;
  return document.toString();
}

/** What an upgrade did, what it found and cannot decide, which is the suite's to look at, and what changed that no file shows. */
export interface Upgraded {
  rewritten: string[];
  found: string[];
  unseen: string[];
}

/** What changed from 0.2 and that no file of a suite shows: told once, when the suite is rewritten from that form. */
const UNSEEN = [
  '`opspicy` alone now says how it is used: a script that ran it with no argument, for the suite of its directory, runs `opspicy .`.',
  'A case checks what its clauses say, and nothing else: a state that changed and that no clause speaks of is not told. What an operation changes is not said, and not checked.',
  'The explorer goes by the name `system.yml` gives the system, when it gives one: the notes of a reader are kept under the name of the specification, which `--name=` still sets.',
];

/** What `world.yml` says as its `description`, when it says one: in 0.2, a value of the world; now, the text of its page. */
function worldDescribed(root: string): string[] {
  const path = join(root, 'world.yml');
  if (!existsSync(path)) return [];
  const world = parseDocument(readFileSync(path, 'utf8')).toJS() as Record<string, unknown> | null;
  return world && typeof world === 'object' && 'description' in world ? ['specification/world.yml: its "description" was a value of the world; it is now the text the World page leads with, in Markdown, and a formaldef no longer reads it as `world.description`: rename it, if a formaldef reads it'] : [];
}

/**
 * The counterexamples whose input, written as data, is not of the type of their operation's input,
 * and which are for a precondition: in 0.2 they passed, now they violate more than what they are
 * for, and keep the suite from being read. Their input is corrected, or they say `for: <the type>`,
 * where that is what they show: told so here, rather than as what the reading says of them.
 */
function inputsOutOfType(read: Suite): string[] {
  const meaning = meaningOf(read.types);
  const misgivenToo = new Set(read.operations.flatMap((operation) => misgiven(operation, meaning)));
  const unread = read.problems.filter((problem) => !misgivenToo.has(problem));
  if (unread.length) return unread.map((problem) => `it cannot be read: ${problem}`);
  return read.operations.flatMap((operation) =>
    operation.cases.flatMap((kase) => {
      if (!operation.input || typeof kase.input === 'string') return [];
      const misfit = meaning.misfit(operation.input, kase.input);
      const called = `specification/${operation.file}: ${kase.kind} "${kase.description}"`;
      if (isForType(operation, kase)) return misfit ? [] : [`${called}: its input is a ${operation.input}, which it is for: give it one that is not`];
      if (!misfit) return [];
      return [kase.kind === 'example' ? `${called}: its input is not a ${operation.input} (${misfit}): correct it` : `${called}: its input is not a ${operation.input} (${misfit}): correct it, or say \`for: ${operation.input}\` where that is what it shows`];
    }),
  );
}

/** Rewrites the files of a suite that are in an earlier form, and says which it rewrote, and what it found that it cannot decide. */
export function upgrade(suite: string): Upgraded {
  const root = join(suite, 'specification');
  if (!existsSync(root)) throw new Error(`${suite} holds no specification/: nothing to upgrade`);
  const rewritten = Object.entries(LISTS).flatMap(([file, key]) => {
    const path = join(root, file);
    const text = existsSync(path) ? upgraded(readFileSync(path, 'utf8'), key) : null;
    if (text === null) return [];
    writeFileSync(path, text);
    return [`specification/${file}: its list is now under "${key}", beside the description it may say`];
  });
  const state = stateUpgraded(root);
  const modules = modulesUpgraded(root);
  const sentences = sentencesUpgraded(root);
  const read = readSuite(suite);
  // What a suite of an earlier form said its own way is told when it is rewritten from that form, and once.
  return { rewritten: [...rewritten, ...state.rewritten, ...modules.rewritten, ...sentences.rewritten], found: [...(rewritten.length ? worldDescribed(root) : []), ...state.found, ...modules.found, ...sentences.found, ...noLongerComplete(sentences.complete, read), ...inputsOutOfType(read)], unseen: [...(rewritten.length ? UNSEEN : []), ...state.unseen, ...modules.unseen, ...sentences.unseen] };
}
