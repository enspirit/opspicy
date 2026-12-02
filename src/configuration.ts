// How a suite meets the system it specifies: its `config.ts`, beside its specification. Everything
// that is the system's own and not the notation's is said there: where its front door is, how
// somebody signs in, how a Background is set, what a refusal looks like.
//
//   // config.ts
//   import type { Configure } from '/opt/opspicy/src/configuration.ts';   // where the image has it
//   import type { Configure } from '@enspirit/opspicy';                   // or: the package, installed
//   const configure: Configure = ({ env, dbagent }) => ({ api: env('API'), … });
//   export default configure;
//
// The file imports the type only: what it needs at run time it is handed, as a kit. And this
// file imports nothing but what Node has, so a suite's `config.ts` is type-checked with Node's
// types and no other. It is what the package exports, and the one file it declares the types of
// (tsconfig.types.json).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface Answer {
  status: number;
  /** JSON as data, a text as it is, nothing otherwise. */
  body: unknown;
}

/**
 * Somebody's browser: it keeps the cookies it is given, by a call or by the configuration, and
 * comes from one origin. Any other scheme of sign-in is a header it sends with every call.
 */
export interface Browser {
  call(method: string, path: string, body?: unknown): Promise<Answer>;
  /**
   * Sends a header with every call from now on, in place of one of the same name: `authorization`
   * with `Bearer <token>`, say, for a system that signs its software in with a token. A header is
   * never told of: a run says what was sent and what was answered, not what the call was signed with.
   */
  header(name: string, value: string): void;
  /**
   * Gives it a cookie, as if a call had been answered with it: `sid` with the session a seed
   * holds for somebody, say, who is then signed in without a call. A cookie a later call is
   * given under the same name replaces it, and one it is taken takes it away.
   */
  cookie(name: string, value: string): void;
}

/** Asks the database, to read: one statement, its rows. */
export type Ask = (sql: string) => Promise<Record<string, unknown>[]>;

export interface Configuration {
  /** The front door: an origin, with no path. */
  api: string;
  /**
   * Whether the database of this stack may be emptied. Setting a Background empties it, so a
   * suite runs only where this is true: never where the database is somebody's.
   */
  mayEmptyTheDatabase: boolean;
  /** Sets the Background a case starts from: puts the database in a seed. */
  background(seed: string): Promise<void>;
  /** Signs an actor of the world in, on their browser; throws when they cannot. */
  signIn(browser: Browser, actor: Record<string, unknown>, name: string): Promise<void>;
  /**
   * What a refusal is: the type of what is answered, and the code it carries. And, for a run that
   * makes counterexamples from the type of each input (`--fuzzed`), how what is not of its type is
   * refused: a status, and a code if it is to be checked, as a counterexample says them, `'400'` or
   * `'400 request.invalid'`. A counterexample whose constraint says a label is checked by that code.
   */
  refusal: { type: string; code(body: unknown): unknown; notOfItsType?: string };
  /** The database, for the relations of the state and to know the server is at rest. */
  database?: string;
  /** The header a proxy tells the origin of a call by. Given one, each case calls from an origin of its own. */
  originHeader?: string;
  /** Whether the server has nothing under way, for work that outlives the answer that started it. */
  atRest?(ask: Ask): Promise<boolean>;
  /** How long what a step of a scenario says holds `eventually` is waited for, where the step does not say: `{ within: '10s' }`. Ten seconds, when nothing says. */
  eventually?: { within: string };
}

/** What a configuration is handed, so that it imports nothing. */
export interface Kit {
  /** A variable of the environment. No default: a suite does not guess where the stack is. */
  env(name: string): string;
  /** Sets a Background by asking dbagent, over HTTP, to install the seed of that name. */
  dbagent(url: string): Configuration['background'];
  /** At rest when no key is held in the database: for a server that holds one while it works (PostgreSQL's advisory locks). */
  noKeyHeld: NonNullable<Configuration['atRest']>;
}

export type Configure = (kit: Kit) => Configuration;

/** What keeps a suite from being configured: said in a line, and nothing is run. */
export class NotConfigured extends Error {}

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new NotConfigured(`${name} is not set: the suite does not guess where the stack is`);
  return value;
};

const dbagent = (url: string): Configuration['background'] => async (seed) => {
  const response = await fetch(`${url}/seeds/install?id=${encodeURIComponent(seed)}`, { method: 'POST' });
  if (!response.ok) throw new Error(`the seed "${seed}" was not installed: ${response.status} ${(await response.text()).slice(0, 300)}`);
};

const KEYS_HELD = `SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
const noKeyHeld: Kit['noKeyHeld'] = async (ask) => (await ask(KEYS_HELD))[0]?.n === 0;

export const KIT: Kit = { env, dbagent, noKeyHeld };

const lineOf = (error: unknown): string => String(error instanceof Error ? error.message : error).split('\n')[0] ?? '';

/**
 * The configuration of the suite under a directory. Whatever keeps it from being one is a
 * `NotConfigured`, in a sentence: a file that is not there, that Node cannot read, that exports
 * nothing, or that throws when asked. The file is named as a URL: a path is not one where it
 * holds a `#` or a `%`.
 */
export async function configurationOf(root: string): Promise<Configuration> {
  const file = join(root, 'config.ts');
  if (!existsSync(file)) throw new NotConfigured(`${file} is not there: a suite says how it meets its system in its config.ts`);
  const read = (error: unknown): never => {
    throw error instanceof NotConfigured ? error : new NotConfigured(`${file} cannot be read: ${lineOf(error)}`);
  };
  const { default: configure } = (await import(pathToFileURL(file).href).catch(read)) as { default?: Configure };
  if (typeof configure !== 'function') throw new NotConfigured(`${file} exports no configuration`);
  try {
    return configure(KIT);
  } catch (error) {
    throw error instanceof NotConfigured ? error : new NotConfigured(`${file} gives no configuration: ${lineOf(error)}`);
  }
}
