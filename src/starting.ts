// What a run needs before its first case: somewhere to write its report, the database it reads,
// a system that answers. Each that is missing is told in a sentence, as a `NotStarted`, and
// nothing is run: a run that dies on one of them after its cases has told nothing.
import { closeSync, openSync } from 'node:fs';
import type { Configuration } from './configuration.ts';
import { observedBy } from './suite.ts';
import type { Suite } from './suite.ts';
import { reader } from './world.ts';
import type { Reach } from './world.ts';

/** What keeps a run from starting: said in a line. */
export class NotStarted extends Error {}

/** Why something failed, in a line: what is under a failure that only says it failed (`fetch failed`), and its code where it says nothing. */
export function why(error: unknown): string {
  const { message, code, cause } = (error ?? {}) as { message?: string; code?: string; cause?: unknown };
  if (cause) return why(cause);
  return (message || code || String(error)).split('\n')[0] ?? '';
}

/** A report can be written there: asked by opening the file as the run will, without touching what it holds. */
export function writable(file: string): void {
  try {
    closeSync(openSync(file, 'a'));
  } catch (error) {
    throw new NotStarted(`The report cannot be written to ${file}: ${why(error)}`);
  }
}

/** How the run reaches what it reads: the database, when the configuration names one. Its address is not told: it holds a password. */
export async function reachOf(suite: Suite, config: Configuration, fast: boolean): Promise<Reach> {
  if (observedBy(suite.model, 'db').length > 0 && !fast && !config.database) throw new NotStarted('The state says what the database shows of it, and the configuration no database to read it from.');
  const unreached = (error: unknown): never => {
    throw new NotStarted(`The database cannot be reached: ${why(error)}`);
  };
  return { config, database: config.database ? await reader(config.database).catch(unreached) : null, relations: !fast };
}

/** The system answers at its front door, whatever it answers: asked once, so that a system that is not there is one sentence and not every case. */
export async function answering(config: Configuration, withinMs = 15_000): Promise<void> {
  const silent = (error: unknown): never => {
    throw new NotStarted(`The system does not answer at ${config.api}: ${why(error)}`);
  };
  const response = await fetch(config.api, { redirect: 'manual', signal: AbortSignal.timeout(withinMs) }).catch(silent);
  await response.body?.cancel();
}
