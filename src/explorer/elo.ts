// Elo, highlighted. The token rules are those of the highlight.js grammar of Elo
// (~/Work/elo/contrib/highlightjs-elo/elo.js), ported so the explorer needs no library and works
// offline. Pure: text in, tokens out, and the tokens say the whole text, every character once.
import { esc } from './html.ts';

export type Kind =
  | 'comment'
  | 'string'
  | 'date'
  | 'duration'
  | 'number'
  | 'keyword'
  | 'literal'
  | 'builtin'
  | 'type'
  | 'fn'
  | 'op'
  | 'member'
  | 'word'
  | 'text';

export interface Token {
  kind: Kind;
  text: string;
}

const words = (list: string): Set<string> => new Set(list.split(/\s+/));
const KEYWORDS = words('let in if then else fn guard check and or not');
const LITERALS = words('true false null');
const BUILTINS = words('NOW TODAY TOMORROW YESTERDAY BOT EOT SOD EOD SOW EOW SOM EOM SOQ EOQ SOY EOY');
const TYPES = words('Int Float Bool String Date Datetime Duration Interval Data Null Any');
const FUNCTIONS = words(
  'abs round floor ceil upper lower trim trimStart trimEnd contains indexOf startsWith endsWith substring replace replaceAll reverse extract padStart padEnd split length isEmpty isBlank concat at first last find count sum avg min max join map filter sort sortBy unique flat reduce any all typeOf isNull isNotNull fetch patch merge deepMerge assert assertFails fail startOfDay endOfDay startOfWeek endOfWeek startOfMonth endOfMonth startOfQuarter endOfQuarter startOfYear endOfYear inYears inQuarters inMonths inWeeks inDays inHours inMinutes inSeconds year month day hour minute start end union intersection',
);

/** The rules, in the order of the grammar: the first that matches at a position makes its token. */
const RULES: [RegExp, Kind][] = [
  [/#[^\n]*/y, 'comment'],
  [/'(?:\\[\\ntr']|[^'\\\n])*'/y, 'string'],
  [/D\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?\b/y, 'date'],
  [/(?:P(?:\d+[YMWD])+(?:T(?:\d+[HMS])+)?|PT(?:\d+[HMS])+)\b/y, 'duration'],
  [/\.{2,3}/y, 'op'],
  [/\d+\.\d+\b|\d+\b|\.\d+\b/y, 'number'],
  [/\|>|~>|[!=<>]=?|&&|\|\||[+\-*/%^!]/y, 'op'],
  [/\.[A-Za-z_]\w*(?:\.\w+)*/y, 'member'],
  [/[A-Za-z_]\w*/y, 'word'],
  [/[\s\S]/y, 'text'],
];

/** A word, as the language reads it: a keyword, a literal, a built-in value, a type, a function, or a name of the suite. */
function wordKind(word: string): Kind {
  if (KEYWORDS.has(word)) return 'keyword';
  if (LITERALS.has(word)) return 'literal';
  if (BUILTINS.has(word)) return 'builtin';
  if (TYPES.has(word)) return 'type';
  if (FUNCTIONS.has(word)) return 'fn';
  return 'text';
}

/** The tokens of a text: concatenated, they are the text. Plain text is merged into one token. */
export function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  while (at < text.length) {
    const [kind, matched] = matchAt(text, at);
    const last = tokens[tokens.length - 1];
    if (kind === 'text' && last?.kind === 'text') last.text += matched;
    else tokens.push({ kind, text: matched });
    at += matched.length;
  }
  return tokens;
}

function matchAt(text: string, at: number): [Kind, string] {
  for (const [pattern, kind] of RULES) {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (found && found[0].length > 0) return [kind === 'word' ? wordKind(found[0]) : kind, found[0]];
  }
  return ['text', text.charAt(at)];
}

/** The text, highlighted: each kind of token is a span of its own class, the others are plain. */
export function eloHtml(text: string): string {
  return tokensOf(text)
    .map((token) => (token.kind === 'text' ? esc(token.text) : `<span class="e-${token.kind}">${esc(token.text)}</span>`))
    .join('');
}
