// What a suite does to the world and sees of it: it sets a Background, calls the front door as
// somebody, and observes. Everything that specifies anything goes through the front door; the
// Background is set as the configuration says; the relations are read from the database,
// behind the front door, and never written.
import pg from 'pg';
import type { Answer, Ask, Browser, Configuration } from './configuration.ts';
import { Unrunnable } from './finding.ts';
import type { State } from './judging.ts';
import type { Credentials, Model, Relation, StateVariable } from './suite.ts';

export type { Answer, Browser } from './configuration.ts';

export interface Reach {
  config: Configuration;
  /** The database, to read the relations of the state; none when the configuration names none. */
  database: pg.Client | null;
  /** Whether the relations are read: the fast run sees nothing behind the front door. */
  relations: boolean;
}

/** One call as it went over the wire: what was sent, and what was answered. */
export interface Called extends Answer {
  method: string;
  path: string;
  sent?: unknown;
  /** How long it took to be answered. */
  ms?: number;
}

/** Who is told of each call a browser makes: nobody, unless a run asks to see them. */
export type Hears = (called: Called) => void;

function remember(jar: Map<string, string>, cookies: string[]): void {
  for (const cookie of cookies) {
    const [name = '', ...value] = (cookie.split(';')[0] ?? '').split('=');
    if (value.join('=')) jar.set(name.trim(), value.join('='));
    else jar.delete(name.trim());
  }
}

async function bodyOf(response: Response): Promise<unknown> {
  const told = await response.text();
  const type = response.headers.get('content-type') ?? '';
  if (!type.includes('json')) return type.startsWith('text/') ? told : null;
  try {
    return JSON.parse(told);
  } catch {
    return null;
  }
}

/** A browser nobody is signed in on, calling from an origin when the system is told one. */
export function browser({ api, originHeader }: Configuration, origin: string, hears?: Hears): Browser {
  const jar = new Map<string, string>();
  const held = new Map<string, string>();
  const call = async (method: string, path: string, body?: unknown): Promise<Answer> => {
    const headers: Record<string, string> = { ...Object.fromEntries(held) };
    headers.cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
    if (originHeader) headers[originHeader] = origin;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const started = Date.now();
    const response = await fetch(`${api}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    remember(jar, response.headers.getSetCookie());
    const answer = { status: response.status, body: await bodyOf(response) };
    hears?.({ method, path, sent: body, ...answer, ms: Date.now() - started });
    return answer;
  };
  const header = (name: string, value: string): void => void held.set(name.toLowerCase(), value);
  return { call, header };
}

/** The browser of an actor: signed in when they have something to sign in with, as a visitor's otherwise. */
export async function browserOf(config: Configuration, origin: string, name: string, actor: Credentials | null, hears?: Hears): Promise<Browser> {
  const theirs = browser(config, origin, hears);
  if (actor) await signedIn(config, theirs, actor, name);
  return theirs;
}

/**
 * Signs somebody in, as the configuration does it. What it throws when they cannot is not told:
 * it was written for who wrote the configuration, and may hold what the actor signs in with or
 * what the system answered. The call itself is on the wire, with its status, for who asks to see.
 */
async function signedIn(config: Configuration, theirs: Browser, actor: Credentials, name: string): Promise<void> {
  try {
    await config.signIn(theirs, actor, name);
  } catch {
    throw new Unrunnable(`"${name}" could not be signed in`);
  }
}

/** The database, to read and nothing else. */
export async function reader(url: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: url, options: '-c default_transaction_read_only=on' });
  await client.connect();
  // A connection that drops while nothing is asked of it says so to whoever listens, and stops the
  // run where it stands when nobody does. It is heard, and told by what is next asked of it: a
  // case that could not be run.
  client.on('error', () => {});
  return client;
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Waits for the server to have nothing under way, as the configuration tells it. Some
 * operations start work that outlives their answer: seen at rest twice in a row, since such
 * work may begin a moment after the answer.
 */
export async function atRest({ config, database }: Reach, forMs = 15_000): Promise<void> {
  if (!database || !config.atRest) return;
  const ask: Ask = async (sql) => (await database.query(sql)).rows;
  const until = Date.now() + forMs;
  let seenAtRest = 0;
  while (seenAtRest < 2) {
    if (Date.now() > until) throw new Unrunnable('the server still has work under way');
    seenAtRest = (await config.atRest(ask)) ? seenAtRest + 1 : 0;
    if (seenAtRest < 2) await pause(25);
  }
}

async function tuples(database: pg.Client, { table, key, attributes }: Relation): Promise<unknown[]> {
  const { rows } = await database.query(`SELECT ${[...key, ...attributes].join(', ')} FROM ${table} ORDER BY ${key.join(', ')}`);
  return JSON.parse(JSON.stringify(rows));
}

/**
 * What a route of the state tells somebody: what it answers, and nothing where it refuses them.
 * A route that fails (a 5xx) refused nobody and told nothing: read as nothing, "nothing changed"
 * would hold of a system that is broken, before and after. The state was not observed, and the
 * case cannot be judged.
 */
export function toldBy({ name, path }: Pick<StateVariable, 'name' | 'path'>, answer: Answer): unknown {
  if (answer.status >= 500) throw new Unrunnable(`the state "${name}" could not be observed: GET ${path} answered ${answer.status}`);
  return answer.status === 200 ? answer.body : null;
}

/** What one browser is told by the routes of the state. */
async function seenBy(model: Model, theirs: Browser): Promise<State> {
  const seen: State = {};
  for (const one of model.state) seen[one.name] = toldBy(one, await theirs.call('GET', one.path));
  return seen;
}

/** The state, now: as the requester sees it, as the witnesses do, and the relations of the database; only the states named, when some are. */
export async function observe(reach: Reach, model: Model, requester: Browser, witnesses: Record<string, Browser>, only?: string[]): Promise<State> {
  const observed = only ? { ...model, state: model.state.filter((one) => only.includes(one.name)) } : model;
  const state = await seenBy(observed, requester);
  const others: State = {};
  for (const [name, theirs] of Object.entries(witnesses)) others[name] = await seenBy(observed, theirs);
  const db: State = {};
  for (const relation of model.relations) db[relation.name] = reach.database && reach.relations ? await tuples(reach.database, relation) : null;
  return { ...state, seenBy: others, db };
}
