// What a formaldef means: an expression in Elo (elo-lang.org), compiled once and applied to what
// was observed. It reads the names of its moment (naming.ts), over `_`: what was observed, whole.
// It can do nothing else: Elo has no input or output of its own.
import { compileToJavaScript, parse, typecheck, typecheckWithType } from '@enspirit/elo';
import type { Expr } from '@enspirit/elo';
import { DateTime, Duration, Interval } from 'luxon';
import { NOTHING_NAMED, explained, misnamed, relationsType, sourceOf, typedSourceOf } from './naming.ts';
import type { Exchanged, Moment, Names } from './naming.ts';

type Compiled = (context: unknown) => unknown;

const firstLine = (error: unknown): string => String(error instanceof Error ? error.message : error).split('\n')[0] ?? '';

/** What an expression Elo has read is applied as: a function of what it is given, as `_`. */
export function applied(tree: Expr): Compiled {
  const javascript = compileToJavaScript(tree);
  return new Function('DateTime', 'Duration', 'Interval', `return (${javascript})`)(DateTime, Duration, Interval) as Compiled;
}

const compiled = (source: string): Compiled => applied(parse(source));

/** What the sentences of a suite are decided by. */
export interface Meaning {
  /** What an expression said at a moment gives for what was observed. Throws, in a line, when Elo cannot read it or it fails. */
  value(source: string, context: unknown, moment: Moment): unknown;
  /** What keeps a value from being of a type of the suite, in a line; nothing when it is one. */
  misfit(type: string, value: unknown): string | null;
  /**
   * What is wrong in an expression before it is ever applied; nothing when Elo reads it. One with
   * no moment is read as it is written. One with a moment is also read under the types the suite
   * says, with those of what its operation exchanges: a member no type has is told.
   */
  unreadable(source: string, moment?: Moment, exchanged?: Exchanged): string | null;
  /** Whether what a name of the suite gives is true or false, as far as Elo can tell before it is applied: nothing where it cannot. */
  decides(name: string): boolean | null;
}

/** The meaning of a suite: its expressions, under the names it gives, and its types as the modules declare them. */
export function meaningOf(types: string, names: Names = NOTHING_NAMED): Meaning {
  const known = new Map<string, Compiled>();
  const expression = (source: string): Compiled => {
    if (!known.has(source)) known.set(source, compiled(source));
    return known.get(source)!;
  };
  const said = new Map<string, string>();
  const at = (source: string, moment: Moment): Compiled => {
    const key = `${moment}\n${source}`;
    if (!said.has(key)) said.set(key, sourceOf(source, moment, names));
    return expression(said.get(key)!);
  };
  const value = (source: string, context: unknown, moment: Moment): unknown => {
    try {
      return at(source, moment)(context);
    } catch (error) {
      throw new Error(firstLine(error));
    }
  };
  const prelude = `${types}\n${relationsType(names)}`;
  const unreadable = (source: string, moment?: Moment, exchanged?: Exchanged): string | null =>
    moment ? misnamed(source, names) ?? explained(unread(() => at(source, moment)), names) ?? mistyped(`${prelude}\n${typedSourceOf(source, moment, names, exchanged)}`) : unread(() => expression(source));
  const decides = (name: string): boolean | null => truthOf(`${prelude}\n${typedSourceOf(name, 'post', names)}`);
  return { value, misfit: (type, given) => misfit(expression, types, type, given), unreadable, decides };
}

function misfit(expression: (source: string) => Compiled, types: string, type: string, value: unknown): string | null {
  try {
    return readFor(value, expression(`${types}\n_ |> ${type}`)(value));
  } catch (error) {
    return firstLine(error);
  }
}

const isData = (value: unknown): value is Record<string, unknown> => Array.isArray(value) || (Boolean(value) && Object.getPrototypeOf(value) === Object.prototype);

/**
 * The member where Elo read a text for what the type says, in a line as Elo says its own; nothing
 * when it did not. Elo gives a value the type it is asked for where it can: right of a date,
 * which JSON says as a text and no other way, and not of `"12"` where an Int is said, which is a
 * text to whoever gets the answer. Where a type says a number or a text, in that order, a text
 * that reads as a number is refused: `String|Int` says the same and takes both.
 */
export function readFor(given: unknown, dressed: unknown, at = ''): string | null {
  if (typeof given === 'string') return typeof dressed === 'number' || typeof dressed === 'boolean' ? `${at || '.'}: expected ${typeof dressed === 'number' ? 'a number' : 'true or false'}, got the text ${JSON.stringify(given)}` : null;
  if (!isData(given) || !isData(dressed)) return null;
  for (const [member, value] of Object.entries(given)) {
    const found = readFor(value, (dressed as Record<string, unknown>)[member], `${at}.${member}`);
    if (found) return found;
  }
  return null;
}

/** A member that no type of the suite has: read, it would give `null` and say nothing. */
function mistyped(typed: string): string | null {
  try {
    const found = typecheck(parse(typed)).find((one) => one.code === 'unknown-field');
    const [, member, has] = found?.message.match(/^'(\w+)' is not a field of .*Declared: (.*?)\.?$/s) ?? [];
    return found ? (member ? `"${member}" is not a member of what it is read of, which has: ${has}` : found.message) : null;
  } catch (error) {
    return `its types cannot be checked: ${firstLine(error)}`;
  }
}

/** Whether an expression, or what the function it names gives, is true or false; nothing where Elo does not know its type. */
function truthOf(typed: string): boolean | null {
  try {
    const { type } = typecheckWithType(parse(typed));
    const given = type.kind === 'fn' ? type.result : type;
    return !given || given.kind === 'any' ? null : given.kind === 'bool';
  } catch {
    return null;
  }
}

function unread(read: () => unknown): string | null {
  try {
    read();
    return null;
  } catch (error) {
    return firstLine(error);
  }
}

/** The names of the types a file of Elo types declares. */
export const typesDeclared = (types: string): string[] => [...types.matchAll(/^([A-Z]\w*)\s*=/gm)].map((match) => match[1] ?? '');
