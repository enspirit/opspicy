// The script of the explorer's page, held outside a browser. What of it is pure is read here as
// the page reads it, the same text in one function; the whole is checked to be a script the page
// can hold: one that parses, closes no tag, and fetches nothing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dressHere } from '../src/explorer/site.ts';
import { addressed, queryOf } from '../src/notation.ts';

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
  assert.deepEqual(ranking.scoped(hits, 'Words').map((hit) => hit.entry.h), ['predicate-seesBoard']);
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

test('the card says kind, name, what is said and the formaldef without its ids, and goes under the link, over it, or inside the window', () => {
  const entry = { h: 'condition-x', k: 'Condition', n: 'x', x: 'A <b> thing.' };
  assert.equal(peeking.peekHtml(entry, ''), '<span class="k">Condition</span><b>x</b><p>A &lt;b&gt; thing.</p>');
  assert.equal(peeking.peekHtml({ ...entry, x: '' }, '<a id="n" href="#a">a</a>'), '<span class="k">Condition</span><b>x</b><pre class="elo"><a href="#a">a</a></pre>');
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

interface Request {
  method: string;
  path: string;
  body?: unknown;
  missing: string[];
}
interface Calling {
  addressedBy(path: string, input: unknown): { path: string; rest: Record<string, unknown> | null; missing: string[] };
  queryOf(rest: Record<string, unknown> | null): string;
  requestOf(call: { method: string; path: string }, input: unknown): Request;
  holdsSecret(value: unknown): boolean;
  masked(value: unknown): unknown;
  curlOf(call: { method: string; path: string }, input: unknown, connection: { target: string; token: boolean; headers: string[] }): string;
  headersOf(text: string): { headers: Record<string, string>; problems: string[] };
  headersKept(value: unknown): Record<string, string>;
  isLocal(host: string): boolean;
  asksTwice(method: string, target: string): boolean;
  whyNotSent(request: { missing: string[] }, target: string): string;
}

const calling: Calling = new Function(`${part('base')}\n${part('calling')}\nreturn { addressedBy, queryOf, requestOf, holdsSecret, masked, curlOf, headersOf, headersKept, isLocal, asksTwice, whyNotSent };`)();

test('the page addresses a call as the runner does: the route filled from the input, the rest the query of a GET or the body', () => {
  const inputs: [string, unknown][] = [['/api/boards/:id', { id: 7, name: 'a b' }], ['/api/boards', { q: 'a&b', page: 2, none: null }], ['/api/a/:x/b/:y', { x: 'é/1', y: 2 }], ['/api/boards', null], ['/api/boards', {}]];
  for (const [path, input] of inputs) {
    const theirs = addressed(path, input);
    const ours = calling.addressedBy(path, input);
    assert.deepEqual([ours.path, ours.rest, ours.missing], [theirs.path, theirs.rest, []]);
    assert.equal(calling.queryOf(ours.rest), queryOf(theirs.rest));
  }
  assert.deepEqual(calling.requestOf({ method: 'GET', path: '/api/boards/:id/emails' }, { id: 7, q: 'late', page: 2 }), { method: 'GET', path: '/api/boards/7/emails?q=late&page=2', missing: [] });
  assert.deepEqual(calling.requestOf({ method: 'PUT', path: '/api/boards/:id' }, { id: 7, name: 'x' }), { method: 'PUT', path: '/api/boards/7', body: { name: 'x' }, missing: [] });
  assert.deepEqual(calling.requestOf({ method: 'POST', path: '/api/logout' }, null), { method: 'POST', path: '/api/logout', body: {}, missing: [] });
});

test('a part of the route the input does not give stays as written, and is told: the runner would refuse to call', () => {
  assert.throws(() => addressed('/api/boards/:id', { name: 'x' }));
  assert.deepEqual(calling.requestOf({ method: 'DELETE', path: '/api/boards/:id' }, { name: 'x' }), { method: 'DELETE', path: '/api/boards/:id', body: { name: 'x' }, missing: ['id'] });
});

test('a command that is copied holds nothing secret: a variable stands for the token, for each header and for each secret of the input', () => {
  const input = { email: "o'neil@x.example", password: 'a-password', profile: { clientSecret: 's3', age: 3 }, tokens: [{ passwd: 'p' }] };
  assert.equal(calling.holdsSecret(input), true);
  assert.equal(calling.holdsSecret({ email: 'a', password: 3 }), false);
  assert.deepEqual(calling.masked(input), { email: "o'neil@x.example", password: '$PASSWORD', profile: { clientSecret: '$CLIENTSECRET', age: 3 }, tokens: [{ passwd: '$PASSWD' }] });
  const curl = calling.curlOf({ method: 'POST', path: '/api/auth/login' }, input, { target: 'https://saras.example', token: true, headers: ['X-Api-Key'] });
  assert.equal(
    curl,
    [
      "curl -X POST 'https://saras.example/api/auth/login' \\",
      "  -H 'Accept: application/json' \\",
      `  -H 'Authorization: Bearer '"$TOKEN" \\`,
      `  -H 'X-Api-Key: '"$X_API_KEY" \\`,
      "  -H 'Content-Type: application/json' \\",
      `  -d '{"email":"o'\\''neil@x.example","password":"'"$PASSWORD"'","profile":{"clientSecret":"'"$CLIENTSECRET"'","age":3},"tokens":[{"passwd":"'"$PASSWD"'"}]}'`,
    ].join('\n'),
  );
  assert.doesNotMatch(curl, /a-password|s3"/);
  assert.equal(calling.curlOf({ method: 'GET', path: '/api/reset/:secret' }, { secret: 'abc', q: 1 }, { target: '', token: false, headers: [] }), `curl -X GET "$TARGET"'/api/reset/'"$SECRET"'?q=1' \\\n  -H 'Accept: application/json'`);
});

test('the headers of a connection are a line each, and a line that is none is told', () => {
  assert.deepEqual(calling.headersOf('X-Api-Key: abc\n\n  Cookie:  a=b; c=d \nnot a header\n'), { headers: { 'X-Api-Key': 'abc', Cookie: 'a=b; c=d' }, problems: ['not a header'] });
  assert.deepEqual(calling.headersOf(''), { headers: {}, problems: [] });
});

test('the headers the browser gives back are a text by its name, whatever else was kept there', () => {
  assert.deepEqual(calling.headersKept({ 'X-Api-Key': 'abc', count: 3, nested: { a: 'b' }, none: null }), { 'X-Api-Key': 'abc' });
  assert.deepEqual([null, 'text', 5, ['a: b'], undefined].map(calling.headersKept), [{}, {}, {}, {}, {}]);
});

test('a host is this machine, or it is asked twice before data is changed on it', () => {
  assert.deepEqual(['localhost', '127.0.0.1', '[::1]', 'saras.localhost', 'saras.example', 'localhost.example', '10.0.0.1'].map(calling.isLocal), [true, true, true, true, false, false, false]);
});

test('a call asks twice when it changes data on another machine, and says what keeps it from going', () => {
  assert.deepEqual(
    [['POST', 'http://localhost:7230'], ['GET', 'https://saras.example'], ['DELETE', 'https://saras.example'], ['PUT', 'not an address']].map(([method, target]) => calling.asksTwice(method!, target!)),
    [false, false, true, false],
  );
  assert.equal(calling.whyNotSent({ missing: ['id'] }, 'http://x'), 'The route takes id from the input: give it.');
  assert.equal(calling.whyNotSent({ missing: [] }, ''), 'Say where calls go first: Connection.');
  assert.equal(calling.whyNotSent({ missing: [] }, 'nowhere'), 'The target is not an address.');
  assert.equal(calling.whyNotSent({ missing: [] }, 'http://localhost:7230'), '');
});

interface Running {
  runCommand(entry: { ctx: string; n: string; w: string }, runner: string, lastMode?: string | null): string;
  whyNotServed(protocol: string): string;
  verdictOf(result: string): { glyph: string; word: string; cls: string };
  secondsText(seconds: unknown): string;
  bodyText(body: unknown): string;
  modeOfRun(health: { modes?: string[]; mode: string }, asked: string): string;
}

const running: Running = new Function(`${part('base')}\n${part('calling')}\n${part('running')}\nreturn { runCommand, whyNotServed, verdictOf, secondsText, bodyText, modeOfRun };`)();

test('the command that runs one case narrows the runner to its operation, its when and its kind', () => {
  const runner = 'emb run test:operations';
  const example = { ctx: 'CreateBoard', n: 'a member makes one', w: 'example 1' };
  assert.equal(running.runCommand(example, runner, 'fast'), "O=CreateBoard CASE='a member makes one' ROBUST=no FAST=yes emb run test:operations");
  assert.equal(running.runCommand(example, runner, null), "O=CreateBoard CASE='a member makes one' ROBUST=no FAST=yes emb run test:operations");
  assert.equal(running.runCommand(example, runner, 'complete'), "O=CreateBoard CASE='a member makes one' ROBUST=no emb run test:operations");
  assert.equal(running.runCommand({ ctx: 'EditBoard', n: "it's $HOME", w: 'counterexample 2' }, runner, 'complete'), "O=EditBoard CASE='it'\\''s $HOME' ROBUST=only emb run test:operations");
  assert.equal(running.runCommand({ ctx: 'CreateBoard', n: 'called as visitor', w: 'counterexample, from a condition' }, 'opspicy suite', 'fast'), "O=CreateBoard CASE='called as visitor' ROBUST=generated FAST=yes opspicy suite");
});

test('a run is told in a glyph and a word, a time as it reads, a body indented', () => {
  assert.deepEqual(['passed', 'failed', 'error'].map((result) => running.verdictOf(result)), [
    { glyph: '✓', word: 'passed', cls: 'ok' },
    { glyph: '✗', word: 'failed', cls: 'ko' },
    { glyph: '✗', word: 'could not be run', cls: 'ko' },
  ]);
  assert.deepEqual([0.04, 1.234, 38.4, 'x'].map(running.secondsText), ['0.04 s', '1.2 s', '38 s', '']);
  assert.equal(running.bodyText({ id: 1 }), '{\n  "id": 1\n}');
  assert.equal(running.bodyText('{"id":1}'), '{\n  "id": 1\n}');
  assert.deepEqual([running.bodyText('plain'), running.bodyText(null), running.bodyText('')], ['plain', '', '']);
  assert.match(running.whyNotServed('file:'), /opened as a file/);
  assert.match(running.whyNotServed('http:'), /not served/);
  assert.equal(running.modeOfRun({ modes: ['fast', 'complete'], mode: 'fast' }, 'complete'), 'complete');
  assert.equal(running.modeOfRun({ modes: ['fast'], mode: 'fast' }, 'complete'), 'fast');
});
