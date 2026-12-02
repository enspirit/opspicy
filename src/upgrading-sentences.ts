// What `opspicy upgrade` does to a suite of opspicy 0.7, where a sentence said its formaldef
// after it, `- (x) it has a name: "!isBlank(input.name)"`: it says it in its long form.
//
//   - description: it has a name
//     formaldef: "!isBlank(input.name)"
//
// Of the clauses of an operation, of what a case alone also shows (`and`), and of a
// conditions.yml. The mark goes: a long form says none, and is what its formaldef makes of it.
// A sentence alone, which says no formaldef of its own, is left as it is, with its mark.
//
// One thing a mark said is lost with it: `(+)` on a formaldef that reads no database, which kept
// it for the complete run by choice. In its long form it is checked in the fast run too, and
// that is told, with how it is kept: as a condition, which a sentence alone says with `(+)`.
//
// Each file keeps the rest of its text: the formaldef as it was written, in a line or in a
// block, the comments, the order, the quotes.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMap, isScalar, isSeq, parseDocument, stringify } from 'yaml';
import type { Document } from 'yaml';
import { marked } from './notation.ts';
import { SAID, TRIGGER, sameSentence } from './suite.ts';
import type { Suite } from './suite.ts';

/** A sentence that said `(+)`, and the file it is in, from the specification. */
export interface Complete {
  file: string;
  description: string;
}

interface Done {
  rewritten: string[];
  found: string[];
  unseen: string[];
  /** The sentences that said `(+)` with their formaldef, and say no mark any more. */
  complete: Complete[];
}

/** What changed from 0.7 and that no file of a suite shows. */
const UNSEEN = [
  'A sentence in its long form says no mark: it is checked when it has a formaldef, its own or a condition\'s, in the complete run only when that reads the database, and told when it has none. `(x)`, `(+)` and `( )` are said before a sentence alone, which a condition decides or nothing does.',
];

const CASES = ['examples', 'counterexamples'];

/** The lists of sentences of a file: a conditions.yml is one, and an operation has its clauses, and what each of its cases also shows. */
function listsOf(document: Document, conditions: boolean): unknown[] {
  if (conditions) return [document.contents];
  if (!isMap(document.contents)) return [];
  const cases = CASES.flatMap((key) => {
    const list = document.get(key, true);
    return isSeq(list) ? list.items.filter(isMap) : [];
  });
  return [...SAID.map((kind) => document.get(kind, true)), ...cases.map((kase) => kase.get('and', true))];
}

/** A sentence as the value of `description`, in a line: as YAML writes it, quoted where it must be, and always within braces. */
function scalar(sentence: string, flow: boolean): string {
  const plain = stringify({ description: sentence }, { lineWidth: 0 }).trimEnd().replace(/^description: /, '');
  return flow || plain.includes('\n') ? JSON.stringify(sentence) : plain;
}

interface Edit {
  from: number;
  to: number;
  text: string;
  /** The sentence, when it said `(+)`. */
  complete?: string;
}

/** The sentence that says its formaldef after it, where an item of a list is one: what is written in place of its key. */
function editOf(item: unknown, text: string): Edit | null {
  if (!isMap(item) || item.items.length !== 1 || item.has('description')) return null;
  const [pair] = item.items;
  const [key, value] = [pair?.key, pair?.value];
  if (!isScalar(key) || !isScalar(value) || typeof key.value !== 'string' || typeof value.value !== 'string' || !value.value.trim()) return null;
  const [from, to] = key.range ?? [];
  const starts = value.range?.[0];
  // The key is followed by its colon, then by its formaldef: nothing else is between them.
  if (from === undefined || to === undefined || starts === undefined || !/^\s*:\s*$/.test(text.slice(to, starts))) return null;
  // An item of a list written in a line, `[a: b]`, would need braces it does not have: it is left as it is.
  if (item.flow && text[item.range?.[0] ?? -1] !== '{') return null;
  try {
    const { description, mark } = marked(key.value);
    const column = from - (text.lastIndexOf('\n', from - 1) + 1);
    return { from, to, text: item.flow ? `description: ${scalar(description, true)}, formaldef` : `description: ${scalar(description, false)}\n${' '.repeat(column)}formaldef`, ...(mark === 'complete' ? { complete: description } : {}) };
  } catch {
    // What looks like a mark and is none: the suite is not read, and says so.
    return null;
  }
}

/**
 * A file as this opspicy reads it, how many of its sentences now say their formaldef in their
 * long form, and which of them said `(+)`; or nothing when none said it after itself.
 */
export function sentencesLong(text: string, conditions = false): { text: string; count: number; complete: string[] } | null {
  const document = parseDocument(text);
  if (document.errors.length) return null;
  const edits = listsOf(document, conditions).flatMap((list) => (isSeq(list) ? list.items.map((item) => editOf(item, text)) : [])).filter((edit) => edit !== null);
  if (!edits.length) return null;
  const rewritten = edits.sort((a, b) => b.from - a.from).reduce((all, edit) => all.slice(0, edit.from) + edit.text + all.slice(edit.to), text);
  return { text: rewritten, count: edits.length, complete: edits.flatMap((edit) => (edit.complete ? [edit.complete] : [])).reverse() };
}

/**
 * The sentences that said `(+)` and whose formaldef reads no database: the mark kept them for the
 * complete run, and nothing does in their long form. Of a suite that cannot be read, each that
 * said `(+)` is told, since what it reads is not known.
 */
export function noLongerComplete(complete: Complete[], read: Suite): string[] {
  const kept = 'to keep it for the complete run, say its formaldef as a condition, and the sentence alone with (+)';
  return complete.flatMap(({ file, description }) => {
    const operation = read.operations.find((one) => one.file === file);
    const clauses = operation ? [...operation.clauses, ...operation.cases.flatMap((kase) => kase.and)].filter((clause) => clause.kind !== TRIGGER && sameSentence(clause.description, description)) : [];
    if (!read.problems.length && clauses.every((clause) => clause.mark === 'complete')) return [];
    return [`specification/${file}: "${description}" said (+), ${read.problems.length ? 'which its long form does not say: if it reads no database,' : 'and reads no database: in its long form'} it is checked in the fast run too; ${kept}`];
  });
}

/** Rewrites the sentences of a suite of opspicy 0.7 that say their formaldef after them: says which files it rewrote, and what no file shows. */
export function sentencesUpgraded(root: string): Done {
  const modules = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const filed = (module: string, as: string): string[] => (existsSync(join(root, module, as)) ? readdirSync(join(root, module, as), { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.yml')).sort().map((file) => join(module, as, file)) : []);
  const complete: Complete[] = [];
  const rewritten = modules.flatMap((module) => {
    const conditions = join(module, 'conditions.yml');
    const files = [...(existsSync(join(root, conditions)) ? [conditions] : []), ...filed(module, 'operations'), ...filed(module, 'observations')];
    return files.flatMap((file) => {
      const long = sentencesLong(readFileSync(join(root, file), 'utf8'), file === conditions);
      if (!long) return [];
      writeFileSync(join(root, file), long.text);
      complete.push(...long.complete.map((description) => ({ file, description })));
      return [`specification/${file}: ${long.count === 1 ? 'a sentence says its formaldef' : `${long.count} sentences say their formaldef`} in the long form, as "description" and "formaldef"`];
    });
  });
  return { rewritten, found: [], unseen: rewritten.length ? UNSEEN : [], complete };
}
