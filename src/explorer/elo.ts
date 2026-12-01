// Elo, highlighted. The grammar is Elo's own, for highlight.js (`@enspirit/highlightjs-elo`): which
// words are its keywords, its functions and its types is said there, and nowhere here. It is
// applied when the document is written, so the page carries no library and works offline.
// Pure: text in, tokens out, and the tokens say the whole text, every character once.
import grammar from '@enspirit/highlightjs-elo';
import hljs from 'highlight.js/lib/core';
import { refsIn } from './elo-refs.ts';
import type { About, Ref, Refs, Word } from './elo-refs.ts';
import { esc } from './html.ts';

export { refsOf } from './elo-refs.ts';
export type { About, Refs } from './elo-refs.ts';

hljs.registerLanguage('elo', grammar);

export type Kind = 'comment' | 'string' | 'number' | 'keyword' | 'literal' | 'builtin' | 'type' | 'fn' | 'op' | 'member' | 'text';

export interface Token {
  kind: Kind;
  text: string;
}

/** The kind of a token, by the scope the grammar gives it: a date and a duration are numbers there, a data path a variable. */
const SCOPES: [string, Kind][] = [
  ['comment', 'comment'],
  ['string', 'string'],
  ['number', 'number'],
  ['keyword', 'keyword'],
  ['literal', 'literal'],
  ['built_in', 'builtin'],
  ['type', 'type'],
  ['title', 'fn'],
  ['punctuation', 'op'],
  ['operator', 'op'],
  ['variable', 'member'],
];
const kindOf = (classes: string): Kind => SCOPES.find(([scope]) => classes.split(' ')[0] === `hljs-${scope}`)?.[1] ?? 'text';

/** What highlight.js writes instead of the characters that mean something in HTML. */
const WRITTEN: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'" };
const read = (html: string): string => html.replace(/&(?:amp|lt|gt|quot|#x27);/g, (entity) => WRITTEN[entity] ?? entity);

/**
 * The tokens of a text: concatenated, they are the text. highlight.js gives spans, one inside
 * another where a text holds an escape: a token is the outermost, whole, and what is in no span
 * is plain text.
 */
export function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  let depth = 0;
  for (const [, opened, closed, said] of hljs.highlight(text, { language: 'elo' }).value.matchAll(/<span class="([^"]*)">|(<\/span>)|([^<]+)/g)) {
    if (opened !== undefined && depth++ === 0) tokens.push({ kind: kindOf(opened), text: '' });
    else if (closed) depth--;
    else if (said !== undefined) append(tokens, depth, read(said));
  }
  return tokens;
}

/** Adds what is said to the token it is of: the span that is open, or the plain text that was being said. */
function append(tokens: Token[], depth: number, text: string): void {
  const last = tokens[tokens.length - 1];
  if (last && (depth > 0 || last.kind === 'text')) last.text += text;
  else tokens.push({ kind: 'text', text });
}

/** The words of the code, where they start: those of the plain tokens, never of a text, a comment or a member. */
function wordsOf(tokens: Token[]): Word[] {
  const words: Word[] = [];
  let at = 0;
  for (const token of tokens) {
    if (token.kind === 'text') for (const found of token.text.matchAll(/[A-Za-z_]\w*/g)) words.push({ at: at + found.index, text: found[0] });
    at += token.text.length;
  }
  return words;
}

/** What a token says, with the names in it that lead to a citizen as links. */
function linked(text: string, at: number, refs: Ref[]): string {
  let html = '';
  let from = 0;
  for (const ref of refs.filter((one) => one.at >= at && one.at + one.length <= at + text.length)) {
    const start = ref.at - at;
    html += `${esc(text.slice(from, start))}<a class="ref" href="${esc(`#${ref.anchor}`)}">${esc(text.slice(start, start + ref.length))}</a>`;
    from = start + ref.length;
  }
  return html + esc(text.slice(from));
}

/**
 * The text, highlighted: each kind of token is a span of its own class, the others are plain.
 * Given what the suite names, a name that Elo's parser reads as a citizen leads to it (elo-refs.ts):
 * about the citizen whose formaldef this is, which is not linked, and the parameters it is given.
 */
export function eloHtml(text: string, refs?: Refs, about: About = {}): string {
  const tokens = tokensOf(text);
  const links = refs ? refsIn(text, wordsOf(tokens), refs, about) : [];
  let at = 0;
  return tokens
    .map((token) => {
      // A function of Elo's own, called, is that function: never the state or the word a suite gave the same name.
      const html = linked(token.text, at, token.kind === 'fn' ? links.filter((one) => !one.called) : links);
      at += token.text.length;
      return token.kind === 'text' ? html : `<span class="e-${token.kind}">${html}</span>`;
    })
    .join('');
}

/**
 * The citizens a text of Elo names, by their anchors, each once: what `eloHtml` would make a link
 * of, and nothing else. A function of Elo's own, called, names no citizen.
 */
export function namedIn(text: string, refs: Refs, about: About = {}): string[] {
  const tokens = tokensOf(text);
  const links = refsIn(text, wordsOf(tokens), refs, about);
  const found = new Set<string>();
  let at = 0;
  for (const token of tokens) {
    const end = at + token.text.length;
    for (const ref of token.kind === 'fn' ? links.filter((one) => !one.called) : links) if (ref.at >= at && ref.at + ref.length <= end) found.add(ref.anchor);
    at = end;
  }
  return [...found];
}
