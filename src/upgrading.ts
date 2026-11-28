// What `opspicy upgrade` does (upgrade.ts): rewrites a suite written for an earlier opspicy in
// the form this one reads, in place, and says what it changed. What it rewrites it keeps as it was written: its comments, its order, its
// quotes. Run again, it finds nothing to do.
//
// From 0.2: areas.yml, agents.yml and backgrounds.yml were a list each. Each is now a map, of its
// description and its list (README, CHANGELOG.md): the list is moved under its key, as it was.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { YAMLMap, isSeq, parseDocument } from 'yaml';

/** The files that were a list, and the key their list is now under. */
const LISTS: Record<string, string> = { 'areas.yml': 'areas', 'agents.yml': 'agents', 'backgrounds.yml': 'backgrounds' };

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

/** Rewrites the files of a suite that are in an earlier form; says which it rewrote. */
export function upgrade(suite: string): string[] {
  const root = join(suite, 'specification');
  if (!existsSync(root)) throw new Error(`${suite} holds no specification/: nothing to upgrade`);
  return Object.entries(LISTS).flatMap(([file, key]) => {
    const path = join(root, file);
    const text = existsSync(path) ? upgraded(readFileSync(path, 'utf8'), key) : null;
    if (text === null) return [];
    writeFileSync(path, text);
    return [`specification/${file}: its list is now under "${key}", beside the description it may say`];
  });
}
