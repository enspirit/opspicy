// The small notations of a specification file, each read from a text: an entry, a Background,
// an answer, a way of violating a condition, the mark of a sentence, what a predicate or a
// function is given, the route of a state. Pure: a text that cannot be read throws what is wrong
// with it. The forms a citizen is written in are in citizens.ts.
import { Unrunnable } from './finding.ts';
import { MARKS } from './suite.ts';
import type { Entry, Given, Mark, Then } from './suite.ts';

const METHODS = ['GET', 'POST', 'PUT', 'DELETE'];

/** `POST /api/boards/:id` */
export function entryOf(text: unknown): Entry {
  const [, method, path] = String(text ?? '').match(/^\s*([A-Z]+)\s+(\/\S*)\s*$/) ?? [];
  if (!method || !path || !METHODS.includes(method)) throw new Error(`entry: expected a method and a path, as in "POST /api/boards", got ${told(text)}`);
  return { method: method as Entry['method'], path };
}

/** `test/base, as member` */
export function givenOf(text: unknown): Given {
  const [, seed, actor] = String(text ?? '').match(/^\s*([\w/-]+)\s*,\s*as\s+(\w+)\s*$/) ?? [];
  if (!seed || !actor) throw new Error(`given: expected a seed and who calls, as in "test/base, as member", got ${told(text)}`);
  return { seed, actor };
}

/** `201`, or `400 boards.nameRequired` */
export function thenOf(text: unknown): Then {
  const [, status, code] = String(text ?? '').match(/^\s*(\d{3})(?:\s+([\w.-]+))?\s*$/) ?? [];
  if (!status) throw new Error(`then: expected a status, and the code of a refusal, as in "400 boards.nameRequired", got ${told(text)}`);
  return code ? { status: Number(status), code } : { status: Number(status) };
}

/** Whether an answer is a refusal, as a specification says one: a status of 400 or more, and the code it is refused with. */
export const refuses = (then: Then): boolean => then.status >= 400 && Boolean(then.code);

/** What a counterexample, or a condition that is violated, says instead of a refusal. */
export const NO_REFUSAL = 'what is answered is a refusal: a status of 400 or more, and its code, as in "400 boards.nameRequired"';

/** `as visitor -> 401 auth.signedOut` */
export function violatedOf(text: unknown): { actor: string; then: Then } {
  const [, actor, then] = String(text ?? '').match(/^\s*as\s+(\w+)\s*->\s*(.+)$/) ?? [];
  if (!actor || !then) throw new Error(`violated: expected who calls and what is answered, as in "as visitor -> 401 auth.signedOut", got ${told(text)}`);
  return { actor, then: thenOf(then) };
}

/**
 * A sentence may say whether it is checked: `(x) the requester is signed in` is one a formaldef
 * decides, `( ) the origin is not locked out` one that is told and that nothing decides, and
 * `(+) only the hash of the token is kept` one a formaldef decides in the complete run only.
 */
export function marked(sentence: string): { description: string; mark?: Mark } {
  const [, mark, said] = sentence.match(/^\s*\((x|\+| )\)\s+(.*)$/s) ?? [];
  if (mark !== undefined && said) return { description: said.trim(), mark: MARKS[mark] };
  if (MARKLIKE.test(sentence)) throw new Error(`"${sentence.trim()}": a sentence is marked (x), (+) or ( ), then a space`);
  return { description: sentence.trim() };
}

/**
 * What looks like a mark and is none: `(X)`, `[x]`, `()`, or a mark with no space after it. Read
 * as the start of the sentence, it would make another sentence of it, one no condition decides,
 * and what was to be checked would be told.
 */
const MARKLIKE = /^\s*[([][^)\]]?[)\]]/;

/** What a predicate or a function is called, and what it is given: `board(id)`, or `signedIn` with nothing. */
export function signatureOf(text: unknown): { name: string; parameters: string[] } {
  const [, name, parameters] = String(text ?? '').match(/^\s*([a-z]\w*)\s*(?:\(([\w\s,]*)\))?\s*$/) ?? [];
  if (!name) throw new Error(`expected a name, and what it is given, as in "board(id)", got ${told(text)}`);
  return { name, parameters: (parameters ?? '').split(',').map((parameter) => parameter.trim()).filter(Boolean) };
}

const ROUTE = /^\s*(GET\s+\/\S*?)(?:\s*->\s*([A-Z]\w*)?((?:\.[A-Za-z_]\w*)*))?\s*$/;

/**
 * `GET /api/boards -> Boards`: how the front door tells a state whole. It is observed by reading,
 * and by nothing else; the type of what is told may follow, and then the member of it that is the
 * state, when the route tells more: `GET /api/emails -> EmailsOfBox.emails`.
 */
export function observedOf(text: unknown): { path: string; type?: string; member?: string[] } {
  const [, way, type, members] = String(text ?? '').match(ROUTE) ?? [];
  const path = way ? entryOf(way).path : '';
  if (!path || placeholders(path).length || (!type && members)) throw new Error(`observed by a GET route with nothing to fill in, then "-> Type" for the type of what it tells if any, got ${told(text)}`);
  const member = (members ?? '').split('.').filter(Boolean);
  return { path, ...(type ? { type } : {}), ...(member.length ? { member } : {}) };
}

/** `GET /api/boards/:id -> Board`: how the front door tells one item, which the route names by its key and by nothing else. */
export function itemObservedOf(text: unknown, key: string[]): { path: string; type?: string } {
  const [, way, type, members] = String(text ?? '').match(ROUTE) ?? [];
  const path = way ? entryOf(way).path : '';
  const named = placeholders(path);
  if (!path || members || named.length !== key.length || key.some((one) => !named.includes(one))) throw new Error(`one item is observed by a GET route that names its key, ${key.map((one) => `:${one}`).join(' and ')}, then "-> Type" if any, got ${told(text)}`);
  return type ? { path, type } : { path };
}

/**
 * The lines where a case starts right under the one before: a file is read by people, and an
 * empty line sets each case apart. A comment above a case is its own, and the first case of a
 * list stands right under `examples:`.
 */
export function crowded(text: string): number[] {
  const lines = text.split('\n');
  const starts = lines.flatMap((line, at) => (/^\s*- when:/.test(line) ? [at] : []));
  return starts.filter((at) => {
    let above = at - 1;
    while (above >= 0 && /^\s*#/.test(lines[above] ?? '')) above--;
    const before = lines[above] ?? '';
    return before.trim() !== '' && !/^(examples|counterexamples):/.test(before);
  }).map((at) => at + 1);
}

/** The parts of a path the input gives: `/api/boards/:id` names `id`. */
export const placeholders = (path: string): string[] => [...path.matchAll(/:(\w+)/g)].map((match) => match[1] ?? '');

/** Data that has names: what a route takes its parts from, and what a query is made of. A list or a text has none. */
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** A part that is no name: left as it is when the route is encoded, and followed when it is called, `/api/nothing/../boards` is `/api/boards`. */
const LEADS_ELSEWHERE = ['.', '..'];

/**
 * The path with its parts filled from the input, and what is left of the input to send. An input
 * that is no record (a list, a text, a number) fills no part and is left whole. A part is one the
 * input itself gives: `:constructor` is not found in what every record is made from.
 */
export function addressed(path: string, input: unknown): { path: string; rest: unknown } {
  const given: Record<string, unknown> = isRecord(input) ? { ...input } : {};
  const filled = path.replace(/:(\w+)/g, (_all, name: string) => {
    if (!Object.hasOwn(given, name) || given[name] === undefined || given[name] === null) throw new Unrunnable(`the input gives no "${name}" for ${path}`);
    const part = String(given[name]);
    if (LEADS_ELSEWHERE.includes(part)) throw new Unrunnable(`the input gives "${part}" as "${name}" for ${path}: it would lead to another route`);
    delete given[name];
    return encodeURIComponent(part);
  });
  return { path: filled, rest: isRecord(input) ? given : input ?? null };
}

/** What is left of the input as a query, for a route that is only read: its names, and nothing of an input that has none. */
export function queryOf(rest: unknown): string {
  const pairs = Object.entries(isRecord(rest) ? rest : {}).filter(([, value]) => value !== undefined && value !== null);
  return pairs.length ? `?${pairs.map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`).join('&')}` : '';
}

const told = (value: unknown): string => (value === undefined ? 'nothing' : JSON.stringify(value));
