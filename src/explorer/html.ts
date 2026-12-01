// Small pieces of HTML, and the one pattern every citizen is shown with: its name, its
// description, and its formaldef, folded. Pure: text in, markup out.
import { eloHtml } from './elo.ts';
import type { About, Refs } from './elo.ts';
import type { Clause } from '../suite.ts';
import type { Result } from './wiki.ts';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Any value, as text of a page: every name, sentence and value of the suite goes through here. */
export const esc = (value: unknown): string => String(value).replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);

/** A value as a line of JSON, for what a case sends. */
export const compact = (value: unknown): string => (value === undefined ? '' : JSON.stringify(value));

export const link = (href: string, text: string): string => `<a href="${esc(href)}">${esc(text)}</a>`;
export const mono = (text: string): string => `<span class="mono">${esc(text)}</span>`;
/** The name of a citizen, in its row: a link to its own address, as every name of a citizen is one wherever it is said. */
export const named = (id: string, text: string): string => `<a class="mono" href="#${esc(id)}">${esc(text)}</a>`;

/** Elo code, highlighted, as a block: a name of the suite leads to its citizen, when what the suite names is given. */
export const elo = (text: string, refs?: Refs, about?: About): string => `<pre class="elo">${eloHtml(text, refs, about)}</pre>`;

/** A description, as its file says it: what it sets between backticks is code. */
export const said = (description: string): string => esc(description).replace(/`([^`]+)`/g, '<code>$1</code>');

/**
 * What a file of the specification says of its section, as the page leads with it: its first
 * paragraph as the lead, and the rest under it.
 */
export function described(text: string): string {
  const [first = '', ...rest] = text.trim().split(/\n\s*\n/);
  const lead = /^([-*] |#)/.test(first) ? markdown(first) : `<p class="lead">${inline(first.split('\n').map((line) => line.trim()).join(' '))}</p>`;
  return `${lead}${rest.length ? `<div class="prose">${markdown(rest.join('\n\n'))}</div>` : ''}`;
}

/** A link of a text in Markdown leads to a page of the explorer, `#op-AddExpense`, or to the web: nothing else is a link. */
const LINKED = /^(#[\w-]+|https?:\/\/\S+)$/;

/** A line of Markdown: code between backticks, then, outside code, **strong**, *emphasis* and [links](#an-anchor). */
export function inline(text: string): string {
  // Code is set aside first, so that nothing in it is read as Markdown, then put back where it was.
  const code: string[] = [];
  const aside = text.replace(/\u0000/g, '').replace(/`([^`]+)`/g, (_, held: string) => `\u0000${code.push(held) - 1}\u0000`);
  return esc(aside)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label: string, href: string) => (LINKED.test(href) ? `<a href="${href}">${label}</a>` : whole))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\u0000(\d+)\u0000/g, (_, at: string) => `<code>${esc(code[Number(at)])}</code>`);
}

/**
 * A text of the suite in Markdown, as HTML: what a specification says of its system. Paragraphs,
 * lists, headings (shown under the page's own), and what a line holds. Anything else is text:
 * no HTML of the file reaches the page.
 */
export function markdown(text: string): string {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split('\n').map((line) => line.trim());
      if (/^[-*] /.test(lines[0] ?? '')) {
        // An item goes on until the next one begins: a long one is wrapped over several lines.
        const items = lines.reduce<string[]>((all, line) => (/^[-*] /.test(line) ? [...all, line.slice(2)] : [...all.slice(0, -1), `${all.at(-1)} ${line}`]), []);
        return `<ul>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`;
      }
      const heading = /^#{1,6} (.*)$/.exec(lines[0] ?? '');
      if (heading && lines.length === 1) return `<h3>${inline(heading[1] ?? '')}</h3>`;
      return `<p>${inline(lines.join(' '))}</p>`;
    })
    .join('');
}

export const RESULT: Record<Result, string> = {
  passed: '<span class="res ok">✓ passed</span>',
  failed: '<span class="res ko">✗ failed</span>',
  notrun: '<span class="res nr">○ not run</span>',
};

type How = 'checked' | 'complete' | 'told';

const HOW: Record<How, { mark: string; words: string; short: string }> = {
  checked: { mark: '✔', words: 'Checked', short: 'checked' },
  complete: { mark: '✚', words: 'Checked in the complete run only, by reading the database', short: 'checked in the complete run only' },
  told: { mark: '○', words: 'Told, not checked: nothing decides it', short: 'told, not checked' },
};

/** How a clause is checked, as a mark with its words: by its formaldef, in the complete run only, or told. */
export function markOf(clause: Clause): string {
  const kind: How = !clause.formaldef ? 'told' : clause.mark === 'complete' ? 'complete' : 'checked';
  const how = HOW[kind];
  return `<span class="mk ${kind}" title="${esc(how.words)}" aria-label="${esc(how.words)}">${how.mark}</span>`;
}

/** What the marks mean: each as a clause shows it, a disc, beside its words. */
export const LEGEND = `<p class="legend">${(Object.keys(HOW) as How[]).map((kind) => `<span><span class="mk ${kind}" aria-hidden="true">${HOW[kind].mark}</span> ${HOW[kind].short}</span>`).join('')}</p>`;

/** A count, with the word for it, singular or plural. */
export const plural = (count: number, word: string): string => `${count} ${count === 1 ? word : word.endsWith('y') ? `${word.slice(0, -1)}ies` : `${word}s`}`;

export const list = (items: string[], cls = ''): string => (items.length ? `<ul class="list ${cls}">${items.map((item) => `<li>${item}</li>`).join('')}</ul>` : '');

const colgroup = (widths?: string[]): string => (widths ? `<colgroup>${widths.map((width) => `<col style="width:${width}">`).join('')}</colgroup>` : '');
const thead = (headers: string[]): string => (headers.some(Boolean) ? `<thead><tr>${headers.map((header) => `<th>${esc(header)}</th>`).join('')}</tr></thead>` : '');

/** A table: its headers, then its rows, each a list of cells already written. Its columns may be given their widths, so that tables of one kind line up. */
export const table = (headers: string[], rows: string[][], widths?: string[]): string =>
  `<div class="scroll"><table class="t">${colgroup(widths)}${thead(headers)}<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

/** A citizen, as a row shows it: cells already written, the first two its name and its description, and its formaldef when it has one. */
export interface Shown {
  /** Its anchor: the address that leads to it, and what the search finds. */
  id?: string;
  /** Of a row that lists a citizen at home elsewhere: the anchor of its home, a row or a page. */
  home?: string;
  /** Of a row of the tests: the anchor of the case it tells the run of, whose own row has the id. */
  kase?: string;
  /** Where it is written: its file in the specification, and its line. */
  source?: string;
  /** Of the row of a case: what it sends, as JSON. */
  request?: string;
  name: string;
  description: string;
  formaldef?: string;
  /** What else its kind shows, a cell each. */
  more?: string[];
}

export interface Showing {
  level?: 'h2' | 'h3';
  /** The headers of the columns: the name, the description, then what else the kind shows. */
  columns?: string[];
  widths?: string[];
  /** What the heading says at its right, in place of how many there are. */
  note?: string;
  /** What the table is about, under its heading: HTML. */
  intro?: string;
}

const TOGGLE = '<button type="button" class="fd-toggle" aria-expanded="false" title="Show or hide the formaldef of each one">formaldef</button>';

function citizenRows(one: Shown, span: number): string {
  const cells = [one.name, one.description, ...(one.more ?? [])].map((cell) => `<td>${cell}</td>`).join('');
  const formal = one.formaldef ? `<tr class="formal-row"><td colspan="${span}"><div class="formaldef">${one.formaldef}</div></td></tr>` : '';
  const told = ([['id', one.id], ['class', 'citizen'], ['data-home', one.home], ['data-case', one.kase], ['data-source', one.source], ['data-request', one.request]] as const).map(([name, value]) => (value ? ` ${name}="${esc(value)}"` : '')).join('');
  return `<tr${told}>${cells}</tr>${formal}`;
}

/**
 * The citizens of one kind, as every page shows them: a heading, then a row each with its name
 * and its description, and its formaldef under it, folded until the heading's toggle, the
 * sidebar's switch or its own address opens it.
 */
export function citizens(title: string, all: Shown[], { level = 'h2', columns = [], widths, note, intro = '' }: Showing = {}): string {
  if (!all.length) return `<${level}>${esc(title)}</${level}>${intro}<p class="sub">None.</p>`;
  const span = 2 + Math.max(0, ...all.map((one) => one.more?.length ?? 0));
  const toggle = all.some((one) => one.formaldef) ? ` ${TOGGLE}` : '';
  const heading = `<${level} class="group"><span>${esc(title)}${toggle}</span><span class="m s">${esc(note ?? plural(all.length, 'entry'))}</span></${level}>`;
  return `<section class="citizens">${heading}${intro}<div class="scroll"><table class="t">${colgroup(widths)}${thead(columns)}<tbody>${all.map((one) => citizenRows(one, span)).join('')}</tbody></table></div></section>`;
}
