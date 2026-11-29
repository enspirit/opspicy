// What a small suite says, for the tests that need a model: its agents, its Backgrounds, its
// actors, and words in their long form. Not a test: what the tests start from.
import { signatureOf } from '../src/notation.ts';
import type { Definition, DefinitionKind } from '../src/suite.ts';

export const AGENTS = [
  { name: 'Visitor', description: 'Somebody who is not signed in.' },
  { name: 'Member', description: 'Somebody who signed in.', is: 'Visitor' },
  { name: 'Administrator', description: 'A member who runs the organisation.', is: 'Member' },
];

export const BACKGROUNDS = [{ name: 'test/base', description: 'An organisation, and its members.' }];

/** An actor: the agent they are, and what they sign in with, or nothing for somebody who is not signed in. */
export const actor = (name: string, is = 'Member', held: Record<string, unknown> | null = { email: `${name}@x.example`, password: 'p' }) => ({ name, description: `Somebody called ${name}.`, is, ...(held ? { with: held } : {}) });

export const ACTORS = [actor('admin', 'Administrator'), actor('member'), actor('visitor', 'Visitor', null)];

/** A predicate or a function, as its file says it. */
export const word = (name: string, formaldef: string) => ({ name, description: `What ${name} is.`, formaldef });

/** A state, as its file says it. */
export const state = (name: string, web: string, more: Record<string, unknown> = {}) => ({ name, description: `What ${name} is.`, web, ...more });

/** A predicate or a function, once read. */
export const defined = (kind: DefinitionKind, name: string, formaldef: string): Definition => ({ kind, ...signatureOf(name), description: `What ${name} is.`, formaldef, area: 'boards' });

/** What every small suite says: who performs, where a case starts, who calls. */
export const SAID = { agents: { agents: AGENTS }, backgrounds: { backgrounds: BACKGROUNDS }, world: { actors: ACTORS } };
