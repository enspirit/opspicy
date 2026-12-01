// What an area depends on: the citizens of another area that its own name, and the states another
// holds that its formaldefs read. Derived from what the suite says, and from nothing else
// (doc/derived.md): no file says who depends on whom, nor who holds a state. Pure.
//
//   a name        a formaldef names a predicate or a function at home in another area
//   a condition   an operation says a sentence that a condition of another area decides
//   a type        an operation exchanges, or a type is made of, a type another area declares
//   a state       a formaldef reads a state another area holds, with no name in between
//
// An operation that says a condition also reaches what the formaldef of that condition names. That
// is told apart, as what it reaches through the condition: the condition depends on it, and the
// operation on the condition.
import { sameSentence } from '../suite.ts';
import type { Clause, Condition, Model, Operation } from '../suite.ts';
import { namedIn } from './elo.ts';
import type { Refs } from './elo.ts';
import { idOf } from './wiki.ts';

/** What a dependency goes through. */
export type Through = 'name' | 'condition' | 'type' | 'state';

/** A citizen as a dependency names it: its anchor in the explorer, what it is, its name and where it is at home. */
export interface Named {
  anchor: string;
  kind: 'operation' | 'predicate' | 'function' | 'condition' | 'type' | 'state';
  name: string;
  area: string;
}

/** One citizen that depends on another, at home elsewhere. */
export interface Use {
  from: Named;
  to: Named;
  through: Through;
}

/** A predicate or a function an operation reaches through a condition it says, and that condition. */
export interface Reach {
  from: Named;
  to: Named;
  by: Named;
}

/** An area that depends on another, and everything that makes it so. */
export interface Between {
  from: string;
  to: string;
  uses: Use[];
}

export interface Dependencies {
  /** The area that holds each state, by the name of the state: nothing where the suite does not decide. */
  holders: Map<string, string | null>;
  /** The areas that read a state by its name, their words first: what decides who holds it. */
  readers: Map<string, string[]>;
  uses: Use[];
  reaches: Reach[];
  between: Between[];
  /** The areas, those that depend on others first, and last those others depend on. */
  order: string[];
  /** The dependencies that go against that order, as `from>to`: each closes a cycle. */
  against: Set<string>;
}

type Formal = { who: Named; formaldef: string; given?: string[] };

const once = <T>(all: T[], key: (one: T) => string): T[] => [...new Map(all.map((one) => [key(one), one])).values()];

/** The formaldefs an operation says itself: those of its clauses and of what its examples also show, where no condition gives them, and the inputs a case computes. */
function ownOf(operation: Operation): string[] {
  const clauses: Clause[] = [...operation.clauses, ...operation.cases.flatMap((kase) => kase.and)];
  const computed = operation.cases.flatMap((kase) => (typeof kase.input === 'string' ? [kase.input] : []));
  return [...clauses.filter((clause) => clause.formaldef && clause.from !== 'shared').map((clause) => clause.formaldef ?? ''), ...computed];
}

/** The conditions an operation says: those that give one of its clauses its formaldef. */
function saidBy(operation: Operation, conditions: Condition[]): Condition[] {
  const clauses: Clause[] = [...operation.clauses, ...operation.cases.flatMap((kase) => kase.and)];
  const found = clauses.filter((clause) => clause.from === 'shared').flatMap((clause) => conditions.filter((one) => sameSentence(one.description, clause.description)));
  return once(found, (one) => one.name);
}

/**
 * Who holds each state. The area whose predicates and functions read it by its name, when those
 * of one area alone do; where no predicate or function reads it, the area whose operations and
 * conditions do, when one alone does. Otherwise nobody: the suite does not decide.
 */
function holdersOf(model: Model, words: Formal[], others: Formal[], named: (one: Formal) => string[]): Pick<Dependencies, 'holders' | 'readers'> {
  const reading = (all: Formal[], state: string): string[] => [...new Set(all.filter((one) => named(one).includes(idOf('state', state))).map((one) => one.who.area))];
  const readers = new Map(model.state.map((one) => [one.name, [reading(words, one.name), reading(others, one.name)].find((areas) => areas.length) ?? []]));
  const holders = new Map(model.state.map((one) => [one.name, readers.get(one.name)?.length === 1 ? (readers.get(one.name)?.[0] ?? null) : null]));
  return { holders, readers };
}

/** Every way to put a few things in a row. */
const rows = <T>(all: T[]): T[][] => (all.length < 2 ? [all] : all.flatMap((one, at) => rows([...all.slice(0, at), ...all.slice(at + 1)]).map((rest) => [one, ...rest])));

/**
 * The areas in a row, those that depend on others first. Areas that depend on each other, in a
 * circle, are kept together, in the order that leaves the fewest citizens depending against it.
 */
function orderOf(areas: string[], between: Between[]): string[] {
  const on = (area: string): string[] => between.filter((one) => one.from === area).map((one) => one.to);
  const reached = new Map(areas.map((area) => [area, new Set<string>()]));
  const reach = (from: string, area: string): void => {
    for (const next of on(area)) if (!reached.get(from)?.has(next)) (reached.get(from)?.add(next), reach(from, next));
  };
  for (const area of areas) reach(area, area);
  const circles = once(areas.map((area) => areas.filter((other) => other === area || (reached.get(area)?.has(other) && reached.get(other)?.has(area)))), (circle) => circle.join(' '));
  // A circle is as far from the ground as the longest way down from it.
  const height = new Map<string, number>();
  const heightOf = (circle: string[]): number => {
    const key = circle.join(' ');
    if (!height.has(key)) {
      height.set(key, 0);
      const under = circles.filter((other) => other !== circle && circle.some((area) => other.some((below) => on(area).includes(below))));
      height.set(key, under.length ? 1 + Math.max(...under.map(heightOf)) : 0);
    }
    return height.get(key) ?? 0;
  };
  const weights = new Map(between.map((one) => [`${one.from}>${one.to}`, new Set(one.uses.map((use) => use.from.anchor)).size]));
  const weight = (from: string, to: string): number => weights.get(`${from}>${to}`) ?? 0;
  const againstIn = (row: string[]): number => row.reduce((sum, area, at) => sum + row.slice(0, at).reduce((more, above) => more + weight(area, above), 0), 0);
  const better = (best: string[], row: string[]): string[] => (againstIn(row) < againstIn(best) ? row : best);
  // A few areas are tried in every order. More are put where most depends the right way, then each is moved wherever that leaves less against the order, until no move does.
  const moved = (row: string[]): string[] => row.flatMap((area, from) => row.map((_other, to) => [...row.slice(0, from), ...row.slice(from + 1)].toSpliced(to, 0, area))).reduce(better, row);
  const improved = (row: string[]): string[] => (againstIn(moved(row)) < againstIn(row) ? improved(moved(row)) : row);
  const leaning = (area: string, circle: string[]): number => circle.reduce((sum, other) => sum + weight(area, other) - weight(other, area), 0);
  const settled = (circle: string[]): string[] => (circle.length > 7 ? improved([...circle].sort((a, b) => leaning(b, circle) - leaning(a, circle) || a.localeCompare(b))) : rows(circle).reduce(better));
  return [...circles].sort((a, b) => heightOf(b) - heightOf(a) || (a[0] ?? '').localeCompare(b[0] ?? '')).flatMap(settled);
}

/** What the areas of a suite depend on, each other. */
export function dependenciesOf(model: Model, operations: Operation[], refs: Refs): Dependencies {
  const operation = (one: Operation): Named => ({ anchor: idOf('op', one.name), kind: 'operation', name: one.name, area: one.area });
  const citizens: Named[] = [
    ...model.definitions.map((one): Named => ({ anchor: idOf(one.kind, one.name), kind: one.kind, name: one.name, area: one.area })),
    ...model.conditions.map((one): Named => ({ anchor: idOf('condition', one.name), kind: 'condition', name: one.description, area: one.area })),
    ...model.types.map((one): Named => ({ anchor: idOf('type', one.name), kind: 'type', name: one.name, area: one.area })),
  ];
  const at = new Map(citizens.map((one) => [one.anchor, one]));
  const citizen = (anchor: string): Named => at.get(anchor) ?? { anchor, kind: 'type', name: anchor, area: '' };
  const asked = new Map<string, string[]>();
  const named = ({ who, formaldef, given }: Formal): string[] => {
    const key = `${who.anchor}\n${formaldef}`;
    if (!asked.has(key)) asked.set(key, namedIn(formaldef, refs, { self: who.anchor, given }));
    return asked.get(key) ?? [];
  };
  const words: Formal[] = model.definitions.map((one) => ({ who: citizen(idOf(one.kind, one.name)), formaldef: one.formaldef, given: one.parameters }));
  const conditions: Formal[] = model.conditions.map((one) => ({ who: citizen(idOf('condition', one.name)), formaldef: one.formaldef }));
  const own: Formal[] = operations.flatMap((one) => ownOf(one).map((formaldef) => ({ who: operation(one), formaldef })));
  const types: Formal[] = model.types.map((one) => ({ who: citizen(idOf('type', one.name)), formaldef: `${one.name} = ${one.formaldef}` }));
  const { holders, readers } = holdersOf(model, words, [...conditions, ...own], named);
  const state = new Map(model.state.map((one) => [idOf('state', one.name), one.name]));

  /** What a formaldef names of another area: a predicate, a function or a type at home there, or a state held there. */
  const usedBy = (one: Formal): Use[] =>
    named(one).flatMap((anchor): Use[] => {
      const held = state.get(anchor);
      if (held !== undefined) return holders.get(held) ? [{ from: one.who, to: { anchor, kind: 'state', name: held, area: holders.get(held) ?? '' }, through: 'state' }] : [];
      const to = at.get(anchor);
      return to ? [{ from: one.who, to, through: to.kind === 'type' ? 'type' : 'name' }] : [];
    });
  const exchanged = operations.flatMap((one) => [one.input, one.output].flatMap((type): Use[] => (type && at.has(idOf('type', type)) ? [{ from: operation(one), to: citizen(idOf('type', type)), through: 'type' }] : [])));
  const said = operations.flatMap((one) => saidBy(one, model.conditions).map((condition): Use => ({ from: operation(one), to: citizen(idOf('condition', condition.name)), through: 'condition' })));
  // A state is told as a type: the area that holds it depends on the one that declares the type.
  const told = model.state.flatMap((one) => [one.web?.type, one.web?.one?.type].flatMap((type): Use[] => (type && at.has(idOf('type', type)) && holders.get(one.name) ? [{ from: { anchor: idOf('state', one.name), kind: 'state', name: one.name, area: holders.get(one.name) ?? '' }, to: citizen(idOf('type', type)), through: 'type' }] : [])));
  const elsewhere = (one: { from: Named; to: Named }): boolean => one.from.area !== one.to.area;
  const uses = once([...[...words, ...conditions, ...own, ...types].flatMap(usedBy), ...exchanged, ...said, ...told].filter(elsewhere), (one) => `${one.from.anchor} ${one.to.anchor} ${one.through}`);

  const through = operations.flatMap((one) =>
    saidBy(one, model.conditions).flatMap((condition) => {
      const by = citizen(idOf('condition', condition.name));
      return usedBy({ who: by, formaldef: condition.formaldef }).filter((use) => use.through === 'name').map((use): Reach => ({ from: operation(one), to: use.to, by }));
    }),
  );
  const direct = new Set(uses.map((one) => `${one.from.anchor} ${one.to.anchor}`));
  const reaches = once(through.filter(elsewhere).filter((one) => !direct.has(`${one.from.anchor} ${one.to.anchor}`)), (one) => `${one.from.anchor} ${one.to.anchor}`);

  const pairs = once(uses, (one) => `${one.from.area}>${one.to.area}`).map((one) => [one.from.area, one.to.area] as const);
  const between = pairs.map(([from, to]): Between => ({ from, to, uses: uses.filter((one) => one.from.area === from && one.to.area === to) }));
  const areas = [...new Set([...model.areas.map((one) => one.name), ...citizens.map((one) => one.area), ...operations.map((one) => one.area)])].filter(Boolean);
  const order = orderOf(areas, between);
  const against = new Set(between.filter((one) => order.indexOf(one.from) > order.indexOf(one.to)).map((one) => `${one.from}>${one.to}`));
  return { holders, readers, uses, reaches, between, order, against };
}

/**
 * What is around one area: the dependencies it is an end of, and the areas at their other end, in
 * the order all of them are in. What goes against that order still does: a part is drawn as the whole is.
 */
export function aroundOf(all: Dependencies, area: string): Dependencies {
  const between = all.between.filter((one) => one.from === area || one.to === area);
  const near = new Set([area, ...between.flatMap((one) => [one.from, one.to])]);
  const joined = new Set(between.map((one) => `${one.from}>${one.to}`));
  const ofIt = (one: { from: Named; to: Named }): boolean => one.from.area === area || one.to.area === area;
  return { ...all, between, uses: all.uses.filter(ofIt), reaches: all.reaches.filter(ofIt), order: all.order.filter((one) => near.has(one)), against: new Set([...all.against].filter((one) => joined.has(one))) };
}
