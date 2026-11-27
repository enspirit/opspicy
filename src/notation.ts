// The small notations of a specification file, each read from a text: an entry, a Background,
// an answer, a way of violating a condition, a clause. Pure: a text that cannot be read throws
// what is wrong with it.
import { MARKS } from './suite.ts';
import type { ClauseKind, Definition, DefinitionKind, Entry, Given, Mark, Then } from './suite.ts';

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

/** `as visitor -> 401 auth.signedOut` */
export function violatedOf(text: unknown): { actor: string; then: Then } {
  const [, actor, then] = String(text ?? '').match(/^\s*as\s+(\w+)\s*->\s*(.+)$/) ?? [];
  if (!actor || !then) throw new Error(`violated: expected who calls and what is answered, as in "as visitor -> 401 auth.signedOut", got ${told(text)}`);
  return { actor, then: thenOf(then) };
}

/**
 * A sentence may say whether it is checked: `(x) the requester is signed in` is one a meaning
 * decides, `( ) the origin is not locked out` one that is told and that nothing decides, and
 * `(+) only the hash of the token is kept` one a meaning decides in the complete run only.
 */
export function marked(sentence: string): { says: string; mark?: Mark } {
  const [, mark, says] = sentence.match(/^\s*\((x|\+| )\)\s+(.*)$/s) ?? [];
  return mark === undefined || !says ? { says: sentence.trim() } : { says: says.trim(), mark: MARKS[mark] };
}

/** A sentence alone, or a sentence with its meaning: `it has a name: "!isBlank(_.input.name)"`. */
export function clauseOf(kind: ClauseKind, item: unknown): { says: string; means?: string; mark?: Mark } {
  if (typeof item === 'string' && item.trim()) return marked(item);
  const entries = item && typeof item === 'object' && !Array.isArray(item) ? Object.entries(item) : [];
  const [says, means] = entries[0] ?? [];
  if (entries.length !== 1 || !says || typeof means !== 'string' || !means.trim()) throw new Error(`${kind}: expected a sentence, or one sentence with its meaning in Elo, got ${told(item)}`);
  return { ...marked(says), means: means.trim() };
}

const AS_IN: Record<DefinitionKind, string> = { predicate: 'seesBoard(id): any(boards, b ~> b.id == id)', function: 'board(id): find(boards, b ~> b.id == id)' };

/** A predicate or a function with its meaning: `board(id): find(boards, b ~> b.id == id)`, or `signedIn: …` with nothing to give it. */
export function definitionOf(kind: DefinitionKind, item: unknown): Definition {
  const entries = item && typeof item === 'object' && !Array.isArray(item) ? Object.entries(item) : [];
  const [signature, means] = entries[0] ?? [];
  const [, name, parameters] = String(signature ?? '').match(/^\s*([a-z]\w*)\s*(?:\(([\w\s,]*)\))?\s*$/) ?? [];
  if (entries.length !== 1 || !name || typeof means !== 'string' || !means.trim()) throw new Error(`a ${kind}: expected a name, what it is given, and its meaning in Elo, as in "${AS_IN[kind]}", got ${told(item)}`);
  return { kind, name, parameters: (parameters ?? '').split(',').map((parameter) => parameter.trim()).filter(Boolean), means: means.trim() };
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

/** The path with its parts filled from the input, and what is left of the input to send. */
export function addressed(path: string, input: unknown): { path: string; rest: Record<string, unknown> | null } {
  const given: Record<string, unknown> = input && typeof input === 'object' ? { ...(input as Record<string, unknown>) } : {};
  const filled = path.replace(/:(\w+)/g, (_all, name: string) => {
    if (given[name] === undefined || given[name] === null) throw new Error(`the input gives no "${name}" for ${path}`);
    const part = encodeURIComponent(String(given[name]));
    delete given[name];
    return part;
  });
  return { path: filled, rest: input === null || input === undefined ? null : given };
}

/** What is left of the input as a query, for a route that is only read. */
export function queryOf(rest: Record<string, unknown> | null): string {
  const pairs = Object.entries(rest ?? {}).filter(([, value]) => value !== undefined && value !== null);
  return pairs.length ? `?${pairs.map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`).join('&')}` : '';
}

const told = (value: unknown): string => (value === undefined ? 'nothing' : JSON.stringify(value));
