// What a case shows, from what was observed around one call. Pure: it is given the state
// before and after, the input and the answer, and tells what does not hold, each in what the
// suite says and what was seen (finding.ts). Nothing found is a case that passes.
//
//   an example         every precondition held · the answer is the one said, of the type said
//                      · every postcondition holds · an observation, and any route entered by
//                      GET, changed nothing
//   a counterexample   the precondition it is for did not hold, and every other did · it is
//                      refused as said · nothing changed
import type { Configuration } from './configuration.ts';
import type { Finding } from './finding.ts';
import type { Meaning } from './meaning.ts';
import type { Sight, State } from './observing.ts';
import { POST, isForType, isPre, sameSentence } from './suite.ts';
import type { Case, Clause, Operation, StateVariable } from './suite.ts';
import { allows, changeText, keyText, itemsNamed } from './variables.ts';
import type { Change, Decided } from './variables.ts';

export type { State } from './observing.ts';

export interface Observed {
  input: unknown;
  world: unknown;
  before: State;
  after: State;
  /** How each variable was seen both times, where the case did not look at everything: what changed is said of that. */
  sight?: Sight;
  status: number;
  /** What was answered, as JSON; nothing when it was not JSON. */
  body: unknown;
}

/** What a refusal is, in the system specified: the suite's configuration says. */
export type Refusals = Configuration['refusal'];

const excerpt = (value: unknown): string => (JSON.stringify(value) ?? 'nothing').slice(0, 300);

/** Whether a clause holds, or why nobody can tell. */
function holds(meaning: Meaning, clause: Clause, context: unknown): boolean | Finding {
  const named = `${clause.kind} "${clause.description}"`;
  try {
    const value = meaning.value(clause.formaldef ?? 'true', context, isPre(clause) ? 'pre' : 'post');
    return typeof value === 'boolean' ? value : { says: `${named} is neither true nor false`, saw: `it gives ${excerpt(value)}` };
  } catch (error) {
    return { says: `${named} could not be decided`, saw: error instanceof Error ? error.message : String(error) };
  }
}

/** What to say of a clause, given whether it should hold. */
function about(meaning: Meaning, clause: Clause, context: unknown, expected: boolean, otherwise: string): Finding[] {
  if (!clause.formaldef) return [];
  const held = holds(meaning, clause, context);
  if (typeof held !== 'boolean') return [held];
  return held === expected ? [] : [{ says: `${clause.kind} "${clause.description}" ${otherwise}` }];
}

function preconditions(operation: Operation, kase: Case, observed: Observed, meaning: Meaning): Finding[] {
  const context = { input: observed.input, before: observed.before, world: observed.world };
  const violated = (clause: Clause): boolean => kase.kind === 'counterexample' && sameSentence(clause.description, kase.for ?? '');
  return operation.clauses.filter(isPre).flatMap((clause) => {
    if (violated(clause)) return about(meaning, clause, context, false, 'holds before the call: the case does not violate what it is for');
    if (kase.generated) return [];
    return about(meaning, clause, context, true, kase.kind === 'example' ? 'does not hold before the call' : 'does not hold before the call either: the case violates more than what it is for');
  });
}

function answer(operation: Operation, kase: Case, observed: Observed, meaning: Meaning, refusal: Refusals): Finding[] {
  if (observed.status !== kase.then.status) return [{ says: `answered ${observed.status} where ${kase.then.status} is said`, saw: excerpt(observed.body) }];
  const type = kase.kind === 'example' ? operation.output : refusal.type;
  const misfit = type ? meaning.misfit(type, observed.body) : null;
  const code = refusal.code(observed.body);
  const typed: Finding[] = misfit ? [{ says: `what is answered is not a ${type}`, saw: `${misfit} — ${excerpt(observed.body)}` }] : [];
  return [...typed, ...(kase.then.code && code !== kase.then.code ? [{ says: `it is not refused as ${kase.then.code}`, saw: `refused as ${excerpt(code)}` }] : [])];
}

type Row = Record<string, unknown>;
const isRecord = (value: unknown): value is Row => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const absent = (value: unknown): boolean => value === null || value === undefined;

/** The attributes of two records that are not the same. */
const differing = (before: Row, after: Row): string[] => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((name) => !same(before[name], after[name]));

/** An item, with what it is known by. */
interface Keyed {
  key: unknown[];
  item: Row;
}

/** The items of a list by their key, in their order; nothing when one has no key, or two have the same. */
function byKey(items: unknown[], columns: string[]): Map<string, Keyed> | null {
  const found = new Map<string, Keyed>();
  for (const item of items) {
    if (!isRecord(item) || columns.some((column) => absent(item[column]))) return null;
    const key = columns.map((column) => item[column]);
    found.set(keyText(key), { key, item });
  }
  return found.size === items.length ? found : null;
}

/**
 * What changed of one variable, as one who looked saw it. A collection is compared item by item,
 * each known by its key: one that is there and was not, or was and is no more; an attribute of one
 * that stayed; and the order of those that stayed. A variable that is no collection, attribute by
 * attribute when it is a record. What has no parts to name changed whole.
 */
function changesOf(variable: string, columns: string[] | undefined, before: unknown, after: unknown, seen: 'whole' | string[]): Change[] {
  if (same(before, after)) return [];
  const unseen = absent(before) || absent(after) ? { unseen: true } : {};
  if (!columns) return isRecord(before) && isRecord(after) ? differing(before, after).map((attribute) => ({ variable, what: 'attribute', attribute })) : [{ variable, what: 'whole', ...unseen }];
  const [were, are] = [Array.isArray(before) ? byKey(before, columns) : null, Array.isArray(after) ? byKey(after, columns) : null];
  if (!were || !are) return [{ variable, what: 'whole', ...unseen }];
  const found: Change[] = [];
  for (const text of seen === 'whole' ? new Set([...were.keys(), ...are.keys()]) : seen) {
    const [was, is] = [were.get(text), are.get(text)];
    const key = (was ?? is)?.key;
    if (!key) continue;
    if (!was || !is) found.push({ variable, what: 'item', key });
    else found.push(...differing(was.item, is.item).map((attribute): Change => ({ variable, what: 'attribute', key, attribute })));
  }
  const stayed = (keys: Iterable<string>, among: Map<string, Keyed>): string[] => [...keys].filter((key) => among.has(key));
  if (seen === 'whole' && !same(stayed(were.keys(), are), stayed(are.keys(), were))) found.push({ variable, what: 'order' });
  return found;
}

/** What changed, and who saw it change: nobody in particular for who calls, `seenBy.<actor>`, `db`. */
export interface Seen extends Change {
  by: string;
}

/**
 * What is not as it was, between the state before the call and after it: each state variable as
 * who calls is told it, as whoever looks on is, and as the database shows it. It is the same
 * state, so what changed is named the same whoever saw it: `board(7)`, `board(1).name`, `me.language`.
 */
export function changed(before: State, after: State, state: StateVariable[], sight?: Sight): Seen[] {
  const within = (of: State, name: string): State => (isRecord(of[name]) ? (of[name] as State) : {});
  const views = [...new Set([...Object.keys(within(before, 'seenBy')), ...Object.keys(within(after, 'seenBy'))])].map((actor): [string, State, State] => [`seenBy.${actor}`, within(within(before, 'seenBy'), actor), within(within(after, 'seenBy'), actor)]);
  const told = [['', before, after] as [string, State, State], ...views].flatMap(([by, was, is]) =>
    state.filter((one) => one.web && (!sight || sight[by]?.[one.name])).flatMap((one) => changesOf(one.name, one.item?.key, was[one.name], is[one.name], sight?.[by]?.[one.name] ?? 'whole').map((change) => ({ ...change, by }))),
  );
  const [was, is] = [within(before, 'db'), within(after, 'db')];
  // A column is the attribute the state says it is: what changed is named the same whatever shows it.
  const called = (one: StateVariable, change: Change): Change => (change.attribute ? { ...change, attribute: one.db?.named?.[change.attribute] ?? change.attribute } : change);
  const kept = state.filter((one) => one.db && (!sight || sight.db?.[one.name])).flatMap((one) => changesOf(one.name, one.db!.key, was[one.name], is[one.name], sight?.db?.[one.name] ?? 'whole').map((change) => ({ ...called(one, change), by: 'db' })));
  return [...told, ...kept];
}

/** As many names as a line holds, and how many more there are. */
const some = (names: string[], most = 8): string => (names.length > most ? `${names.slice(0, most).join(', ')}, and ${names.length - most} more` : names.join(', '));

function unchanged(observed: Observed, state: StateVariable[], why: string): Finding[] {
  const names = [...new Set(changed(observed.before, observed.after, state, observed.sight).map((one) => `${one.by ? `${one.by}.` : ''}${changeText(one, { state })}`))];
  return names.length ? [{ says: `${why}, yet this is not as it was: ${some(names)}` }] : [];
}

/** What the operation controls, for this case: each item by what its key gives, of what the operation was given and answered; each of them, of a key that gives a list. A key that gives nothing names no item. */
function controlled(operation: Operation, observed: Observed, meaning: Meaning): Decided[] {
  const context = { input: observed.input, output: observed.body, world: observed.world, before: { seenBy: {}, db: {} }, after: { seenBy: {}, db: {} } };
  const decided = (source: string): unknown => meaning.value(source, context, 'post');
  return operation.reach.controls.map((ref) => {
    try {
      return { ...ref, keyed: ref.key ? itemsNamed(ref.key.map(decided)) : null };
    } catch {
      return { ...ref, keyed: null };
    }
  });
}

/**
 * What changed and that the operation does not control, as it says or as it is derived. What
 * changed is named whoever saw it, the database included: it is one state. A variable that was
 * told to nobody before or after the call did not change for who looks, who now sees it or no
 * longer does (a sign-in, a sign-out).
 */
function uncontrolled(operation: Operation, observed: Observed, meaning: Meaning, state: StateVariable[]): Finding[] {
  const controls = controlled(operation, observed, meaning);
  const beyond = changed(observed.before, observed.after, state, observed.sight).filter((change) => !change.unseen && !controls.some((ref) => allows(ref, change)));
  const names = [...new Set(beyond.map((change) => changeText(change, { state })))];
  const told = names.length > 8 ? [...names.slice(0, 8), `${names.length - 8} more`] : names;
  return told.map((name) => ({ says: /^\d+ more$/.test(name) ? `and ${name} changed, which ${operation.name} does not control` : `"${name}" changed, which ${operation.name} does not control` }));
}

function postconditions(operation: Operation, kase: Case, observed: Observed, meaning: Meaning, state: StateVariable[]): Finding[] {
  const context = { ...observed, output: observed.body };
  const clauses = [...operation.clauses.filter((clause) => POST.includes(clause.kind)), ...kase.and];
  const reads = operation.observes || operation.entry.method === 'GET';
  return [...clauses.flatMap((clause) => about(meaning, clause, context, true, 'does not hold after the call')), ...(reads ? unchanged(observed, state, operation.observes ? 'an observation changes nothing' : 'a route that reads changes nothing') : uncontrolled(operation, observed, meaning, state))];
}

/** What a case shows that the specification does not say: nothing, when it passes. */
export function judge(operation: Operation, kase: Case, observed: Observed, meaning: Meaning, refusal: Refusals, state: StateVariable[] = []): Finding[] {
  const before = preconditions(operation, kase, observed, meaning);
  const answered = answer(operation, kase, observed, meaning, refusal);
  if (answered.length && observed.status !== kase.then.status) return [...before, ...answered];
  const after = kase.kind === 'example' ? postconditions(operation, kase, observed, meaning, state) : unchanged(observed, state, 'the call was refused');
  return [...before, ...answered, ...after];
}

/**
 * What the type of the input says of the input of a case. That of an example is one, and so is that
 * of a counterexample for a precondition: one that is not violates more than what it is for. That
 * of a counterexample for the type is not one: it is sent as it is, on purpose.
 */
export function inputMisfit(operation: Operation, kase: Case, input: unknown, meaning: Meaning): Finding[] {
  if (!operation.input) return [];
  const misfit = meaning.misfit(operation.input, input);
  if (isForType(operation, kase)) return misfit ? [] : [{ says: `the input is a ${operation.input}: the case does not violate what it is for` }];
  if (!misfit) return [];
  return [{ says: kase.kind === 'example' ? `the input is not a ${operation.input}` : `the input is not a ${operation.input}: the case violates more than what it is for, unless it says "for: ${operation.input}"`, saw: misfit }];
}
