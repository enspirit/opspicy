// What the search of the explorer finds: one entry per page, and one per citizen at its own
// address, clauses and cases among them. Pure: the wiki and its pages are given.
//
// An entry is `{h, k, n, x, c, ctx}`: its anchor, its kind, its name or its sentence, what else
// it says, its formaldef as text, and the title of the page it is on. A row that only lists a
// citizen at home elsewhere is not one: a citizen is found once, where it is. What an example
// alone also shows is a clause, at an address in the row of its example.
//
// The search reads those six. A note taken on a citizen reads three more, where they apply, to
// say what it is about: `a`, its area; `w`, where it stands (`ReqPre 2`, `example 1`, the name of
// a condition); `q`, its description as written, when `n` is its name and not what it says.
import { PRE } from '../suite.ts';
import type { Citizen, Clause, Condition, Definition } from '../suite.ts';
import { areaTitle } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf, violating } from './wiki.ts';
import type { AreaView, CaseView, OperationView, Wiki } from './wiki.ts';

export interface Entry {
  h: string;
  k: string;
  n: string;
  x: string;
  c: string;
  ctx: string;
  a?: string;
  w?: string;
  q?: string;
}

const WORLD = 'World';
const STATE = 'State';
const BACKGROUNDS = 'Backgrounds';
const answered = (then: { status: number; code?: string }): string => `${then.status}${then.code ? ` ${then.code}` : ''}`;
const told = (...parts: (string | undefined)[]): string => parts.filter(Boolean).join(' · ');

const definition = (one: Definition, ctx: string): Entry => ({ h: idOf(one.kind, one.name), k: one.kind === 'predicate' ? 'Predicate' : 'Function', n: one.name, x: one.description, c: one.formaldef, ctx, a: one.area, q: one.description });

/** A condition is found by its sentence; its name is where it stands. */
const condition = (one: Condition, ctx: string): Entry => ({ h: idOf('condition', one.name), k: 'Condition', n: one.description, x: told(one.name, one.violated && `violated as ${one.violated.actor}: ${answered(one.violated.then)}`), c: one.formaldef, ctx, a: one.area, w: one.name });

const wordsOf = (area: AreaView): Entry[] => {
  const ctx = areaTitle(area.name);
  return [
    ...[...area.predicates, ...area.functions].map((one) => definition(one, ctx)),
    ...area.conditions.map((one) => condition(one, ctx)),
    ...area.types.map((one) => ({ h: idOf('type', one.name), k: 'Type', n: one.name, x: one.description, c: `${one.name} = ${one.formaldef}`, ctx, a: one.area, q: one.description })),
  ];
};

/** A clause is found by its sentence, and a precondition by the counterexamples that refuse it too. */
function clause(operation: OperationView, one: Clause): Entry {
  const refused = PRE.includes(one.kind) ? violating(operation, one.description).map((kase) => kase.description) : [];
  const at = operation.clauses.filter((other) => other.kind === one.kind).indexOf(one) + 1;
  return { h: idOf('clause', one.name), k: 'Clause', n: one.description, x: told(one.kind, refused.length ? `refused when ${refused.join('; ')}` : ''), c: one.formaldef ?? '', ctx: operation.name, a: operation.area, w: `${one.kind} ${at}` };
}

/** A case is found by its `when`, by who calls and what is answered, and by what it alone also shows. */
function kase(operation: OperationView, one: CaseView): Entry {
  const sent = typeof one.input === 'string' ? one.input : one.input === null || one.input === undefined ? '' : JSON.stringify(one.input);
  const x = told(one.kind, one.given.actor, one.given.seed, answered(one.then), one.for && `refuses ${one.for}`, ...one.and.map((also) => also.description), sent);
  const w = one.generated ? 'counterexample, from a condition' : `${one.kind} ${operation.cases.filter((other) => other.kind === one.kind).indexOf(one) + 1}`;
  return { h: idOf('case', one.name), k: 'Case', n: one.description, x, c: one.and.map((also) => also.formaldef ?? '').filter(Boolean).join('\n'), ctx: operation.name, a: operation.area, w };
}

/** What an example alone also shows is a clause too, found by its sentence: it stands in its example. */
function also(operation: OperationView, one: CaseView): Entry[] {
  const example = operation.cases.filter((other) => other.kind === one.kind).indexOf(one) + 1;
  return one.and.map((clause, at) => ({ h: idOf('clause', clause.name), k: 'Clause', n: clause.description, x: told('and', `shown when ${one.description}`), c: clause.formaldef ?? '', ctx: operation.name, a: operation.area, w: `${one.kind} ${example}, and ${at + 1}` }));
}

/** A citizen that has no formaldef in Elo: found by its name, and by what it says. */
const plain = (kind: string, label: string, ctx: string, one: Citizen, also = ''): Entry => ({ h: idOf(kind, one.name), k: label, n: one.name, x: told(one.description, also), c: '', ctx, q: one.description });

/** Every entry of the search: the pages, then the citizens, each at its address. */
export function indexOf(wiki: Wiki, pages: Page[]): Entry[] {
  return [
    ...pages.map((page) => ({ h: page.id, k: page.kind, n: page.title, x: page.said ?? '', c: '', ctx: '', ...(page.area ? { a: page.area } : {}), ...(page.quote ? { q: page.quote } : {}) })),
    ...wiki.areas.flatMap(wordsOf),
    ...wiki.operations.flatMap((operation) => [...operation.clauses.map((one) => clause(operation, one)), ...operation.cases.flatMap((one) => [kase(operation, one), ...also(operation, one)])]),
    ...wiki.state.map((one) => plain('state', 'State', STATE, one, `GET ${one.path}`)),
    ...wiki.relations.map((one) => ({ h: idOf('relation', one.name), k: 'Relation', n: `db.${one.name}`, x: told(one.description, one.table, one.attributes.join(', ')), c: '', ctx: STATE, q: one.description })),
    ...wiki.backgrounds.map((one) => plain('background', 'Background', BACKGROUNDS, one)),
    ...wiki.actors.map((one) => plain('actor', 'Actor', WORLD, one, one.is)),
    ...wiki.glossary.map((one) => plain('term', 'Term', 'Glossary', one)),
  ];
}
