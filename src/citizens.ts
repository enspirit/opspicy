// The forms a citizen is written in. Pure.
//
// Every citizen has a long form, the same for all: its `name`, its `description`, and its
// `formaldef` when it has one, then what else its kind says.
//
//   - name: board(id)
//     description: The board of this number.
//     formaldef: find(boards, b ~> b.id == id)
//
// A sentence (a clause, a condition) is its own description, so one that says no formaldef of
// its own has a short form, the sentence alone, which may say a mark. A formaldef is said in the
// long form, and nowhere else: `sentence: formaldef` was read up to opspicy 0.7, and is told.
//
//   - the filter is kept reduced to the attributes we know
//   - (x) the requester is signed in
//   - description: it has a name
//     formaldef: "!isBlank(input.name | '')"
import { marked } from './notation.ts';
import type { Mark } from './suite.ts';

export type Raw = Record<string, unknown>;

const LONG = ['name', 'description', 'formaldef'];
/** How a sentence said its formaldef up to opspicy 0.7: after it, as `sentence: formaldef`. */
const EARLIER = 'the form of opspicy 0.7, which `opspicy upgrade` rewrites';

const isRecord = (value: unknown): value is Raw => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
export const record = (value: unknown): Raw => (isRecord(value) ? value : {});
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
/**
 * A list, as a file writes one under a key. A key that is absent or says nothing is an empty
 * list. Anything else that is no list is told, and not read as an empty one: a dash forgotten
 * would otherwise leave an operation with no clause, and nobody the wiser.
 */
export function listOf(what: string, value: unknown, problems: string[]): unknown[] {
  if (value !== undefined && value !== null && !Array.isArray(value)) problems.push(`${what} says a list, got ${(JSON.stringify(value) ?? String(value)).slice(0, 80)}`);
  return list(value);
}
export const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const told = (value: unknown): string => (value === undefined ? 'nothing' : JSON.stringify(value));
/** A kind of citizen, as a sentence names one: `an agent`, `a predicate`. */
export const a = (what: string): string => `${/^[aeiou]/i.test(what) ? 'an' : 'a'} ${what}`;

/** A citizen as it is written, in its long form. */
export interface Written {
  name: string;
  description: string;
  formaldef?: string;
  /** Where it is written, when its reader knows. */
  source?: string;
  /** What else its kind says. */
  raw: Raw;
}

/** What a kind of citizen says beside its name and its description: a formaldef, for those that have one, and keys of its own. */
export interface Says {
  formaldef?: boolean;
  also?: string[];
}

/** A citizen, from its long form. What it lacks is told, and it is read as far as it goes: a citizen with no description is still one others may name. */
export function citizenOf(what: string, item: unknown, problems: string[], { formaldef = false, also = [] }: Says = {}): Written {
  const raw = record(item);
  const name = text(raw.name);
  const known = [...LONG.filter((key) => key !== 'formaldef' || formaldef), ...also];
  if (!name) problems.push(`${a(what)} says its "name", its "description"${formaldef ? ' and its "formaldef"' : ''}, got ${told(item)}`);
  const called = `${what} "${name}"`;
  for (const key of Object.keys(raw)) if (name && !known.includes(key)) problems.push(`${called}: "${key}" is not something ${a(what)} says (${known.join(', ')})`);
  if (name && !text(raw.description)) problems.push(`${called} says its "description"`);
  if (name && formaldef && !text(raw.formaldef)) problems.push(`${called} says its "formaldef"`);
  return { name, description: text(raw.description), formaldef: text(raw.formaldef) || undefined, raw };
}

/** A sentence as it is written: only the short form says a mark, and only the long form a name or a formaldef. */
export interface Sentence {
  name?: string;
  description: string;
  formaldef?: string;
  mark?: Mark;
  long: boolean;
  raw: Raw;
}

function longSentence(what: string, raw: Raw, also: string[]): Sentence {
  const known = [...LONG, ...also];
  const unknown = Object.keys(raw).filter((key) => !known.includes(key));
  if (unknown.length) throw new Error(`${what}: "${unknown[0]}" is not something it says in its long form (${known.join(', ')})`);
  const description = text(raw.description);
  if (!description || (raw.formaldef !== undefined && !text(raw.formaldef))) throw new Error(`${what}: its long form says its "description", a sentence, and its "formaldef" in Elo if any, got ${told(raw)}`);
  if (startsMarked(description)) throw new Error(`${what}: its long form says no mark, and "${description}" starts with one: a mark is said before a sentence alone, its short form`);
  return { name: text(raw.name) || undefined, description, formaldef: text(raw.formaldef) || undefined, long: true, raw };
}

/**
 * Whether a description starts with a mark, or with what looks like one. Kept as the start of
 * the sentence, it would make another sentence of it: one no condition decides, and that no
 * counterexample can be for.
 */
function startsMarked(description: string): boolean {
  try {
    return marked(description).mark !== undefined;
  } catch {
    return true;
  }
}

/** A sentence: alone, or in its long form, which alone says a formaldef. Throws what is wrong with it. */
export function sentenceOf(what: string, item: unknown, also: string[] = []): Sentence {
  if (typeof item === 'string' && item.trim()) return { ...marked(item), long: false, raw: {} };
  const raw = record(item);
  if ('description' in raw) return longSentence(what, raw, also);
  const [[sentence, formaldef] = [], ...others] = Object.entries(raw);
  if (sentence && !others.length && typeof formaldef === 'string' && formaldef.trim()) throw new Error(`${what}: "${sentence}" says its formaldef in its long form, as "description" and "formaldef", no longer as "sentence: formaldef": ${EARLIER}`);
  throw new Error(`${what}: expected a sentence, or its long form (${LONG.join(', ')}), got ${told(item)}`);
}
