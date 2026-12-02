// One case, run: the Background is set, the state observed, the operation called once, the
// state observed again, and the whole judged.
//
//   Given  the Background is set, once the server is at rest, and who calls is signed in (and
//          whoever else looks on)
//
// What it did is kept in order, when the run asks to see it: its calls, and the steps that put
// it where it starts (the Background set, the server waited for), each with how long it took.
//   When   the entry is called with the input, and what it started is done
//   Then   judging.ts says what does not hold
import { Unrunnable, unrun, whole } from './finding.ts';
import type { Finding } from './finding.ts';
import { mutated } from './fuzzing.ts';
import { inputMisfit, judge } from './judging.ts';
import { readByCase } from './reach.ts';
import type { Meaning } from './meaning.ts';
import { observe, planOf } from './observing.ts';
import type { Decides, State } from './observing.ts';
import { addressed, queryOf } from './notation.ts';
import { witnessesOf } from './planning.ts';
import { credentialsOf } from './suite.ts';
import type { Case, Credentials, Model, Operation } from './suite.ts';
import { asking, atRest, browserOf } from './world.ts';
import type { Answer, Browser, Called, Hears, Reach } from './world.ts';

/** A call made for a case: by whom, and what for. */
export interface Exchange extends Called {
  who: string;
  doing: 'signs in' | 'observes, before' | 'calls' | 'observes, after' | 'observes, later';
}

/**
 * What a case does to be where it starts, which is no call of its own: its Background is set,
 * which puts the database in a seed, and the server is waited for until it has nothing under way.
 */
export interface Step {
  doing: 'sets the Background' | 'waits for the server';
  /** The Background that was set, by its name. */
  seed?: string;
  /** How long it took. */
  ms: number;
}

/** What a case did, in the order it did it: its calls, and the steps around them. */
export type Heard = Exchange | Step;

export interface Outcome {
  kase: Case;
  /** What does not hold, as who runs the case is told it: nothing when the case passes. */
  findings: string[];
  /** The same in the suite's own words, without what was seen of the system: what a report keeps. */
  kept: string[];
  /** How long it took, Background included. */
  ms: number;
  /** What it did, call by call and step by step, when the run asked to see it. */
  wire: Heard[];
}

/** The ears of a case: every call it makes is kept with who made it and what for, and every step with how long it took. Deaf, when nobody asked. */
interface Ears {
  wire: Heard[];
  doing(what: Exchange['doing']): void;
  of(who: string): Hears | undefined;
  /** Does a step, and keeps how long it took: what fails is still told to have been tried. */
  step(step: Omit<Step, 'ms'>, work: () => Promise<void>): Promise<void>;
}

function ears(listening: boolean): Ears {
  const wire: Heard[] = [];
  let now: Exchange['doing'] = 'signs in';
  const step: Ears['step'] = async (said, work) => {
    const started = Date.now();
    try {
      await work();
    } finally {
      if (listening) wire.push({ ...said, ms: Date.now() - started });
    }
  };
  return { wire, doing: (what) => void (now = what), of: (who) => (listening ? (called) => void wire.push({ who, doing: now, ...called }) : undefined), step };
}

/** Waits for the server to have nothing under way, where the suite can tell: said as a step only then. */
const rested = (reach: Reach, heard: Ears): Promise<void> => (reach.database && reach.config.atRest ? heard.step({ doing: 'waits for the server' }, () => atRest(reach)) : atRest(reach));

/** An origin nobody called from before: where a system counts by origin (wrong guesses, say), a case answers for its own only. */
export const originOf = (run: number, n: number): string => `10.${run % 256}.${Math.floor(n / 256) % 256}.${n % 256}`;

/** What a formaldef reads as `world`: what the suite says of it, what each actor signs in with, and who calls. */
export function worldOf(model: Model, kase: Case): Record<string, unknown> {
  const actors = credentialsOf(model);
  // Their name last: somebody who signs in with a `name` is still called what the world calls them.
  return { ...model.world, actors, requester: { ...actors[kase.given.actor], name: kase.given.actor } };
}

export async function call(api: Browser, operation: Operation, input: unknown): Promise<Answer> {
  const { path, rest } = addressed(operation.entry.path, input);
  if (operation.entry.method === 'GET') return api.call('GET', `${path}${queryOf(rest)}`);
  // Nothing left to say is said as an empty object: what is sent is JSON, whatever the method.
  return api.call(operation.entry.method, path, rest ?? {});
}

/** Somebody who is signed in for a case: their name, and what they sign in with. */
type Caller = [name: string, held: Credentials | null];

/**
 * Who a case signs in: who calls, and whoever looks on. Each is somebody of the world. A name the
 * world does not have is nobody, and so is one that every record has something under
 * (`constructor`): asked before the Background is set, since such a case cannot run.
 */
export function callersOf(model: Model, operation: Operation, kase: Case): { requester: Caller; witnesses: Caller[] } {
  const held = credentialsOf(model);
  const caller = (name: string): Caller => {
    if (!Object.hasOwn(held, name)) throw new Unrunnable(`nobody is called "${name}" in the world`);
    return [name, held[name] ?? null];
  };
  return { requester: caller(kase.given.actor), witnesses: witnessesOf(operation, kase).map(caller) };
}

async function browsers(reach: Reach, callers: ReturnType<typeof callersOf>, origin: string, heard: Ears): Promise<{ requester: Browser; witnesses: Record<string, Browser> }> {
  const witnesses: Record<string, Browser> = {};
  for (const [name, held] of callers.witnesses) witnesses[name] = await browserOf(reach.config, origin, name, held, heard.of(name));
  const [actor, held] = callers.requester;
  return { requester: await browserOf(reach.config, origin, actor, held, heard.of(actor)), witnesses };
}

/** Setting a Background empties the database. Whoever runs a case asks before; it is asked again here, where it is done, so that no caller sets one by forgetting to. */
export function mayEmpty(config: Reach['config']): void {
  if (config.mayEmptyTheDatabase !== true) throw new Unrunnable('the configuration does not say that the database may be emptied, and setting a Background empties it');
}

/** Nothing observed: what a key is decided over, which reads no state. */
const NOTHING = { seenBy: {}, db: {} };

/** What a key gives for a case: an expression of what the operation is given, answers and knows of the world. Nothing while what it reads is not there. */
export const deciding = (meaning: Meaning, said: { input: unknown; world: unknown; output?: unknown; steps?: unknown }): Decides => (source) => meaning.value(source, { ...said, before: NOTHING, after: NOTHING }, 'post');

/**
 * The operation as a case holds it. A counterexample made from the type of the input shows that
 * what is not of the type is refused, and nothing else: no clause of the operation is decided of an
 * input that is not one, so none is read, nobody looks on, and the state is observed for the input
 * alone, where the state gives it.
 */
const heldBy = (operation: Operation, kase: Case): Operation => (kase.mutation ? { ...operation, clauses: [] } : operation);

async function run(reach: Reach, model: Model, meaning: Meaning, said: Operation, kase: Case, origin: string, heard: Ears): Promise<Finding[]> {
  mayEmpty(reach.config);
  const operation = heldBy(said, kase);
  const callers = callersOf(model, operation, kase);
  await rested(reach, heard);
  await heard.step({ doing: 'sets the Background', seed: kase.given.seed }, () => reach.config.background(kase.given.seed));
  const { requester, witnesses } = await browsers(reach, callers, origin, heard);
  const lookers = { requester, witnesses, query: asking(reach) };
  const world = worldOf(model, kase);
  // What the case reads, as its clauses say it: a fast run is given its operation without the (+) clauses (mustOnly), a complete run with them.
  const read = readByCase(operation, kase, model);
  const looking = (said: { input: unknown; output?: unknown }): Promise<State> =>
    observe(lookers, model, planOf(read, model, Object.keys(witnesses), deciding(meaning, { ...said, world }), { complete: reach.complete }));
  heard.doing('observes, before');
  // An input the state gives is known once the state is: what it reads is looked at first, then what the case reads of what it is given.
  const given = typeof kase.input === 'string' ? await looking({ input: null }) : null;
  const example = given ? meaning.value(kase.input as string, { before: given, world }, 'given') : kase.input;
  // Made from the type, the case sends the input of its example, changed to miss the type in one way.
  const input = kase.mutation ? mutated(example, kase.mutation) : example;
  const before = await looking({ input });
  heard.doing('calls');
  const answer = await call(requester, operation, input);
  // What an operation starts and does not wait for is part of what it brings about: the state is observed once it is done.
  if (operation.entry.method !== 'GET' && answer.status < 400) await rested(reach, heard);
  heard.doing('observes, after');
  const after = await looking({ input, output: answer.body });
  const observed = { input, world, before, after, status: answer.status, body: answer.body };
  return [...inputMisfit(operation, kase, input, meaning), ...judge(operation, kase, observed, meaning, reach.config.refusal)];
}

/** What a case decided, from what was found: told whole to who runs it, and kept without what was seen. */
export const outcomeOf = (kase: Case, found: Finding[], ms: number, wire: Heard[] = []): Outcome => ({ kase, findings: found.map(whole), kept: found.map((one) => one.says), ms, wire });

/** Runs a case. What keeps it from running at all is told as a finding, in other words than a failure of the product. */
export async function runCase(reach: Reach, model: Model, meaning: Meaning, operation: Operation, kase: Case, at: { run: number; n: number; listening?: boolean }): Promise<Outcome> {
  const started = Date.now();
  const heard = ears(at.listening ?? false);
  const found = await run(reach, model, meaning, operation, kase, originOf(at.run, at.n), heard).catch((error) => [unrun(error)]);
  return outcomeOf(kase, found, Date.now() - started, heard.wire);
}
