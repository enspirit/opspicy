// JSON, highlighted: the keys, strings, numbers, literals and punctuation of a JSON text, each
// in its class. Pure: text in, markup out; the tokens say the whole text, every character once.
import { esc } from './html.ts';

const TOKENS: [RegExp, string][] = [
  [/"(?:\\.|[^"\\])*"(?=\s*:)/y, 'key'],
  [/"(?:\\.|[^"\\])*"/y, 'str'],
  [/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y, 'num'],
  [/true|false|null/y, 'lit'],
  [/[{}[\],:]/y, 'p'],
  [/\s+/y, 'text'],
  [/[\s\S]/y, 'text'],
];

/** The JSON text, highlighted: each kind of token is a span of its own class. */
export function jsonHtml(text: string): string {
  let out = '';
  let at = 0;
  while (at < text.length) {
    let matched = '';
    let kind = 'text';
    for (const [pattern, name] of TOKENS) {
      pattern.lastIndex = at;
      const found = pattern.exec(text);
      if (found && found[0].length > 0) {
        matched = found[0];
        kind = name;
        break;
      }
    }
    out += kind === 'text' ? esc(matched) : `<span class="j-${kind}">${esc(matched)}</span>`;
    at += matched.length;
  }
  return out;
}
