// Small pieces of HTML, and the words a result is shown with. Pure: text in, markup out.
import { eloHtml } from './elo.ts';
import type { ClauseView, Result } from './wiki.ts';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Any value, as text of a page: every name, sentence and value of the suite goes through here. */
export const esc = (value: unknown): string => String(value).replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);

/** A value as a line of JSON, for a case's input or its answer. */
export const compact = (value: unknown): string => (value === undefined ? '' : JSON.stringify(value));

export const link = (href: string, text: string): string => `<a href="${esc(href)}">${esc(text)}</a>`;

/** Elo code, highlighted, as a block. */
export const elo = (text: string): string => `<pre class="elo">${eloHtml(text)}</pre>`;

/** A formal definition: the Elo that decides a sentence, folded by default. Opened one by one, or all at once from the sidebar. */
/** A clause's formaldef, in its table cell: shown by the toggle on the heading of its table, or by the switch. */
export const formaldefBlock = (code: string): string => `<div class="clause-formaldef">${elo(code)}</div>`;

export const formaldef = (code: string): string => `<details class="formaldef"><summary>formaldef</summary>${elo(code)}</details>`;

export const RESULT: Record<Result, string> = {
  passed: '<span class="res ok">✓ passed</span>',
  failed: '<span class="res ko">✗ failed</span>',
  notrun: '<span class="res nr">○ not run</span>',
};

/** How a clause is checked, as a mark and its words. */
export const HOW: Record<ClauseView['how'], { mark: string; words: string }> = {
  checked: { mark: '✔', words: 'Checked' },
  complete: { mark: '✚', words: 'Checked in the complete run only, by reading the database' },
  told: { mark: '○', words: 'Told, not checked: no meaning says it' },
};

export const LEGEND = '<p class="legend"><span>✔ checked</span><span>✚ checked in the complete run only</span><span>○ told, not checked</span></p>';

/** A count, with the word for it, singular or plural. */
export const plural = (count: number, word: string): string => `${count} ${count === 1 ? word : `${word}s`}`;

export const list = (items: string[], cls = ''): string => (items.length ? `<ul class="list ${cls}">${items.map((item) => `<li>${item}</li>`).join('')}</ul>` : '');

/** A table: its headers, then its rows, each a list of cells already written. Its columns may be given their widths, so that tables of one kind line up. */
export const table = (headers: string[], rows: string[][], widths?: string[]): string => {
  const cols = widths ? `<colgroup>${widths.map((width) => `<col style="width:${width}">`).join('')}</colgroup>` : '';
  const head = headers.some(Boolean) ? `<thead><tr>${headers.map((header) => `<th>${esc(header)}</th>`).join('')}</tr></thead>` : '';
  const body = rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('');
  return `<div class="scroll"><table class="t">${cols}${head}<tbody>${body}</tbody></table></div>`;
};
