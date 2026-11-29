// What of a suite is run, and how much of it is told: asked by who runs it, through the
// environment. Pure: what was asked is read once, and decides.
//
//   O=boards            the operations whose name, file or route holds that text
//   METHOD=DELETE       those entered by that method
//   CASE=blank          the cases whose "when" holds that text
//   ROBUST=no           the examples only · only: the counterexamples · generated: those the conditions give
//   FAILFAST=yes        stops at the first case that fails
//   FAST=yes            the fast run: (+) clauses are told, nothing is read behind the front door,
//                       and each case observes what it reads and what its operation controls
//   LOG_LEVEL=DEBUG     also tells what each case sent and was answered · TRACE: every call, the
//                       sign-ins and the observations too · WARN: only what fails
//
// And what the command is given: one suite, --check, --fast, --report=<file>.
import type { Case, Operation } from './suite.ts';

export const ROBUST = ['all', 'no', 'only', 'generated'] as const;
export const LEVELS = ['warn', 'info', 'debug', 'trace'] as const;
const METHODS = ['GET', 'POST', 'PUT', 'DELETE'];

export interface Asked {
  operation: string;
  method: string;
  kase: string;
  robust: (typeof ROBUST)[number];
  failfast: boolean;
  fast: boolean;
  log: (typeof LEVELS)[number];
}

type Environment = Record<string, string | undefined>;

const YES = ['yes', 'true', '1', 'on'];
const NO = ['', 'no', 'false', '0', 'off'];

/** What was asked, and what of it cannot be understood: nothing is run on a guess. */
export function askedOf(env: Environment, flags: string[] = []): { asked: Asked; problems: string[] } {
  const problems: string[] = [];
  const said = (name: string): string => (env[name] ?? '').trim();
  const yes = (name: string): boolean => {
    if (![...YES, ...NO].includes(said(name).toLowerCase())) problems.push(`${name}=${said(name)}: yes or no`);
    return YES.includes(said(name).toLowerCase());
  };
  const among = <T extends string>(name: string, known: readonly T[], otherwise: T): T => {
    const given = said(name).toLowerCase() as T;
    if (said(name) && !known.includes(given)) problems.push(`${name}=${said(name)}: one of ${known.filter((one) => one !== otherwise).join(', ')}`);
    return said(name) && known.includes(given) ? given : otherwise;
  };
  const method = said('METHOD').toUpperCase();
  if (method && !METHODS.includes(method)) problems.push(`METHOD=${said('METHOD')}: one of ${METHODS.join(', ')}`);
  const asked: Asked = { operation: said('O'), method, kase: said('CASE'), robust: among('ROBUST', ROBUST, 'all'), failfast: yes('FAILFAST'), fast: yes('FAST') || flags.includes('--fast'), log: among('LOG_LEVEL', LEVELS, 'info') };
  return { asked, problems };
}

/** What the command is given beside the environment: the suite, and what to do of it. */
export interface Command {
  /** The suite, a directory: this one when none is named. */
  suite: string;
  check: boolean;
  /** The file the report is written to, when one is asked. */
  report?: string;
}

const FLAGS = ['--check', '--fast'];
const REPORT = '--report=';

/**
 * What the command is given, and what of it cannot be understood. A flag is held to what the
 * environment is: one misspelt (`--chek`) would otherwise be a run where a reading was asked.
 */
export function commandOf(args: string[]): { command: Command; problems: string[] } {
  const flags = args.filter((one) => one.startsWith('-'));
  const suites = args.filter((one) => !one.startsWith('-'));
  const reports = flags.filter((flag) => flag.startsWith(REPORT)).map((flag) => flag.slice(REPORT.length));
  const problems = [
    ...flags.filter((flag) => !FLAGS.includes(flag) && !flag.startsWith(REPORT)).map((flag) => `${flag}: one of ${FLAGS.join(', ')}, ${REPORT}<file>`),
    ...(reports.some((file) => !file) ? [`${REPORT}: the file the report is written to`] : []),
    ...(suites.length > 1 ? [`${suites.join(' ')}: one suite, a directory`] : []),
  ];
  return { command: { suite: suites[0] ?? '.', check: flags.includes('--check'), ...(reports.at(-1) ? { report: reports.at(-1) } : {}) }, problems };
}

const holds = (text: string, part: string): boolean => text.toLowerCase().includes(part.toLowerCase());

/** Whether an operation is one of those asked for: by its name, its file or its route, and by its method. */
export const operationAsked = (operation: Operation, asked: Asked): boolean =>
  holds(`${operation.file} ${operation.name} ${operation.entry.path}`, asked.operation) && (!asked.method || operation.entry.method === asked.method);

/**
 * What cannot be read, of what is run: a run narrowed to some operations is not stopped by the
 * file of another. A problem is that of the file it begins with, whole: what
 * `boards/operations/Read.yml` cannot say is not what `keyboards/operations/Read.yml` cannot.
 */
export function problemsAsked(problems: string[], operations: Operation[], asked: Asked): string[] {
  const others = operations.filter((operation) => !operationAsked(operation, asked)).map((operation) => `${operation.file}: `);
  return problems.filter((problem) => !others.some((file) => problem.startsWith(file)));
}

const KINDS: Record<Asked['robust'], (kase: Case) => boolean> = {
  all: () => true,
  no: (kase) => kase.kind === 'example',
  only: (kase) => kase.kind === 'counterexample',
  generated: (kase) => kase.generated,
};

/** The cases asked for, of those an operation has. */
export const casesAsked = (cases: Case[], asked: Asked): Case[] => cases.filter((kase) => KINDS[asked.robust](kase) && holds(kase.description, asked.kase));

/**
 * Whether an operation that ran no case is told all the same: it has none at all, and that
 * nothing shows it is a gap to tell. Not when the run was narrowed to some cases: it then says
 * nothing of an operation, whether it has other cases or none.
 */
export const toldWithNoCase = (all: Case[], asked: Asked): boolean => all.length === 0 && !asked.kase && asked.robust === 'all';

/** Whether a run is of the whole suite: one that is not says so, since it passes less. */
export const narrowed = (asked: Asked): string[] =>
  [asked.operation && `O=${asked.operation}`, asked.method && `METHOD=${asked.method}`, asked.kase && `CASE=${asked.kase}`, asked.robust !== 'all' && `ROBUST=${asked.robust}`].filter((one): one is string => Boolean(one));
