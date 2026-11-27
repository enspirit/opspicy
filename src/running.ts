// One case, run: the Background is set, the state observed, the operation called once, the
// state observed again, and the whole judged.
//
//   Given  the Background is set, once the server is at rest, and who calls is signed in (and
//          whoever else looks on)
//   When   the entry is called with the input, and what it started is done
//   Then   judging.ts says what does not hold
import { inputMisfit, judge } from './judging.ts';
import type { Meaning } from './meaning.ts';
import { addressed, queryOf } from './notation.ts';
import { witnessesOf } from './planning.ts';
import { credentialsOf } from './suite.ts';
import type { Case, Credentials, Model, Operation } from './suite.ts';
import { atRest, browserOf, observe } from './world.ts';
import type { Answer, Browser, Called, Hears, Reach } from './world.ts';

/** A call made for a case: by whom, and what for. */
export interface Exchange extends Called {
  who: string;
  doing: 'signs in' | 'observes, before' | 'calls' | 'observes, after';
}

export interface Outcome {
  kase: Case;
  /** What does not hold: nothing when the case passes. */
  findings: string[];
  /** How long it took, Background included. */
  ms: number;
  /** What went over the wire, when the run asked to see it. */
  wire: Exchange[];
}

/** The ears of a case: every call it makes is kept with who made it and what for. Deaf, when nobody asked. */
interface Ears {
  wire: Exchange[];
  doing(what: Exchange['doing']): void;
  of(who: string): Hears | undefined;
}

function ears(listening: boolean): Ears {
  const wire: Exchange[] = [];
  let now: Exchange['doing'] = 'signs in';
  return { wire, doing: (what) => void (now = what), of: (who) => (listening ? (called) => void wire.push({ who, doing: now, ...called }) : undefined) };
}

/** An origin nobody called from before: where a system counts by origin (wrong guesses, say), a case answers for its own only. */
const originOf = (run: number, n: number): string => `10.${run % 256}.${Math.floor(n / 256) % 256}.${n % 256}`;

/** What a formaldef reads as `world`: what the suite says of it, what each actor signs in with, and who calls. */
function worldOf(model: Model, kase: Case): Record<string, unknown> {
  const actors = credentialsOf(model);
  return { ...model.world, actors, requester: { name: kase.given.actor, ...actors[kase.given.actor] } };
}

async function call(api: Browser, operation: Operation, input: unknown): Promise<Answer> {
  const { path, rest } = addressed(operation.entry.path, input);
  if (operation.entry.method === 'GET') return api.call('GET', `${path}${queryOf(rest)}`);
  // Nothing left to say is said as an empty object: what is sent is JSON, whatever the method.
  return api.call(operation.entry.method, path, rest ?? {});
}

async function browsers(reach: Reach, model: Model, operation: Operation, kase: Case, origin: string, heard: Ears): Promise<{ requester: Browser; witnesses: Record<string, Browser> }> {
  const witnesses: Record<string, Browser> = {};
  const held: Record<string, Credentials | null> = credentialsOf(model);
  for (const name of witnessesOf(operation, kase)) {
    if (!(name in held)) throw new Error(`nobody is called "${name}" in the world`);
    witnesses[name] = await browserOf(reach.config, origin, name, held[name] ?? null, heard.of(name));
  }
  const { actor } = kase.given;
  return { requester: await browserOf(reach.config, origin, actor, held[actor] ?? null, heard.of(actor)), witnesses };
}

async function run(reach: Reach, model: Model, meaning: Meaning, operation: Operation, kase: Case, origin: string, heard: Ears): Promise<string[]> {
  await atRest(reach);
  await reach.config.background(kase.given.seed);
  const { requester, witnesses } = await browsers(reach, model, operation, kase, origin, heard);
  const world = worldOf(model, kase);
  heard.doing('observes, before');
  const before = await observe(reach, model, requester, witnesses);
  const input = typeof kase.input === 'string' ? meaning.value(kase.input, { before, world }, 'given') : kase.input;
  heard.doing('calls');
  const answer = await call(requester, operation, input);
  // What an operation starts and does not wait for is part of what it brings about: the state is observed once it is done.
  if (operation.entry.method !== 'GET' && answer.status < 400) await atRest(reach);
  heard.doing('observes, after');
  const after = await observe(reach, model, requester, witnesses);
  return [...inputMisfit(operation, kase, input, meaning), ...judge(operation, kase, { input, world, before, after, status: answer.status, body: answer.body }, meaning, reach.config.refusal)];
}

/** Runs a case. What keeps it from running at all is told as a finding, in other words than a failure of the product. */
export async function runCase(reach: Reach, model: Model, meaning: Meaning, operation: Operation, kase: Case, at: { run: number; n: number; listening?: boolean }): Promise<Outcome> {
  const started = Date.now();
  const heard = ears(at.listening ?? false);
  try {
    return { kase, findings: await run(reach, model, meaning, operation, kase, originOf(at.run, at.n), heard), ms: Date.now() - started, wire: heard.wire };
  } catch (error) {
    return { kase, findings: [`the case could not be run: ${error instanceof Error ? error.message : error}`], ms: Date.now() - started, wire: heard.wire };
  }
}
