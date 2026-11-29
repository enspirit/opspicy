// How the state is observed: each state variable by the mechanisms that show it. The front door
// tells it to somebody, by a route; the database shows it to nobody in particular, in a table. It
// is the same state, and each mechanism has its own way to show a part of it: one item by its key
// (a route that names it, a row that is selected), rather than the collection it is in.
//
// What a case observes is a plan: for whoever looks, the variables to look at, each whole or by
// the keys of some items. It is derived from what the clauses of the case read (reach.ts), and
// nothing else: no annotation says what is observed. The fast run reads what the clauses that are
// not marked (+) read, and nothing behind the front door. The complete run reads what all of them
// read, the database included.
import type { Answer, Browser } from './configuration.ts';
import { Unrunnable } from './finding.ts';
import type { Reads } from './reach.ts';
import type { Mechanism, Model, ShownByDatabase, StateVariable } from './suite.ts';
import { keyText, itemsNamed } from './variables.ts';
import type { Ref } from './variables.ts';

export type State = Record<string, unknown>;

/** What is asked of a variable: all of it, or its items of these keys. */
export type Asked = 'whole' | unknown[][];

/** What one who looks is asked: by variable. */
export type Looks = Record<string, Asked>;

/** What a case observes: as who calls, as each of those who look on, and in the database. */
export interface Plan {
  requester: Looks;
  witnesses: Record<string, Looks>;
  db: Looks;
}

/** Asks the database, to read: one statement and its values, its rows. */
export type Query = (sql: string, values?: unknown[]) => Promise<Record<string, unknown>[]>;

/** What a key gives when a case runs: its values, or nothing while it cannot be decided (before the call, of what the answer names). */
export type Decides = (source: string) => unknown;

/** Whether a run is the complete one: the clauses it checks, and the database, which a fast run does not read. */
export interface Mode {
  complete: boolean;
}

const everything = (state: StateVariable[], mechanism: Mechanism): Looks => Object.fromEntries(state.filter((one) => one[mechanism]).map((one) => [one.name, 'whole']));

/**
 * What a case observes at one moment: each variable its clauses read, through the eyes they read it
 * with, as who calls is told it: whole, unless only items of it are named, by keys that can be
 * decided now. An item whose key cannot (the answer names it, and there is none yet) is not looked
 * at. Everything, whole, when a formaldef reads what was observed whole, which says no variable.
 */
export function planOf(read: Reads, model: Pick<Model, 'state'>, witnesses: string[], decide: Decides, mode: Mode): Plan {
  const web = (): Looks => (read.whole ? everything(model.state, 'web') : {});
  const plan: Plan = { requester: web(), witnesses: Object.fromEntries(witnesses.map((name) => [name, web()])), db: mode.complete && read.whole ? everything(model.state, 'db') : {} };
  const ask = (looks: Looks, mechanism: Mechanism, ref: Ref): void => {
    const variable = model.state.find((one) => one.name === ref.variable);
    if (!variable?.[mechanism] || looks[ref.variable] === 'whole') return;
    const keys = ref.of === 'item' && variable.item ? keyOf(ref, decide) : 'whole';
    if (keys === 'whole') looks[ref.variable] = 'whole';
    else if (keys) looks[ref.variable] = [...((looks[ref.variable] as unknown[][] | undefined) ?? []), ...keys].filter((one, at, all) => all.findIndex((other) => keyText(other) === keyText(one)) === at);
  };
  for (const one of read.reads) {
    if (one.via === 'db') (mode.complete ? ask(plan.db, 'db', one.ref) : undefined);
    else if (!one.by) ask(plan.requester, 'web', one.ref);
    else if (plan.witnesses[one.by]) ask(plan.witnesses[one.by]!, 'web', one.ref);
  }
  return plan;
}

/** The items a key names, decided: one, or each of those it lists; nothing when it is not known now; the variable whole when it cannot be decided at all. */
function keyOf(ref: Ref, decide: Decides): unknown[][] | null | 'whole' {
  try {
    return itemsNamed((ref.key ?? []).map(decide));
  } catch {
    return 'whole';
  }
}

/**
 * What a route of the state tells somebody: what it answers, and nothing where it refuses them.
 * A route that fails (a 5xx) refused nobody and told nothing: read as nothing, a system that is
 * broken would look like one that is empty. The state was not observed, and the case cannot be judged.
 */
export function toldBy({ name }: Pick<StateVariable, 'name'>, path: string, answer: Answer): unknown {
  if (answer.status >= 500) throw new Unrunnable(`the state "${name}" could not be observed: GET ${path} answered ${answer.status}`);
  return answer.status === 200 ? answer.body : null;
}

/** The member of what a route tells that is the state: `emails` of `{ emails, counts }`; nothing of nothing. */
const memberOf = (told: unknown, member: string[] = []): unknown => member.reduce<unknown>((value, name) => (value && typeof value === 'object' && Object.hasOwn(value, name) ? (value as State)[name] : null), told);

/** The route of one item: its key fills the parts the route names. */
const routeOf = (path: string, names: string[], key: unknown[]): string => path.replace(/:(\w+)/g, (_all, name: string) => encodeURIComponent(String(key[names.indexOf(name)])));

/**
 * What the front door tells one browser, of what it is asked. A variable is told whole by its
 * route, asked once however many variables it tells; its items alone by the route that tells one,
 * where state.yml says such a route, each asked once. An item nobody is told is not there for them.
 */
export async function throughTheFrontDoor(theirs: Browser, state: StateVariable[], looks: Looks): Promise<State> {
  const asked = new Map<string, Promise<Answer>>();
  const get = (path: string): Promise<Answer> => asked.get(path) ?? asked.set(path, theirs.call('GET', path)).get(path)!;
  const seen: State = {};
  for (const one of state) {
    const ask = looks[one.name];
    if (!one.web || !ask) continue;
    if (ask === 'whole' || !one.web.one || !one.item) {
      seen[one.name] = memberOf(toldBy(one, one.web.path, await get(one.web.path)), one.web.member);
      continue;
    }
    const items: unknown[] = [];
    for (const key of ask) {
      const path = routeOf(one.web.one.path, one.item.key, key);
      const told = toldBy(one, path, await get(path));
      if (told !== null) items.push(told);
    }
    seen[one.name] = items;
  }
  return seen;
}

/** The statement that reads a table: its key and the attributes read of it, in the order of its key; of the rows of these keys alone, when some are given. */
export function selecting({ table, key, attributes }: ShownByDatabase, keys?: unknown[][]): { sql: string; values: unknown[] } {
  const columns = [...key, ...attributes].join(', ');
  if (!keys) return { sql: `SELECT ${columns} FROM ${table} ORDER BY ${key.join(', ')}`, values: [] };
  const one = (at: number): string => `(${key.map((column, n) => `${column} = $${at * key.length + n + 1}`).join(' AND ')})`;
  return { sql: `SELECT ${columns} FROM ${table} WHERE ${keys.map((_key, at) => one(at)).join(' OR ') || 'false'} ORDER BY ${key.join(', ')}`, values: keys.flat() };
}

/** What the database shows, of what it is asked: a table whole, or its rows of the keys asked, selected by them. Read, and never written. */
export async function inTheDatabase(query: Query, state: StateVariable[], looks: Looks): Promise<State> {
  const seen: State = {};
  for (const one of state) {
    const ask = looks[one.name];
    if (!one.db || !ask) continue;
    const { sql, values } = selecting(one.db, ask === 'whole' ? undefined : ask);
    seen[one.name] = JSON.parse(JSON.stringify(await query(sql, values)));
  }
  return seen;
}

/** Who looks, for an observation: the browser of who calls, those of whoever looks on, and the database when it is read. */
export interface Lookers {
  requester: Browser;
  witnesses: Record<string, Browser>;
  query: Query | null;
}

/** The state, now: as the requester is told it, as the witnesses are, and as the database shows it; of what the plan asks. */
export async function observe(lookers: Lookers, model: Pick<Model, 'state'>, plan: Plan): Promise<State> {
  const mine = await throughTheFrontDoor(lookers.requester, model.state, plan.requester);
  const others: State = {};
  for (const [name, theirs] of Object.entries(lookers.witnesses)) others[name] = await throughTheFrontDoor(theirs, model.state, plan.witnesses[name] ?? {});
  const kept = lookers.query ? await inTheDatabase(lookers.query, model.state, plan.db) : {};
  return { ...mine, seenBy: others, db: kept };
}
