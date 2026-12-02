// A scenario: a user journey. What somebody does with the system, call after call, and what they
// find: a chain of operations from one Background, each called where the one before left the
// state. A file each, in `specification/scenarios/`, which is no module. Pure: read from YAML
// already parsed, with everything that cannot be read told, as an operation is (reading.ts).
//
// The journey is said first, in words alone, for whoever reads it to say whether it is the right
// one. What each of its lines is, formally, is said after it, and found by its sentence, as a
// clause finds the condition that says its sentence.
//
//   name: A board is made, then read
//   description: What a member makes is there for them to read.
//   given: test/base                              a Background, set once
//   journey: |
//     When a member makes a board                 an operation, called
//     Then it is theirs alone                     the state right after it
//     Then eventually it is counted               what holds a moment later
//   steps:                                        what each line is, usually in the order of the journey
//     - when: a member makes a board              of a When: the operation called, and with what
//       as: member
//       call: CreateBoard
//       input: { name: Suppliers }
//       then: 201
//       within: 5s                                how long what holds eventually is waited for
//     - then: it is theirs alone                  of a Then: its formaldef
//       formaldef: "!output.shared"
//
// A step is a case, where the chain has arrived: an example, or a counterexample when it says what
// it is `for`. Everything a case checks is checked of it. It reads the state, and nothing else of
// the steps before it: a step has no name.
import { listOf, record, text } from './citizens.ts';
import { whole } from './finding.ts';
import { inputMisfit } from './judging.ts';
import { placeOf } from './lines.ts';
import type { Lines, Place } from './lines.ts';
import type { Meaning } from './meaning.ts';
import { marked, thenOf } from './notation.ts';
import { attempt, forOf, meant, saidAmiss, unknownKeys } from './reading.ts';
import { TRIGGER, named, sameSentence } from './suite.ts';
import type { Case, Clause, Model, Operation, Scenario, Step } from './suite.ts';

type Raw = Record<string, unknown>;
type Problems = string[];

/** Where the scenarios of a suite are: a directory of its specification that is no module. */
export const SCENARIOS = 'scenarios';

const SCENARIO_KEYS = ['name', 'description', 'given', 'journey', 'steps'];
const STEP_KEYS = ['when', 'as', 'call', 'input', 'then', 'for', 'triggered by', 'within'];
const CHECK_KEYS = ['then', 'formaldef'];
const UNITS: Record<string, number> = { ms: 1, s: 1000, m: 60_000 };

/** `15s`, `500ms`, `2m`: how long something is waited for, in milliseconds. */
export function withinOf(written: unknown): number {
  const [, amount, unit] = String(written ?? '').match(/^\s*(\d+(?:\.\d+)?)\s*(ms|s|m)\s*$/) ?? [];
  if (!amount || !unit || Number(amount) <= 0) throw new Error(`within: expected how long, as in "15s", "500ms" or "2m", got ${written === undefined ? 'nothing' : JSON.stringify(written)}`);
  return Math.round(Number(amount) * UNITS[unit]!);
}

/** The case a step is, and the operation it calls: an example, or a counterexample when it says what it is `for`. */
function calledBy(raw: Raw, operations: Operation[], mine: Problems): { operation?: Operation; said: Pick<Case, 'kind' | 'for' | 'input' | 'then'> & { actor: string } } {
  const call = text(raw.call);
  const operation = call ? named(operations, call) : undefined;
  if (!call) mine.push('it says its "call": the operation it calls, by its name');
  else if (!operation) mine.push(`"${call}" is not an operation of the suite`);
  if (!text(raw.as)) mine.push('it says who calls, "as": somebody of the world');
  const then = attempt(mine, () => thenOf(raw.then), { status: 0 });
  const violated = forOf(raw.for, mine);
  return { operation, said: { kind: violated ? 'counterexample' : 'example', for: violated || undefined, actor: text(raw.as), input: raw.input ?? null, then } };
}

/** What triggers the operation called, as the step says it: a `ReqTrig` of the operation, in its words, with the formaldef that is checked. */
function triggeredBy(written: unknown, operation: Operation | undefined, mine: Problems): Clause | undefined {
  if (written === undefined || !operation) return undefined;
  const says = attempt(mine, () => marked(text(written)).description, text(written));
  const trigger = operation.clauses.find((clause) => clause.kind === TRIGGER && sameSentence(clause.description, says));
  if (!trigger) mine.push(`"triggered by": "${says}" is not what triggers ${operation.name}: a ${TRIGGER} of it, in its words`);
  else if (!trigger.formaldef) mine.push(`"triggered by": "${says}" has no formaldef: nothing would check that ${operation.name} is triggered`);
  return trigger?.formaldef ? trigger : undefined;
}

/** A line of a journey: what somebody does, or what is found after it, right away or a moment later. */
interface Line {
  /** The word it starts with: `When`, `Then`, `And` or `But`. */
  word: string;
  kind: 'when' | 'then' | 'eventually';
  says: string;
  /** Its place in the text, from 0. */
  at: number;
}

/**
 * The lines of a journey, a sentence each: `When` somebody does something, `Then` what is found
 * right after it, `Then eventually` what is found a moment later; `And` and `But` carry on with
 * what the line before said. An empty line, and one that starts with `#`, say nothing.
 */
function journeyOf(written: unknown, problems: Problems): Line[] {
  if (typeof written !== 'string' || !written.trim()) {
    problems.push('the scenario says its "journey": what somebody does and what they find, a line each, "When …" then "Then …"');
    return [];
  }
  const found: Line[] = [];
  written.split('\n').forEach((line, at) => {
    const said = line.trim();
    if (!said || said.startsWith('#')) return;
    const told = `the journey, line ${at + 1}, "${said}"`;
    const [, word, rest = ''] = said.match(/^(When|Then|And|But)\s+(\S.*)$/) ?? [];
    const last = found[found.length - 1]?.kind;
    if (/^Given\b/.test(said)) return void problems.push(`${told}: where a journey starts is the Background of the scenario, which its "given" says by its name`);
    if (!word) return void problems.push(`${told}: a line of a journey starts with When, Then, And or But, and says a sentence`);
    if (word !== 'When' && !last) return void problems.push(`${told}: a journey starts with When: nothing is found before somebody did something`);
    const [, later] = rest.match(/^eventually,?\s+(\S.*)$/) ?? [];
    const then = word === 'Then' || last !== 'when';
    const kind = word === 'When' ? 'when' : then && later ? 'eventually' : word === 'Then' ? 'then' : last!;
    found.push({ word, kind, says: kind === 'eventually' && later ? later : rest, at });
  });
  if (!found.length) problems.push('the scenario says its "journey": what somebody does and what they find, a line each, "When …" then "Then …"');
  return found;
}

/**
 * The formal part of a journey: what each of its lines is, an entry each, found by its sentence. An
 * entry that says `when` is what a When is, a step, whose `then` is what is answered; one that
 * says `then` alone, what a Then is, with its formaldef. One list, which is usually written in the
 * order of the journey, and need not be. An entry two say, and one no line of the journey says,
 * are told.
 */
function formalOf(raw: Raw, lines: Line[], problems: Problems): { steps: Raw[]; checks: Raw[] } {
  const entries = listOf('"steps"', raw.steps, problems).map(record);
  const steps = entries.filter((entry) => 'when' in entry);
  const checks = entries.filter((entry) => !('when' in entry) && 'then' in entry);
  entries.forEach((entry, at) => {
    if (!('when' in entry) && !('then' in entry)) problems.push(`"steps", entry ${at + 1}: it is the formal part of a line of the journey, and says its sentence: as its "when", of a When, or as its "then", of a Then`);
  });
  for (const [says, all] of [['when', steps], ['then', checks]] as const) {
    const sentences = all.map((entry) => text(entry[says]));
    const line = says === 'when' ? 'When' : 'Then';
    sentences.forEach((sentence, at) => {
      if (!sentence) return void problems.push(`"steps": a "${says}" says the sentence of the ${line} it is the formal part of`);
      if (sentences.findIndex((other) => sameSentence(other, sentence)) !== at) return void problems.push(`"steps": two say the ${line} "${sentence}"`);
      if (!lines.some((one) => (one.kind === 'when') === (says === 'when') && sameSentence(one.says, sentence))) problems.push(`"steps": "${sentence}" is said by no ${line} of the journey: it is the formal part of a line of it, in its words`);
    });
  }
  return { steps, checks };
}

/** What a Then of the journey is, as a clause reads it: its sentence with the formaldef its entry of "steps" gives it, or its sentence alone, which a condition of the suite may decide. */
function checkOf(says: string, checks: Raw[], mine: Problems): unknown {
  const check = checks.find((one) => sameSentence(text(one.then), says));
  if (!check) return says;
  unknownKeys(check, CHECK_KEYS, 'what a Then is', mine);
  if (!text(check.formaldef)) mine.push(`"${says}" says its formaldef, under "steps": a Then that has none is told, and is said in the journey alone`);
  return { description: says, formaldef: check.formaldef };
}

/** A step: a When of the journey, with what its formal part says of it, and the lines after it that say what is found. */
function stepOf(line: Line, shown: Line[], at: number, formal: { steps: Raw[]; checks: Raw[] }, scenario: { name: string; given: string }, model: Model, operations: Operation[], problems: Problems, place: (line: Line) => string): Step | null {
  const when = line.says;
  const raw = formal.steps.find((entry) => sameSentence(text(entry.when), when));
  if (!raw) {
    problems.push(`step ${at + 1}, "${when}": no entry of "steps" says it: what a When of the journey is, the operation it calls and with what, is said there, by its "when"`);
    return null;
  }
  const where = `${scenario.name}/steps/${at + 1}`;
  const mine: Problems = [];
  // What a step shows was said under it, once: it is said in the journey, in words, and its formaldef in an entry of its own.
  for (const key of ['and', 'eventually']) if (key in raw) mine.push(`"${key}" is not said under a step: what a step shows is said in the journey, after its When, as "${key === 'and' ? 'Then …' : 'Then eventually …'}", and its formaldef in an entry of its own`);
  unknownKeys(Object.fromEntries(Object.entries(raw).filter(([key]) => key !== 'and' && key !== 'eventually')), STEP_KEYS, 'a step', mine);
  const { operation, said } = calledBy(raw, operations, mine);
  const clauses = (kind: 'and' | 'eventually'): Clause[] =>
    shown
      .filter((one) => one.kind === (kind === 'and' ? 'then' : 'eventually'))
      .map((one, n) => ({ one, clause: meant(kind, checkOf(one.says, formal.checks, mine), `${where}/${kind}/${n + 1}`, model, mine, place(one)) }))
      .flatMap(({ one, clause }) => (clause ? [{ ...clause, word: one.word }] : []));
  const [and, eventually] = [clauses('and'), clauses('eventually')];
  const triggered = triggeredBy(raw['triggered by'], operation, mine);
  const within = 'within' in raw ? attempt(mine, () => withinOf(raw.within), undefined) : undefined;
  if ('within' in raw && !eventually.length) mine.push('"within" is how long what holds eventually is waited for, and no line of the journey says "Then eventually …" after it');
  const kase: Case = { kind: said.kind, name: where, source: place(line), description: when, for: said.for, given: { seed: scenario.given, actor: said.actor }, input: said.input, then: said.then, and, generated: false };
  // The Background is the scenario's, and is told once, there.
  // A journey says that a step is refused, in words: "Then Bob is refused". It is told: the refusal is what is checked, and it changes nothing.
  if (operation) mine.push(...saidAmiss({ ...kase, and: kase.kind === 'counterexample' ? [] : and, given: { seed: '', actor: kase.given.actor } }, operation, model));
  if (kase.kind === 'counterexample') {
    for (const clause of and) if (clause.formaldef) mine.push(`"${clause.description}" has a formaldef, after a step that is refused: a refusal changes nothing, and what the journey says of it is told`);
    if (eventually.length) mine.push('a refusal changes nothing: nothing holds eventually after a step that is refused');
  }
  problems.push(...mine.map((problem) => `step ${at + 1}, "${when}": ${problem}`));
  if (!operation) return null;
  return { name: where, source: place(line), description: when, word: line.word, call: operation.name, kase, ...(triggered ? { triggered } : {}), eventually, ...(within === undefined ? {} : { within }) };
}

/** A scenario, from its file, and from its text when it is known: a journey is written a line each, which a text folded into one line is not. */
export function scenarioOf(file: string, written: unknown, model: Model, operations: Operation[], lines?: Lines, source?: string): { scenario: Scenario; problems: Problems } {
  const raw = record(written);
  const problems: Problems = [];
  const place = placeOf(file, lines);
  const name = text(raw.name) || file;
  unknownKeys(raw, SCENARIO_KEYS, 'the scenario', problems);
  for (const key of ['name', 'description', 'given']) if (!text(raw[key])) problems.push(`the scenario says its "${key}"`);
  const given = text(raw.given);
  if (given && !named(model.backgrounds, given)) problems.push(`"${given}" is not a Background of backgrounds.yml`);
  if (typeof raw.journey === 'string' && source !== undefined && !/^journey:[ \t]*\|/m.test(source)) problems.push('the journey is a text, a line each: it is written under "journey: |"');
  const journey = journeyOf(raw.journey, problems);
  const formal = formalOf(raw, journey, problems);
  // A line of the journey is written where the text of the journey starts, and as many lines further as it is in it.
  const top = lines?.('journey');
  const writtenAt = (line: Line): string => (top === undefined ? place('journey') : `${file}:${top + 1 + line.at}`);
  const whens = journey.map((line, at) => ({ line, at })).filter(({ line }) => line.kind === 'when');
  const read = whens.map(({ line, at }, n) => stepOf(line, journey.slice(at + 1, whens[n + 1]?.at ?? journey.length), n, formal, { name, given }, model, operations, problems, writtenAt));
  const steps = read.filter((step) => step !== null);
  const scenario: Scenario = { file, name, source: place('name'), description: text(raw.description), given, steps };
  return { scenario, problems: [...new Set(problems)].map((problem) => `${file}: ${problem}`) };
}

/**
 * What Elo cannot read in a scenario, and an input that is not what its operation takes: asked
 * once the words of the suite are read, as of an operation. A sentence of a step is read as a
 * postcondition of the operation it calls is, with `steps` beside.
 */
export function unreadableSteps(scenario: Scenario, operations: Operation[], meaning: Meaning, types: string[]): Problems {
  const found = scenario.steps.flatMap((step, at) => {
    const operation = named(operations, step.call)!;
    const declared = (type?: string): string | undefined => (type && types.includes(type) ? type : undefined);
    const exchanged = { input: declared(operation.input), output: declared(operation.output) };
    const said = [...step.kase.and, ...step.eventually].filter((clause) => clause.formaldef).map((clause) => [`"${clause.description}"`, meaning.unreadable(clause.formaldef ?? '', 'post', exchanged)] as const);
    const given = typeof step.kase.input === 'string' ? [['its input', meaning.unreadable(step.kase.input, 'given')] as const] : [];
    const misgiven = typeof step.kase.input !== 'string' && exchanged.input ? inputMisfit(operation, step.kase, step.kase.input, meaning).map(whole) : [];
    return [...[...said, ...given].flatMap(([says, problem]) => (problem ? [`${says}: ${problem}`] : [])), ...misgiven].map((problem) => `step ${at + 1}, "${step.description}": ${problem}`);
  });
  return found.map((problem) => `${scenario.file}: ${problem}`);
}
