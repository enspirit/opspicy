// What is told of a run, without what the world keeps to itself. Pure.
//
// The world of a suite holds what its actors sign in with, and what the system told once: a
// token a seed planted. A case may send them (an input computed from `world`), a system may say
// them back, and a sign-in that fails may name them. The page of a run is told none of it: a
// text that is one of those values is said as `•••`, and so is the part of a longer text that is
// one of eight characters or more, which nobody says by chance. A shorter one is a name as often
// as a secret (`member`, `fr`): it is hidden where it stands alone, and left inside a sentence.
import { credentialsOf } from '../suite.ts';
import type { Model } from '../suite.ts';
import type { Heard } from '../running.ts';

export const MASK = '•••';
const LONG = 8;

/** What is not told: every text the world holds, and of them the long ones, the longest first. */
export interface Secrets {
  all: Set<string>;
  long: string[];
}

const textsIn = (value: unknown): string[] => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : []);

/** The texts of the world, at whatever depth: what each actor signs in with, and what else `world.yml` says. */
export function secretsOf(model: Model): Secrets {
  const all = new Set([...textsIn(credentialsOf(model)), ...textsIn(model.world)].filter(Boolean));
  return { all, long: [...all].filter((one) => one.length >= LONG).sort((a, b) => b.length - a.length) };
}

/** A text, as it is told: the mask where it is a secret, or holds a long one. */
export const hidden = (text: string, { all, long }: Secrets): string => (all.has(text) ? MASK : long.reduce((told, secret) => told.split(secret).join(MASK), text));

/** Data, as it is told: each text of it hidden. The keys are left: they are names, not values. */
export function masked(value: unknown, secrets: Secrets): unknown {
  if (typeof value === 'string') return hidden(value, secrets);
  if (Array.isArray(value)) return value.map((one) => masked(one, secrets));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, masked(one, secrets)]));
}

/** A part of a path, as it is told: read as it was before it was made safe for a path, and left as it is written when nothing of it is hidden. */
function part(text: string, secrets: Secrets): string {
  let written = text;
  try {
    written = decodeURIComponent(text);
  } catch {
    // What is no part made safe is read as it stands.
  }
  const told = hidden(written, secrets);
  return told === written ? text : told.split(MASK).map(encodeURIComponent).join(MASK);
}

/** A path, as it is told: each part of its route and each value of its query hidden. */
export function maskedPath(path: string, secrets: Secrets): string {
  const [route = '', ...query] = path.split('?');
  const pair = (one: string): string => (one.includes('=') ? `${one.slice(0, one.indexOf('='))}=${part(one.slice(one.indexOf('=') + 1), secrets)}` : one);
  const asked = query.length ? `?${query.join('?').split('&').map(pair).join('&')}` : '';
  return `${route.split('/').map((one) => part(one, secrets)).join('/')}${asked}`;
}

/** What a case did, as it is told: of each call, where it went, what it sent and what it was answered. */
export function maskedWire(wire: Heard[], secrets: Secrets): Heard[] {
  return wire.map((one) => {
    if (!('method' in one)) return one;
    const sent = one.sent === undefined ? {} : { sent: masked(one.sent, secrets) };
    return { ...one, path: maskedPath(one.path, secrets), ...sent, body: masked(one.body, secrets) };
  });
}
