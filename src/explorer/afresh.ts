// What was made of a suite on disk, kept for as long as the disk says the same.
//
// A served explorer reads its suite at each asking, so that what was just edited is what is shown
// and what is run. Reading a suite takes seconds once it has some size, and between most askings
// nothing changed. So what is asked of the disk each time is what its files are (their names,
// their times, their sizes), which takes a moment, and a suite is read again only when that is no
// longer what it was: an edited file still shows at the next request.
import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SPECIFICATION, readSuite } from '../files.ts';
import type { Suite } from '../suite.ts';

/** What one path is now, without reading it: a file by its time and its size, a directory by everything under it, what is not there by its absence. */
function stamps(path: string): string[] {
  const told = statSync(path, { throwIfNoEntry: false });
  if (!told) return [`${path} ·`];
  if (!told.isDirectory()) return [`${path} ${told.mtimeMs} ${told.size}`];
  return [`${path}/`, ...readdirSync(path).sort().flatMap((name) => stamps(join(path, name)))];
}

/** What is at these paths now, as one text that differs once a file under them is edited, added or removed. A path that is not said is not looked at. */
export const stampOf = (...paths: (string | undefined)[]): string => paths.flatMap((path) => (path === undefined ? [] : stamps(path))).join('\n');

/**
 * What `make` gives, made again only when the stamp is no longer what it was when it was made.
 * The stamp is taken first: what changes while it is being made is made again at the next asking.
 * What could not be made is not kept, and is tried again.
 */
export function kept<T>(stamp: () => string, make: () => T): () => T {
  let last: { stamp: string; made: T } | null = null;
  return () => {
    const now = stamp();
    if (last?.stamp !== now) last = { stamp: now, made: make() };
    return last.made;
  };
}

const suites = new Map<string, () => Suite>();

/** The suite of a directory, read again only when its specification is no longer what it was on disk. */
export function suiteAt(root: string): Suite {
  const at = resolve(root);
  const read = suites.get(at) ?? kept(() => stampOf(join(at, SPECIFICATION)), () => readSuite(root));
  suites.set(at, read);
  return read();
}
