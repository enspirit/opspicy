// The drawings of what the modules depend on, as SVG. Pure: what depends on what is given
// (depending.ts), a text of markup is what comes out, and nothing is measured in a browser.
//
//   between modules   the modules in a row, those that depend on others first, each joined to what it
//                   depends on by an arc at its right: every arc goes down. One that would go up
//                   closes a cycle, and is drawn at the left.
//   by name         the operations that name a predicate or a function of another module, each
//                   joined to that name.
//   in detail       of one module: every citizen that depends, joined to what it depends on,
//                   whatever the dependency goes through.
//
// In each of them a module is one box, whatever depends on it and whatever it depends on, and the
// boxes are one under the other: what joins two goes down at their right, and up at their left.
// Nothing is placed by eye: an arc is as wide as it is long, so two never lie on each other, and
// a row is where the rows it is joined to are, as far as its box lets it.
import type { Dependencies, Named, Use } from './depending.ts';
import { esc, plural } from './html.ts';
import { idOf } from './wiki.ts';

/** A module, as the first drawing shows it: its title, how many operations it has, and the states it holds. */
export interface ModuleDrawn {
  name: string;
  title: string;
  operations: number;
  holds: string[];
}

const fixed = (value: number): string => String(Math.round(value * 10) / 10);

const ROW = 58;
const BOX = { width: 270, height: 42 };
/** How far an arc goes out, by how many rows it spans: each span has a width of its own. */
const outBy = (span: number): number => 22 + 24 * span;

/** How many of the citizens of a module depend on another. */
const countOf = (uses: { from: { anchor: string } }[]): number => new Set(uses.map((one) => one.from.anchor)).size;

/**
 * The modules and what each depends on: an arc from the one that depends to the one it depends on.
 * Given one module, the drawing is of what is around it (`aroundOf`), and says which it is.
 */
export function modulesDrawn(modules: ModuleDrawn[], { between, order, against }: Dependencies, here?: string): string {
  const drawn = order.map((name) => modules.find((one) => one.name === name)).filter((one) => one !== undefined);
  const at = new Map(drawn.map((one, row) => [one.name, row]));
  const arcs = between.filter((one) => at.has(one.from) && at.has(one.to));
  const span = (one: { from: string; to: string }): number => Math.abs((at.get(one.to) ?? 0) - (at.get(one.from) ?? 0));
  const widest = (up: boolean): number => Math.max(0, ...arcs.filter((one) => against.has(`${one.from}>${one.to}`) === up).map((one) => outBy(span(one)))) + 28;
  const [left, right] = [widest(true), widest(false)];
  const width = left + BOX.width + right;
  const height = drawn.length * ROW + 6;
  const middle = (name: string): number => (at.get(name) ?? 0) * ROW + ROW / 2;

  // Where the count of an arc is written: half way along it, or further along where another count is already there.
  const written: { x: number; y: number }[] = [];
  const along = (x: number, from: number, to: number, out: number): { x: number; y: number } => {
    const at = (t: number): { x: number; y: number } => ({ x: x + 3 * out * t * (1 - t), y: from + (to - from) * t * t * (3 - 2 * t) });
    const free = [0.5, 0.36, 0.64, 0.24, 0.76].map(at).find((place) => written.every((other) => Math.abs(other.x - place.x) > 18 || Math.abs(other.y - place.y) > 13)) ?? at(0.5);
    written.push(free);
    return free;
  };
  const arc = (one: (typeof arcs)[number]): string => {
    const up = against.has(`${one.from}>${one.to}`);
    const [side, x] = up ? [-1, left] : [1, left + BOX.width];
    // It leaves under the middle of what depends, and arrives above the middle of what is depended on; the other way round where it goes up.
    const [from, to] = [middle(one.from) + (up ? -8 : 8), middle(one.to) + (up ? 8 : -8)];
    const out = outBy(span(one)) * side;
    const state = one.uses.every((use) => use.through === 'state');
    const path = `M${fixed(x)},${fixed(from)} C${fixed(x + out)},${fixed(from)} ${fixed(x + out)},${fixed(to)} ${fixed(x + 7 * side)},${fixed(to)}`;
    const tip = `M${fixed(x)},${fixed(to)} l${7 * side},-3.5 v7 z`;
    const count = along(x, from, to, out);
    const said = `${one.from} depends on ${one.to}: ${plural(countOf(one.uses), 'citizen')}${state ? ', by reading its state alone' : ''}${up ? ', against the order: a cycle' : ''}`;
    return `<g class="dep-arc${state ? ' state' : ''}${up ? ' against' : ''}" data-from="${esc(one.from)}" data-to="${esc(one.to)}"><title>${esc(said)}</title><path class="wire" d="${path}"/><path class="tip" d="${tip}"/><text class="dep-n" x="${fixed(count.x)}" y="${fixed(count.y + 4)}" text-anchor="middle">${countOf(one.uses)}</text></g>`;
  };
  const box = (one: ModuleDrawn): string => {
    const y = middle(one.name) - BOX.height / 2;
    const held = one.holds.length ? ` · holds ${one.holds.slice(0, 3).join(', ')}${one.holds.length > 3 ? `, +${one.holds.length - 3}` : ''}` : '';
    return `<a class="dep-node${one.name === here ? ' here' : ''}" href="#${esc(idOf('module', one.name))}" data-module="${esc(one.name)}"${one.name === here ? ' aria-current="page"' : ''}><rect class="dep-box" x="${left}" y="${fixed(y)}" width="${BOX.width}" height="${BOX.height}" rx="8"/><text class="dep-name" x="${left + 14}" y="${fixed(y + 18)}">${esc(one.title)}</text><text class="dep-sub" x="${left + 14}" y="${fixed(y + 33)}">${esc(`${plural(one.operations, 'operation')}${held}`)}</text></a>`;
  };
  const subject = here === undefined ? 'The modules' : `${modules.find((one) => one.name === here)?.title ?? here} and the modules it is joined to`;
  const label = `${subject}, those that depend on others first: ${arcs.length ? `${plural(arcs.length, 'dependency')}, ${against.size ? `${against.size} against the order` : 'none against the order'}` : 'none depends on another'}.`;
  return `<svg class="dep dep-modules" viewBox="0 0 ${fixed(width)} ${height}" width="${fixed(width)}" role="img" aria-label="${esc(label)}">${[...arcs].sort((a, b) => span(a) - span(b)).map(arc).join('')}${drawn.map(box).join('')}</svg>`;
}

/** A row of a drawing of citizens: one that depends, one that is depended on, or both. */
interface Row {
  anchor: string;
  kind: Named['kind'];
  label: string;
  /** What it says whole, where the row has no room for all of it. */
  whole?: string;
  /** How many depend on it, when some do. */
  count?: number;
}

interface Box {
  module: string;
  title: string;
  rows: Row[];
  y: number;
  height: number;
  /** Its parts, as they are placed: the kind and the name of each, its rows, and where its line is. */
  parts: { kind: Named['kind']; title: string; y: number; rows: Row[] }[];
}

const LINE = 21;
const HEAD = 32;
const GAP = 14;
/** What a part takes over its rows: its line, and its name under it. */
const PART = 24;
/**
 * The parts of a box, as an object diagram has them, one under the other with a line between: what
 * the module holds, what it says of it, what it says with it, and what it does.
 */
const PARTS: [Named['kind'], string][] = [
  ['state', 'State'],
  ['predicate', 'Predicates'],
  ['function', 'Functions'],
  ['condition', 'Conditions'],
  ['type', 'Types'],
  ['operation', 'Operations'],
];
/** How wide a box of citizens is. */
const WIDE = 320;
/** How many characters a row has room for: a sentence that is longer is cut, and told whole to who points at it. */
const ROOM = 36;

/** The boxes of one side, one under the other, and where each of their rows is. */
function placed(boxes: Box[], rows: Map<string, number>): number {
  let y = 4;
  for (const box of boxes) {
    box.y = y;
    let at = y + HEAD;
    // A part is there when the box has a row of its kind, and the rows of a part keep the order they were given.
    box.parts = PARTS.map(([kind, title]) => ({ kind, title, of: box.rows.filter((row) => row.kind === kind) }))
      .filter((part) => part.of.length)
      .map((part) => {
        const top = at;
        part.of.forEach((row, n) => rows.set(row.anchor, top + PART + n * LINE + LINE / 2));
        at += PART + part.of.length * LINE;
        return { kind: part.kind, title: part.title, y: top, rows: part.of };
      });
    box.height = at + 7 - y;
    y += box.height + GAP;
  }
  return y - GAP;
}

/** What a drawing of citizens is given beside the dependencies: the title of each module, and how each name is written, with what it is given. */
export interface Naming {
  title: (module: string) => string;
  written: (anchor: string) => string;
}

/** What a drawing of citizens is, to who cannot see it, and the module it is about, when it is about one. */
interface Joining {
  cls: string;
  label: string;
  here?: string;
}

/**
 * The citizens that depend and those they depend on, each module in one box and each citizen in one
 * row of it, whatever depends on it and whatever it depends on. The boxes are one under the other
 * in the order of the modules, so a wire goes down, at the right of the boxes, from the row of what
 * depends to the row of what it depends on; one that goes against the order goes up, at the left.
 *
 * A box is in parts, as that of an object diagram: the states, the predicates, the functions, the
 * conditions, the types and the operations, each under a line and its name. A row goes where what
 * it is joined to is, as far as its part lets it. A wire is as wide as it is long, so that two of
 * different lengths never lie on each other.
 */
function joinedDrawn(wires: Use[], order: string[], { title, written }: Naming, { cls, label, here }: Joining): string {
  if (!wires.length) return '';
  const said = (one: Named): Pick<Row, 'label' | 'whole'> => {
    const text = one.kind === 'predicate' || one.kind === 'function' ? written(one.anchor) : one.name;
    return text.length > ROOM ? { label: `${text.slice(0, ROOM - 1).trimEnd()}…`, whole: text } : { label: text };
  };
  const ends = wires.flatMap((one) => [one.from, one.to]);
  const depending = (anchor: string): number => wires.filter((wire) => wire.to.anchor === anchor).length;
  const boxes = order
    .map((module): Box => {
      const all = [...new Map(ends.filter((one) => one.module === module).map((one) => [one.anchor, one])).values()];
      const rows = all.map((one): Row => ({ anchor: one.anchor, kind: one.kind, ...said(one), ...(depending(one.anchor) ? { count: depending(one.anchor) } : {}) }));
      return { module, title: title(module), rows, y: 0, height: 0, parts: [] };
    })
    .filter((box) => box.rows.length);
  const y = new Map<string, number>();
  let height = placed(boxes, y);
  // A row goes where what it is joined to is, on average: a few turns are enough to untangle most.
  const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const towards = (anchor: string): number => mean(wires.flatMap((one) => (one.from.anchor === anchor ? [y.get(one.to.anchor) ?? 0] : one.to.anchor === anchor ? [y.get(one.from.anchor) ?? 0] : [])));
  for (let turn = 0; turn < 6; turn++) {
    for (const box of boxes) box.rows.sort((a, b) => towards(a.anchor) - towards(b.anchor));
    height = placed(boxes, y);
  }
  const at = new Map(boxes.map((box, row) => [box.module, row]));
  const up = (one: Use): boolean => (at.get(one.from.module) ?? 0) > (at.get(one.to.module) ?? 0);
  const outOf = (one: Use): number => 14 + 8 * Math.sqrt(Math.abs((y.get(one.to.anchor) ?? 0) - (y.get(one.from.anchor) ?? 0)));
  const widest = (side: boolean): number => Math.max(0, ...wires.filter((one) => up(one) === side).map(outOf)) + 12;
  const [left, right] = [widest(true), widest(false)];
  const width = left + WIDE + right;
  const wire = (one: Use): string => {
    const [from, to] = [y.get(one.from.anchor) ?? 0, y.get(one.to.anchor) ?? 0];
    const [side, x] = up(one) ? [-1, left] : [1, left + WIDE];
    const out = outOf(one) * side;
    return `<g class="dep-wire${one.through === 'state' ? ' state' : ''}${up(one) ? ' against' : ''}" data-from="${esc(one.from.anchor)}" data-to="${esc(one.to.anchor)}"><path class="wire" d="M${fixed(x)},${fixed(from)} C${fixed(x + out)},${fixed(from)} ${fixed(x + out)},${fixed(to)} ${fixed(x + 7 * side)},${fixed(to)}"/><path class="tip" d="M${fixed(x)},${fixed(to)} l${7 * side},-3.5 v7 z"/></g>`;
  };
  const box = (one: Box): string => {
    const x = left;
    const row = (row: Row): string => {
        const middle = y.get(row.anchor) ?? 0;
        const count = row.count === undefined ? '' : `<text class="dep-count" x="${fixed(x + WIDE - 12)}" y="${fixed(middle + 4)}" text-anchor="end">${row.count}</text>`;
        return `<a class="dep-row" href="#${esc(row.anchor)}" data-dep="${esc(row.anchor)}">${row.whole ? `<title>${esc(row.whole)}</title>` : ''}<rect class="dep-hit" x="${fixed(x + 2)}" y="${fixed(middle - LINE / 2)}" width="${WIDE - 4}" height="${LINE}" rx="4"/><text class="dep-word ${row.kind}" x="${fixed(x + 12)}" y="${fixed(middle + 4)}">${esc(row.label)}</text>${count}</a>`;
    };
    // A part is one group, with its rows: the page's script hides those of a kind, and places again what is left (script/depending.js).
    const parts = one.parts.map((part) => `<g class="dep-partition" data-kind="${part.kind}"><line class="dep-rule" x1="${fixed(x)}" y1="${fixed(part.y)}" x2="${fixed(x + WIDE)}" y2="${fixed(part.y)}"/><text class="dep-part" x="${fixed(x + 12)}" y="${fixed(part.y + 15)}">${esc(part.title)}</text>${part.rows.map(row).join('')}</g>`).join('');
    return `<g class="dep-module"><rect class="dep-box${one.module === here ? ' here' : ''}" x="${fixed(x)}" y="${fixed(one.y)}" width="${WIDE}" height="${fixed(one.height)}" rx="8"/><a href="#${esc(idOf('module', one.module))}"><text class="dep-name" x="${fixed(x + 12)}" y="${fixed(one.y + 22)}">${esc(one.title)}</text></a>${parts}</g>`;
  };
  // How it is placed, for who places it again: where the boxes start, how wide they are, and what a row, a head, a part and a gap take.
  const places = [left, WIDE, LINE, HEAD, PART, GAP].join(' ');
  return `<svg class="dep ${cls}" data-places="${places}" viewBox="0 0 ${fixed(width)} ${fixed(height + 4)}" width="${fixed(width)}" role="img" aria-label="${esc(label)}">${wires.map(wire).join('')}${boxes.map(box).join('')}</svg>`;
}

/**
 * The operations that name a predicate or a function of another module in a formaldef of their own,
 * each joined to that name. What an operation reaches through a condition is not drawn: it is the
 * condition that names it.
 */
export function namesDrawn({ uses, order }: Dependencies, naming: Naming): string {
  const wires = uses.filter((one) => one.from.kind === 'operation' && one.through === 'name');
  const label = `${plural(new Set(wires.map((one) => one.from.anchor)).size, 'operation')} joined to the ${plural(new Set(wires.map((one) => one.to.anchor)).size, 'name')} of another module that their formaldefs say.`;
  return joinedDrawn(wires, order, naming, { cls: 'dep-names', label });
}

/**
 * What is around one module, in detail (`aroundOf`): every citizen that depends, joined to what it
 * depends on, whatever it goes through: a name, a condition, a type, or a state, which is dashed.
 * Each arc of the drawing of the modules is here as many wires as it has reasons. With no module
 * given, it is of all the modules.
 */
export function detailDrawn({ uses, order }: Dependencies, naming: Naming, here?: string): string {
  const label = `${here === undefined ? 'The modules' : naming.title(here)} in detail: ${plural(new Set(uses.map((one) => one.from.anchor)).size, 'citizen')} joined to the ${plural(new Set(uses.map((one) => one.to.anchor)).size, 'citizen')} of another module they depend on.`;
  return joinedDrawn(uses, order, naming, { cls: 'dep-detail', label, here });
}
