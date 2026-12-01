// The words a module says, as they are written, become citizens: its predicates and functions,
// its conditions, its types. Pure: what cannot be read is told as a problem, and never guessed.
import { citizenOf, listOf, sentenceOf } from './citizens.ts';
import { placeOf } from './lines.ts';
import type { Lines } from './lines.ts';
import { RESERVED, definitionsUsed } from './naming.ts';
import { NO_REFUSAL, refuses, signatureOf, violatedOf } from './notation.ts';
import { sameSentence } from './suite.ts';
import type { Condition, Definition, DefinitionKind, Type } from './suite.ts';

type Problems = string[];

/** What one module says, as it is written: its state, its three lists, and the text of its types. */
export interface ModuleSaid {
  module: string;
  state?: unknown;
  predicates?: unknown;
  functions?: unknown;
  conditions?: unknown;
  types?: string;
  /** Where its files say what: by their name without `.yml`. */
  lines?: Partial<Record<'state' | 'predicates' | 'functions' | 'conditions', Lines>>;
}

const FILES: Record<DefinitionKind, 'predicates' | 'functions'> = { predicate: 'predicates', function: 'functions' };
const under = (where: string, problems: Problems): Problems => problems.map((problem) => `${where}: ${problem}`);

/** A predicate or a function: its name says what it is given, `board(id)`, and its formaldef is in Elo. */
function definitionOf(kind: DefinitionKind, item: unknown, module: string, problems: Problems, source: string): Definition | null {
  const written = citizenOf(kind, item, problems, { formaldef: true });
  if (!written.name || !written.formaldef) return null;
  try {
    return { kind, ...signatureOf(written.name), description: written.description, formaldef: written.formaldef, module, source };
  } catch (error) {
    problems.push(`${kind} "${written.name}": ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

/** The predicates and the functions of every module, each under a name of its own that nothing else has, and none said in terms of itself. */
export function definitionsOf(modules: ModuleSaid[], states: string[], problems: Problems): Definition[] {
  const read = (said: ModuleSaid, kind: DefinitionKind): Definition[] => {
    const mine: Problems = [];
    const place = placeOf(`${said.module}/${FILES[kind]}.yml`, said.lines?.[FILES[kind]]);
    const found = listOf('the file', said[FILES[kind]], mine).map((item, at) => definitionOf(kind, item, said.module, mine, place(at))).filter((one) => one !== null);
    problems.push(...under(`${said.module}/${FILES[kind]}.yml`, mine));
    return found;
  };
  const all = modules.flatMap((said) => [...read(said, 'predicate'), ...read(said, 'function')]);
  const names = all.map((one) => one.name);
  for (const name of new Set(names.filter((one, at) => names.indexOf(one) !== at))) problems.push(`"${name}" is said twice, of the predicates and the functions`);
  for (const one of all) if (RESERVED.includes(one.name) || states.includes(one.name)) problems.push(`${one.kind} "${one.name}": the name is taken by ${states.includes(one.name) ? 'a state' : 'the suite'}`);
  for (const one of all) {
    try {
      definitionsUsed(one.name, all);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    }
  }
  return all;
}

/** A condition: a sentence with its formaldef, and for some how it is violated. Named after where it stands when it gives itself no name. */
function conditionOf(item: unknown, module: string, at: number, problems: Problems, source: string): Condition | null {
  try {
    const { name, description, formaldef, mark, raw } = sentenceOf('a condition', item, ['violated']);
    if (!formaldef) throw new Error(`condition "${description}" says its "formaldef": what several operations say in the same words is decided once`);
    if (mark) problems.push(`condition "${description}" says no mark: the clause that says it does`);
    const violated = raw.violated === undefined ? undefined : violatedOf(raw.violated);
    if (violated && !refuses(violated.then)) problems.push(`condition "${description}": "violated": ${NO_REFUSAL}`);
    return { name: name ?? `${module}/conditions/${at + 1}`, description, formaldef, module, source, ...(violated ? { violated } : {}) };
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
    return null;
  }
}

/** The conditions of every module: a sentence is said once, wherever. */
export function conditionsOf(modules: ModuleSaid[], problems: Problems): Condition[] {
  const all = modules.flatMap((said) => {
    const mine: Problems = [];
    const place = placeOf(`${said.module}/conditions.yml`, said.lines?.conditions);
    const found = listOf('the file', said.conditions, mine).map((item, at) => conditionOf(item, said.module, at, mine, place(at))).filter((one) => one !== null);
    problems.push(...under(`${said.module}/conditions.yml`, mine));
    return found;
  });
  for (const [at, one] of all.entries()) if (all.findIndex((other) => sameSentence(other.description, one.description)) !== at) problems.push(`condition "${one.description}" is said twice: its formaldef is given once`);
  return all;
}

const DECLARED = /^([A-Z]\w*)\s*=\s*/;
const COMMENT = /^#\s?/;

/**
 * The types a module declares, each a citizen: the comment right above it describes it, its name
 * is what it declares, and what follows `=` is its formaldef, up to the next declaration or comment.
 */
export function typesOf(text: string, module: string, problems: Problems = []): Type[] {
  const lines = text.split('\n');
  const starts = lines.flatMap((line, at) => (DECLARED.test(line) ? [at] : []));
  return starts.map((at) => {
    let first = at;
    while (first > 0 && COMMENT.test(lines[first - 1] ?? '')) first--;
    let last = at + 1;
    while (last < lines.length && !DECLARED.test(lines[last] ?? '') && !COMMENT.test(lines[last] ?? '')) last++;
    const name = (lines[at] ?? '').match(DECLARED)?.[1] ?? '';
    const description = lines.slice(first, at).map((line) => line.replace(COMMENT, '').trim()).join(' ').trim();
    if (!description) problems.push(`${module}/types.elo: type "${name}" says its description, in a comment right above it`);
    return { name, description, formaldef: lines.slice(at, last).join('\n').replace(DECLARED, '').trimEnd(), module, source: `${module}/types.elo:${at + 1}` };
  });
}
