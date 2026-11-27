// What of a suite is run, and how much of it is told: asked by who runs it, through the
// environment. Pure: what was asked is read once, and decides.
//
//   O=boards            the operations whose name, file or route holds that text
//   METHOD=DELETE       those entered by that method
//   CASE=blank          the cases whose "when" holds that text
//   ROBUST=no           the examples only · only: the counterexamples · generated: those the conditions give
//   FAILFAST=yes        stops at the first case that fails
//   FAST=yes            the fast run: (+) clauses are told, nothing is read behind the front door
//   LOG_LEVEL=DEBUG     also tells what each case sent and was answered · TRACE: every call, the
//                       sign-ins and the observations too · WARN: only what fails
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

const holds = (text: string, part: string): boolean => text.toLowerCase().includes(part.toLowerCase());

/** Whether an operation is one of those asked for: by its name, its file or its route, and by its method. */
export const operationAsked = (operation: Operation, asked: Asked): boolean =>
  holds(`${operation.file} ${operation.name} ${operation.entry.path}`, asked.operation) && (!asked.method || operation.entry.method === asked.method);

const KINDS: Record<Asked['robust'], (kase: Case) => boolean> = {
  all: () => true,
  no: (kase) => kase.kind === 'example',
  only: (kase) => kase.kind === 'counterexample',
  generated: (kase) => kase.generated,
};

/** The cases asked for, of those an operation has. */
export const casesAsked = (cases: Case[], asked: Asked): Case[] => cases.filter((kase) => KINDS[asked.robust](kase) && holds(kase.description, asked.kase));

/** Whether a run is of the whole suite: one that is not says so, since it passes less. */
export const narrowed = (asked: Asked): string[] =>
  [asked.operation && `O=${asked.operation}`, asked.method && `METHOD=${asked.method}`, asked.kase && `CASE=${asked.kase}`, asked.robust !== 'all' && `ROBUST=${asked.robust}`].filter((one): one is string => Boolean(one));
