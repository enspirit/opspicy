// What the page needs to call an operation by hand, as data: how it is entered, which parts of
// its input fill the route, and the type of its input with every name it uses, in the form
// elo-form takes. Pure: the wiki is given.
//
// An entry is `{method, path, route, input, actors}`, by the anchor of the operation's page. `route`
// names the parts of the path the input gives: they are left out of what is sent, and the rest is
// the query of a GET, the body otherwise. `input` is `{type, source}`: the name of the type, and the
// declarations it needs, each before what uses it; none for an operation that is given nothing.
// `actors` names who of the world may perform it: those who are its agent, or one who is that too.
import { placeholders } from '../notation.ts';
import { isA } from '../suite.ts';
import type { Type } from '../suite.ts';
import { idOf } from './wiki.ts';
import type { CaseView, OperationView, Wiki } from './wiki.ts';

export interface Call {
  method: string;
  path: string;
  route: string[];
  input: { type: string; source: string } | null;
  actors: string[];
}

/** What a case sends, as its row says it: who calls, from where, and its input when it is data and not an expression. */
export interface Request {
  actor: string;
  background: string;
  method: string;
  path: string;
  input?: unknown;
  /** The expression that gives the input, from the state the call starts from: only a run can tell what it gives. */
  elo?: string;
}

/** The types a type names, itself among them, in the order the suite declares them: one is declared before it is used. */
function needed(name: string, types: Type[]): Type[] {
  const byName = new Map(types.map((one) => [one.name, one]));
  const found = new Set<string>();
  const visit = (one: string): void => {
    const type = byName.get(one);
    if (!type || found.has(one)) return;
    found.add(one);
    for (const word of type.formaldef.replace(/#[^\n]*/g, '').match(/[A-Z]\w*/g) ?? []) visit(word);
  };
  visit(name);
  return types.filter((one) => found.has(one.name));
}

function callOf(operation: OperationView, types: Type[], { agents, actors }: Wiki): Call {
  const declared = operation.input ? needed(operation.input, types) : [];
  const input = operation.input && declared.length ? { type: operation.input, source: declared.map((one) => `${one.name} = ${one.formaldef}`).join('\n') } : null;
  const performing = actors.filter((actor) => isA(agents, actor.is, operation.agent)).map((actor) => actor.name);
  return { method: operation.entry.method, path: operation.entry.path, route: placeholders(operation.entry.path), input, actors: performing };
}

/** How each operation is called, by the anchor of its page. The types are those of the suite as they are read, not as the modules are listed: what declares a type comes before what uses it. */
export function callsOf(wiki: Wiki): Record<string, Call> {
  return Object.fromEntries(wiki.operations.map((operation) => [idOf('op', operation.name), callOf(operation, wiki.types, wiki)]));
}

/** What a case sends, for the row of the case to say. */
export function requestOf(operation: OperationView, kase: CaseView): Request {
  const sent = typeof kase.input === 'string' ? { elo: kase.input } : kase.input === null || kase.input === undefined ? {} : { input: kase.input };
  return { actor: kase.given.actor, background: kase.given.seed, method: operation.entry.method, path: operation.entry.path, ...sent };
}
