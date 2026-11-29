// How the state is observed: each state variable by the mechanisms that show it. The front door
// tells it to somebody, by a route; the database shows it to nobody in particular, in a table. It
// is the same state, and each mechanism has its own way to show a part of it: one item by its key
// (a route that names it, a row that is selected), rather than the collection it is in.
//
// What a case observes is a plan: for whoever looks, the variables to look at, each whole or by
// the keys of some items. The complete run looks at everything, whole. Any other looks at what
// the case reads and at what its operation controls (reach.ts), by the narrowest that says it.
import type { Answer, Browser } from './configuration.ts';
import { Unrunnable } from './finding.ts';
import type { Reads } from './reach.ts';
import type { Mechanism, Model, ShownByDatabase, StateVariable } from './suite.ts';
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

/** How each variable was seen, by who looked: `''` for who calls, `seenBy.<actor>`, `db`. Whole, or the items of these keys, each as JSON. */
export type Sight = Record<string, Record<string, 'whole' | string[]>>;

/** What was observed at one moment: the state as a formaldef reads it, and how each variable was seen. */
export interface Observation {
  state: State;
  sight: Sight;
}

/** Asks the database, to read: one statement and its values, its rows. */
export type Query = (sql: string, values?: unknown[]) => Promise<Record<string, unknown>[]>;

/** What a key gives when a case runs: its values, or nothing while it cannot be decided (before the call, of what the answer names). */
export type Decides = (source: string) => unknown;

const everything = (state: StateVariable[], mechanism: Mechanism): Looks => Object.fromEntries(state.filter((one) => one[mechanism]).map((one) => [one.name, 'whole']));

/**
 * What a case observes at one moment. Everything, whole, when it is asked to or when a formaldef
 * reads what was observed whole. Otherwise each variable the case reads, through the eyes it reads
 * it with, and each one its operation controls, as who calls is told it: whole, unless only items
 * of it are named, by keys that can be decided now. An item whose key cannot (the answer names it,
 * and there is none yet) is not looked at.
 */
export function planOf(read: Reads, controls: Ref[], model: Pick<Model, 'state'>, witnesses: string[], decide: Decides, all: { everything: boolean; behind: boolean }): Plan {
  const web = (): Looks => (all.everything || read.whole ? everything(model.state, 'web') : {});
  const plan: Plan = { requester: web(), witnesses: Object.fromEntries(witnesses.map((name) => [name, web()])), db: all.behind && (all.everything || read.whole) ? everything(model.state, 'db') : {} };
  const ask = (looks: Looks, mechanism: Mechanism, ref: Ref): void => {
    const variable = model.state.find((one) => one.name === ref.variable);
    if (!variable?.[mechanism] || looks[ref.variable] === 'whole') return;
    const key = ref.of === 'item' && variable.item ? keyOf(ref, decide) : 'whole';
    if (key === 'whole') looks[ref.variable] = 'whole';
    else if (key) looks[ref.variable] = [...((looks[ref.variable] as unknown[][] | undefined) ?? []), key].filter((one, at, keys) => keys.findIndex((other) => JSON.stringify(other) === JSON.stringify(one)) === at);
  };
  for (const one of read.reads) {
    if (one.via === 'db') (all.behind ? ask(plan.db, 'db', one.ref) : undefined);
    else if (!one.by) ask(plan.requester, 'web', one.ref);
    else if (plan.witnesses[one.by]) ask(plan.witnesses[one.by]!, 'web', one.ref);
  }
  for (const ref of controls) {
    ask(plan.requester, 'web', ref);
    if (all.behind) ask(plan.db, 'db', ref);
  }
  return plan;
}

/** The key of an item, decided: its values; nothing when one is not known now; the variable whole when it cannot be decided at all. */
function keyOf(ref: Ref, decide: Decides): unknown[] | null | 'whole' {
  try {
    const key = (ref.key ?? []).map(decide);
    return key.every((value) => ['string', 'number', 'boolean'].includes(typeof value)) ? key : null;
  } catch {
    return 'whole';
  }
}

/**
 * What a route of the state tells somebody: what it answers, and nothing where it refuses them.
 * A route that fails (a 5xx) refused nobody and told nothing: read as nothing, "nothing changed"
 * would hold of a system that is broken, before and after. The state was not observed, and the
 * case cannot be judged.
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
export async function throughTheFrontDoor(theirs: Browser, state: StateVariable[], looks: Looks): Promise<{ seen: State; how: Sight[string] }> {
  const asked = new Map<string, Promise<Answer>>();
  const get = (path: string): Promise<Answer> => asked.get(path) ?? asked.set(path, theirs.call('GET', path)).get(path)!;
  const [seen, how]: [State, Sight[string]] = [{}, {}];
  for (const one of state) {
    const ask = looks[one.name];
    if (!one.web || !ask) continue;
    if (ask === 'whole' || !one.web.one || !one.item) {
      seen[one.name] = memberOf(toldBy(one, one.web.path, await get(one.web.path)), one.web.member);
      how[one.name] = 'whole';
      continue;
    }
    const items: unknown[] = [];
    for (const key of ask) {
      const path = routeOf(one.web.one.path, one.item.key, key);
      const told = toldBy(one, path, await get(path));
      if (told !== null) items.push(told);
    }
    seen[one.name] = items;
    how[one.name] = ask.map((key) => JSON.stringify(key));
  }
  return { seen, how };
}

/** The statement that reads a table: its key and the attributes read of it, in the order of its key; of the rows of these keys alone, when some are given. */
export function selecting({ table, key, attributes }: ShownByDatabase, keys?: unknown[][]): { sql: string; values: unknown[] } {
  const columns = [...key, ...attributes].join(', ');
  if (!keys) return { sql: `SELECT ${columns} FROM ${table} ORDER BY ${key.join(', ')}`, values: [] };
  const one = (at: number): string => `(${key.map((column, n) => `${column} = $${at * key.length + n + 1}`).join(' AND ')})`;
  return { sql: `SELECT ${columns} FROM ${table} WHERE ${keys.map((_key, at) => one(at)).join(' OR ') || 'false'} ORDER BY ${key.join(', ')}`, values: keys.flat() };
}

/** What the database shows, of what it is asked: a table whole, or its rows of the keys asked, selected by them. Read, and never written. */
export async function inTheDatabase(query: Query, state: StateVariable[], looks: Looks): Promise<{ seen: State; how: Sight[string] }> {
  const [seen, how]: [State, Sight[string]] = [{}, {}];
  for (const one of state) {
    const ask = looks[one.name];
    if (!one.db || !ask) continue;
    const { sql, values } = selecting(one.db, ask === 'whole' ? undefined : ask);
    seen[one.name] = JSON.parse(JSON.stringify(await query(sql, values)));
    how[one.name] = ask === 'whole' ? 'whole' : ask.map((key) => JSON.stringify(key));
  }
  return { seen, how };
}

/** Who looks, for an observation: the browser of who calls, those of whoever looks on, and the database when it is read. */
export interface Lookers {
  requester: Browser;
  witnesses: Record<string, Browser>;
  query: Query | null;
}

/** The state, now: as the requester is told it, as the witnesses are, and as the database shows it; of what the plan asks. */
export async function observe(lookers: Lookers, model: Pick<Model, 'state'>, plan: Plan): Promise<Observation> {
  const mine = await throughTheFrontDoor(lookers.requester, model.state, plan.requester);
  const [others, sight]: [State, Sight] = [{}, { '': mine.how }];
  for (const [name, theirs] of Object.entries(lookers.witnesses)) {
    const told = await throughTheFrontDoor(theirs, model.state, plan.witnesses[name] ?? {});
    others[name] = told.seen;
    sight[`seenBy.${name}`] = told.how;
  }
  const kept = lookers.query ? await inTheDatabase(lookers.query, model.state, plan.db) : { seen: {}, how: {} };
  return { state: { ...mine.seen, seenBy: others, db: kept.seen }, sight: { ...sight, db: kept.how } };
}

/** How each variable was seen both before and after the call: whole when it was both times, or the items seen both times. */
export function seenTwice(before: Sight, after: Sight): Sight {
  const both = (a: 'whole' | string[], b: 'whole' | string[]): 'whole' | string[] => (a === 'whole' ? b : b === 'whole' ? a : a.filter((key) => b.includes(key)));
  return Object.fromEntries(Object.entries(before).map(([who, how]) => [who, Object.fromEntries(Object.entries(how).flatMap(([name, seen]) => (after[who]?.[name] ? [[name, both(seen, after[who]![name]!)]] : [])))]));
}
