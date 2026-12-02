// One scenario, run: its Background is set once, each of its actors signed in once, and its steps
// called in order, each from the state the one before left.
//
//   Given  the Background is set, and whoever calls or looks on, in any step, is signed in
//   When   a step is called: the state is observed, the entry called, the state observed again
//   Then   it is judged as the case it is (judging.ts), where the chain has arrived: `old` is the
//          state right before its call
//   Then eventually   what it says holds a moment later is asked of a state observed again and
//          again, until all of it holds of one observation, or the time it is given has passed
//
// A step that fails ends the scenario: those after it would start from a state nobody said, and
// are told as not run.
import { Unrunnable, unrun, whole } from './finding.ts';
import type { Finding } from './finding.ts';
import { about, excerpt, inputMisfit, judge } from './judging.ts';
import type { Meaning } from './meaning.ts';
import { witnessesNamed } from './naming.ts';
import { observe, planOf } from './observing.ts';
import type { Lookers, State } from './observing.ts';
import { witnessesOf } from './planning.ts';
import { readByCase, readByClauses } from './reach.ts';
import type { Reads } from './reach.ts';
import { call, deciding, mayEmpty, originOf, worldOf } from './running.ts';
import type { Exchange, Heard } from './running.ts';
import { credentialsOf, named } from './suite.ts';
import type { Model, Operation, Scenario, Step } from './suite.ts';
import { asking, atRest, browserOf } from './world.ts';
import type { Browser, Hears, Reach } from './world.ts';

/** How long what holds eventually is waited for, when neither the step nor the configuration says. */
export const WITHIN = 10_000;

export interface StepOutcome {
  step: Step;
  /** Whether it was called: a step after one that fails is not. */
  ran: boolean;
  /** What does not hold, as who runs it is told: nothing when the step passes. */
  findings: string[];
  /** The same in the suite's own words, without what was seen of the system. */
  kept: string[];
  ms: number;
  /** How long what it says holds eventually took to hold, when it says some and it did. */
  waited?: number;
  /** What it did, call by call, when the run asked to see it. */
  wire: Heard[];
}

export interface ScenarioOutcome {
  scenario: Scenario;
  /** What kept it from starting: its Background, or somebody who could not be signed in. Nothing when its steps were reached. */
  findings: string[];
  kept: string[];
  steps: StepOutcome[];
  ms: number;
  /** What it did before its first step: its Background set, and who signed in. */
  wire: Heard[];
}


/** The ears of a scenario: every call is kept where it is now listening, with who made it and what for. Deaf, when nobody asked. */
interface Ears {
  into(wire: Heard[]): void;
  doing(what: Exchange['doing']): void;
  of(who: string): Hears | undefined;
  step(said: { doing: 'sets the Background' | 'waits for the server'; seed?: string }, work: () => Promise<void>): Promise<void>;
}

function ears(listening: boolean): Ears {
  let wire: Heard[] = [];
  let now: Exchange['doing'] = 'signs in';
  return {
    into: (next) => void (wire = next),
    doing: (what) => void (now = what),
    of: (who) => (listening ? (called) => void wire.push({ who, doing: now, ...called }) : undefined),
    step: async (said, work) => {
      const started = Date.now();
      try {
        await work();
      } finally {
        if (listening) wire.push({ ...said, ms: Date.now() - started });
      }
    },
  };
}

const rested = (reach: Reach, heard: Ears): Promise<void> => (reach.database && reach.config.atRest ? heard.step({ doing: 'waits for the server' }, () => atRest(reach)) : atRest(reach));
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const together = (all: Reads[]): Reads => ({ reads: all.flatMap((one) => one.reads), whole: all.some((one) => one.whole) });
const took = (ms: number): string => (ms >= 1000 ? `${ms % 1000 ? (ms / 1000).toFixed(1) : ms / 1000} s` : `${ms} ms`);

/** The operation a step calls: one of the suite, as the suite was read to say. */
const calledBy = (step: Step, operations: Operation[]): Operation => {
  const operation = named(operations, step.call);
  if (!operation) throw new Unrunnable(`"${step.call}" is not an operation of the suite`);
  return operation;
};

/** The case of a step with everything it says: what holds a moment later is read, and looked at, as what it shows right after its call. */
const saidBy = (step: Step): Step['kase'] => ({ ...step.kase, and: [...step.kase.and, ...step.eventually] });

/** Who looks on in a step: those its sentences, those of its operation and what triggers it name, `seenBy.admin.boards`. */
const lookingOn = (step: Step, operation: Operation): string[] => [...new Set([...witnessesOf(operation, saidBy(step)), ...witnessesNamed(step.triggered?.formaldef ?? '')])];

/** Who a scenario signs in: whoever calls a step of it, and whoever looks on in one. */
const actorsOf = (scenario: Scenario, operations: Operation[]): string[] => [...new Set(scenario.steps.flatMap((step) => [step.kase.given.actor, ...lookingOn(step, calledBy(step, operations))]))];

interface Chain {
  reach: Reach;
  model: Model;
  meaning: Meaning;
  operations: Operation[];
  browsers: Map<string, Browser>;
  heard: Ears;
  /** How long what holds eventually is waited for, where a step does not say. */
  within: number;
}

/**
 * What holds a moment after a call: asked of what its sentences read, observed again and again at
 * a growing interval, until they all hold of one same observation. What was observed last is what
 * is told of those that do not, when the time they are given has passed.
 */
async function eventually(chain: Chain, step: Step, lookers: Lookers, witnesses: string[], observed: Parameters<typeof judge>[2]): Promise<{ found: Finding[]; waited: number }> {
  const { model, meaning, reach } = chain;
  const read = readByClauses(step.eventually, model);
  const within = step.within ?? chain.within;
  const started = Date.now();
  chain.heard.doing('observes, later');
  for (let wait = 25; ; wait = Math.min(wait * 2, 1000)) {
    const seen = await observe(lookers, model, planOf(read, model, witnesses, deciding(meaning, { input: observed.input, output: observed.body, world: observed.world }), { complete: reach.complete }));
    const context = { ...observed, after: seen, output: observed.body };
    const left = step.eventually.flatMap((clause) => about(meaning, clause, context, true, `does not hold within ${took(within)}`));
    const waited = Date.now() - started;
    if (!left.length) return { found: [], waited };
    if (waited >= within) return { found: left.map((one) => (one.saw === undefined ? { ...one, saw: `last seen, ${excerpt(seen)}` } : one)), waited };
    await pause(Math.min(wait, within - waited));
  }
}

/** One step: observed, called, observed, and judged as the case it is; then what it says holds eventually. */
async function stepped(chain: Chain, step: Step): Promise<{ found: Finding[]; waited?: number }> {
  const { reach, model, meaning, heard } = chain;
  const operation = calledBy(step, chain.operations);
  const kase = step.kase;
  const said = saidBy(step);
  const witnesses = lookingOn(step, operation);
  const lookers: Lookers = { requester: chain.browsers.get(kase.given.actor)!, witnesses: Object.fromEntries(witnesses.map((name) => [name, chain.browsers.get(name)!])), query: asking(reach) };
  const world = worldOf(model, kase);
  const read = together([readByCase(operation, said, model), ...(step.triggered ? [readByClauses([step.triggered], model)] : [])]);
  const looking = (given: { input: unknown; output?: unknown }): Promise<State> => observe(lookers, model, planOf(read, model, witnesses, deciding(meaning, { ...given, world }), { complete: reach.complete }));
  heard.doing('observes, before');
  // An input the state gives is of the state the chain has reached.
  const given = typeof kase.input === 'string' ? await looking({ input: null }) : null;
  const input = given ? meaning.value(kase.input as string, { before: given, world }, 'given') : kase.input;
  const before = await looking({ input });
  // What triggers the operation holds of the state the step before left, or nothing would have it performed: it is not called.
  const untriggered = step.triggered ? about(meaning, step.triggered, { input, before, world }, true, `does not hold before the call: nothing triggers ${operation.name} in the state the scenario has reached`) : [];
  if (untriggered.length) return { found: untriggered };
  heard.doing('calls');
  const answer = await call(lookers.requester, operation, input);
  if (operation.entry.method !== 'GET' && answer.status < 400) await rested(reach, heard);
  heard.doing('observes, after');
  const after = await looking({ input, output: answer.body });
  const observed = { input, world, before, after, status: answer.status, body: answer.body };
  const found = [...inputMisfit(operation, kase, input, meaning), ...judge(operation, kase, observed, meaning, reach.config.refusal)];
  if (found.length || !step.eventually.length) return { found };
  return eventually(chain, step, lookers, witnesses, observed);
}

/** Where a scenario starts: its Background set, once the server is at rest, and each of its actors signed in, once. */
async function started(reach: Reach, model: Model, scenario: Scenario, operations: Operation[], origin: string, heard: Ears): Promise<Map<string, Browser>> {
  mayEmpty(reach.config);
  const held = credentialsOf(model);
  const actors = actorsOf(scenario, operations);
  for (const name of actors) if (!Object.hasOwn(held, name)) throw new Unrunnable(`nobody is called "${name}" in the world`);
  await rested(reach, heard);
  await heard.step({ doing: 'sets the Background', seed: scenario.given }, () => reach.config.background(scenario.given));
  const browsers = new Map<string, Browser>();
  for (const name of actors) browsers.set(name, await browserOf(reach.config, origin, name, held[name] ?? null, heard.of(name)));
  return browsers;
}

const notRun = (step: Step): StepOutcome => ({ step, ran: false, findings: [], kept: [], ms: 0, wire: [] });

/** A scenario that could not start, as it is told: in the words of a scenario, where a case says the same of itself. */
const unstarted = (error: unknown): Finding => {
  const found = unrun(error);
  return { ...found, says: found.says.replace(/^the case could not be run/, 'the scenario could not be run') };
};

/**
 * Runs a scenario. What keeps it from starting is told of the scenario, and what keeps a step from
 * running of that step, each in other words than a failure of the system. The steps after one that
 * fails are not run.
 */
export async function runScenario(reach: Reach, model: Model, meaning: Meaning, scenario: Scenario, operations: Operation[], at: { run: number; n: number; listening?: boolean; within?: number }): Promise<ScenarioOutcome> {
  const begun = Date.now();
  const heard = ears(at.listening ?? false);
  const wire: Heard[] = [];
  heard.into(wire);
  let browsers: Map<string, Browser>;
  try {
    browsers = await started(reach, model, scenario, operations, originOf(at.run, at.n), heard);
  } catch (error) {
    const found = unstarted(error);
    return { scenario, findings: [whole(found)], kept: [found.says], steps: scenario.steps.map(notRun), ms: Date.now() - begun, wire };
  }
  const chain: Chain = { reach, model, meaning, operations, browsers, heard, within: at.within ?? WITHIN };
  const steps: StepOutcome[] = [];
  let failed = false;
  for (const step of scenario.steps) {
    if (failed) {
      steps.push(notRun(step));
      continue;
    }
    const from = Date.now();
    const heardHere: Heard[] = [];
    heard.into(heardHere);
    const { found, waited } = await stepped(chain, step).catch((error) => ({ found: [unrun(error)], waited: undefined }));
    steps.push({ step, ran: true, findings: found.map(whole), kept: found.map((one) => one.says), ms: Date.now() - from, ...(waited === undefined ? {} : { waited }), wire: heardHere });
    failed = found.length > 0;
  }
  return { scenario, findings: [], kept: [], steps, ms: Date.now() - begun, wire };
}
