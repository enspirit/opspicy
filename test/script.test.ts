// The script of the explorer's page, held outside a browser. What of it is pure is read here as
// the page reads it, the same text in one function; the whole is checked to be a script the page
// can hold: one that parses, closes no tag, and fetches nothing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dressHere } from '../src/explorer/site.ts';

const part = (name: string): string => readFileSync(new URL(`../src/explorer/script/${name}.js`, import.meta.url), 'utf8');

interface Entry {
  h: string;
  k: string;
  n: string;
  x?: string;
  c?: string;
  ctx?: string;
}
interface Found {
  entry: Entry;
  score: number;
  code: boolean;
}
interface Ranking {
  wordsOf(text: string): string[];
  searchable(index: Entry[]): Entry[];
  found(entries: Entry[], words: string[], inFormaldefs?: boolean): Found[];
  scoped(hits: Found[], scope: string): Found[];
  grouped(hits: Found[]): { kind: string; hits: Found[] }[];
  marked(text: string, words: string[]): string;
  around(text: string, word: string): string;
  holdsAll(text: string, words: string[]): boolean;
}

const ranking: Ranking = new Function(`${part('base')}\n${part('ranking')}\nreturn { wordsOf, holdsAll, searchable, found, scoped, grouped, marked, around };`)();

const peeking: {
  peekHtml(entry: Entry, formalHtml: string): string;
  peekPlace(link: { left: number; top: number; bottom: number }, card: { width: number; height: number }, view: { width: number; height: number }): { left: number; top: number };
} = new Function(`${part('base')}\n${part('peeking')}\nreturn { peekHtml, peekPlace };`)();

const INDEX: Entry[] = [
  { h: 'op-EditBoard', k: 'Operation', n: 'EditBoard', x: 'A member renames a board, or makes it shared.' },
  { h: 'type-Board', k: 'Type', n: 'Board', x: 'A board as a member sees it.', c: 'Board = { id: Int, shared: Bool }', ctx: 'Boards' },
  { h: 'type-Boards', k: 'Type', n: 'Boards', x: 'The boards of a member.', c: 'Boards = [Board]', ctx: 'Boards' },
  { h: 'predicate-seesBoard', k: 'Predicate', n: 'seesBoard', x: 'The requester sees the board of this number.', c: 'any(boards, b ~> b.id == id)', ctx: 'Boards' },
  { h: 'clause-CreateBoard-ReqPre-2', k: 'Clause', n: 'it has a name', x: '', c: "!isBlank(input.name | '')", ctx: 'CreateBoard' },
  { h: 'case-EditBoard-counterexamples-1', k: 'Case', n: 'a member asks for a shared board', x: 'member · test/base', ctx: 'EditBoard' },
  { h: 'tests', k: 'Tests', n: 'Tests' },
];
const entries = ranking.searchable(INDEX);
const find = (text: string, inFormaldefs = true): Found[] => ranking.found(entries, ranking.wordsOf(text), inFormaldefs);
const scores = (text: string, inFormaldefs = true): Record<string, number> => Object.fromEntries(find(text, inFormaldefs).map((hit) => [hit.entry.h, hit.score]));

test('a word is worth more in a name than in what else is said, and least in a formaldef', () => {
  assert.deepEqual(scores('board'), { 'op-EditBoard': 40, 'type-Board': 100, 'type-Boards': 60, 'predicate-seesBoard': 40, 'case-EditBoard-counterexamples-1': 40 });
  assert.deepEqual(scores('member'), { 'op-EditBoard': 15, 'type-Board': 15, 'type-Boards': 15, 'case-EditBoard-counterexamples-1': 40 });
  assert.deepEqual(scores('isBlank'), { 'clause-CreateBoard-ReqPre-2': 4 });
  assert.deepEqual(find('isBlank').map((hit) => hit.code), [true]);
  assert.deepEqual(find('board').map((hit) => hit.code), [false, false, false, false, false]);
});

test('several words must all be found, each where it is worth most, whatever their case', () => {
  assert.deepEqual(scores('Shared BOARD'), { 'op-EditBoard': 55, 'type-Board': 104, 'case-EditBoard-counterexamples-1': 80 });
  assert.deepEqual(scores('board nowhere'), {});
  assert.deepEqual(scores('   '), {});
});

test('the formaldefs are left out of the search when asked', () => {
  assert.deepEqual(scores('isBlank', false), {});
  assert.deepEqual(scores('shared board', false), { 'op-EditBoard': 55, 'case-EditBoard-counterexamples-1': 80 });
});

test('a scope keeps the kinds it names, and the results are by kind, in a fixed order, the best first', () => {
  const hits = find('board');
  assert.deepEqual(ranking.scoped(hits, 'Types').map((hit) => hit.entry.h), ['type-Board', 'type-Boards']);
  assert.deepEqual(ranking.scoped(hits, 'Definitions').map((hit) => hit.entry.h), ['predicate-seesBoard']);
  assert.equal(ranking.scoped(hits, 'All').length, 5);
  assert.deepEqual(ranking.scoped(find('tests'), 'Tests').map((hit) => hit.entry.h), ['tests']);
  assert.deepEqual(ranking.grouped(hits).map((group) => [group.kind, group.hits.map((hit) => hit.entry.h)]), [
    ['Operation', ['op-EditBoard']],
    ['Type', ['type-Board', 'type-Boards']],
    ['Predicate', ['predicate-seesBoard']],
    ['Case', ['case-EditBoard-counterexamples-1']],
  ]);
  assert.deepEqual(ranking.grouped([{ entry: { h: 'x', k: 'Unheard', n: 'x' }, score: 1, code: false }, ...find('tests')]).map((group) => group.kind), ['Tests', 'Unheard']);
});

test('what is found is marked in a text made safe, and a long formaldef is shown from near the match', () => {
  assert.equal(ranking.marked('a <b> & a Board', ['board', '<b']), 'a <mark>&lt;b</mark>&gt; &amp; a <mark>Board</mark>');
  assert.equal(ranking.marked('amp & amp', ['amp']), '<mark>amp</mark> &amp; <mark>amp</mark>');
  assert.equal(ranking.marked('boards', ['board', 'ards']), '<mark>board</mark>s');
  assert.equal(ranking.marked('nothing', []), 'nothing');
  const long = `${'x'.repeat(100)} isBlank(input.name)`;
  assert.equal(ranking.around(long, 'isblank'), `…${'x'.repeat(39)} isBlank(input.name)`);
  assert.equal(ranking.around('short isBlank', 'isblank'), 'short isBlank');
});

test('a filter keeps what holds every word, wherever, whatever the case', () => {
  const words = ranking.wordsOf('Can  manage');
  assert.equal(ranking.holdsAll('Board = { canManage: Bool }', ranking.wordsOf('canmanage')), true);
  assert.equal(ranking.holdsAll('can this member manage', words), true);
  assert.equal(ranking.holdsAll('can this member', words), false);
  assert.equal(ranking.holdsAll('anything', []), true);
});

test('the card says kind, name, what is said and the formaldef as its row shows it, and goes under the link, over it, or inside the window', () => {
  const entry = { h: 'condition-x', k: 'Condition', n: 'x', x: 'A <b> thing.' };
  assert.equal(peeking.peekHtml(entry, ''), '<span class="k">Condition</span><b>x</b><p>A &lt;b&gt; thing.</p>');
  // What a formaldef says is not rewritten: one that speaks of ` id="…"`, in a text of its own, keeps it and the link after it.
  const formal = `attr == ' id="' + <a class="ref" href="#function-board">board</a>(1) + '"'`;
  assert.equal(peeking.peekHtml({ ...entry, x: '' }, formal), `<span class="k">Condition</span><b>x</b><pre class="elo">${formal}</pre>`);
  const view = { width: 1000, height: 600 };
  const card = { width: 300, height: 100 };
  assert.deepEqual(peeking.peekPlace({ left: 50, top: 100, bottom: 120 }, card, view), { left: 50, top: 128 });
  assert.deepEqual(peeking.peekPlace({ left: 50, top: 500, bottom: 520 }, card, view), { left: 50, top: 392 });
  assert.deepEqual(peeking.peekPlace({ left: 950, top: 10, bottom: 590 }, card, view), { left: 688, top: 598 });
  assert.deepEqual(peeking.peekPlace({ left: -20, top: 10, bottom: 30 }, card, view), { left: 8, top: 38 });
});

test('the script is one the page can hold: it parses, closes no tag, and is one function', () => {
  const { script, form } = dressHere();
  assert.doesNotThrow(() => new Function(script));
  assert.doesNotThrow(() => new Function(`${form!.script}\nreturn EloForm;`));
  assert.match(form!.css, /\.elo-form/);
  assert.doesNotMatch(script, /<\/script/i);
  assert.match(script, /^\(\(\) => \{\n'use strict';\n/);
  assert.match(script, /\}\)\(\);$/);
});

test('the style carries its one font and fetches nothing: every colour is a token of its first block', () => {
  const { css } = dressHere();
  assert.match(css, /^@font-face\{font-family:"DM Sans";src:url\(data:font\/woff2;base64,[A-Za-z0-9+/=]+\) format\("woff2"\)/);
  assert.deepEqual([...css.matchAll(/url\((?!data:)/g)], []);
  assert.doesNotMatch(css, /Reckless|@import|https?:/);
  const [, tokens = '', rest = ''] = css.match(/(:root\{[\s\S]*?\})([\s\S]*)/) ?? [];
  assert.match(tokens, /color-scheme:light dark/);
  assert.match(tokens, /--bg:light-dark\(#fffaf0,#110e25\)/);
  assert.deepEqual([...new Set(rest.match(/#[0-9a-f]{3,8}\b|rgba?\(|light-dark\(/gi) ?? [])], []);
});
