// What a search finds, and in what order. Pure: the index and the words are given, nothing of
// the page is read, so the same text is held by a table of cases outside a browser.
//
// An entry of the index is `{h, k, n, x, c, ctx}`: its anchor, its kind, its name or its sentence,
// what else it says, its formaldef as text, and the title of its page.

/** What a scope narrows the results to: kinds of entries. */
const SCOPES = {
  All: null,
  Operations: ['Operation', 'Observation'],
  Objects: ['Object'],
  Types: ['Type'],
  Words: ['Predicate', 'Function', 'Condition'],
  Clauses: ['Clause'],
  Cases: ['Case'],
  State: ['State', 'Relation'],
  Tests: ['Tests'],
};

/** The order the kinds are shown in; one that is not named here comes last. */
const ORDER = ['Operation', 'Observation', 'Area', 'Object', 'Type', 'Predicate', 'Function', 'Condition', 'Clause', 'Case', 'State', 'Relation', 'Agent', 'Actor', 'Background', 'Tests'];

/** The words of what was typed: all of them must be found. */
const wordsOf = (text) => text.trim().toLowerCase().split(/\s+/).filter(Boolean);

/** Whether a text holds every one of the words, wherever: what a filter keeps. */
const holdsAll = (text, words) => {
  const lower = text.toLowerCase();
  return words.every((word) => lower.includes(word));
};

/** The index, ready to be searched: each entry with its texts in lower case. */
const searchable = (index) =>
  index.map((entry) => {
    const { n, x = '', c = '', ctx = '' } = entry;
    return { ...entry, x, c, ctx, ln: n.toLowerCase(), lx: x.toLowerCase(), lc: c.toLowerCase() };
  });

const IN_FORMALDEF = 4;

/** What one word is worth in one entry: its name said exactly, begun, held; then what else it says; then its formaldef. Nothing when it is nowhere. */
function worth(entry, word, inFormaldefs) {
  if (entry.ln === word) return 100;
  if (entry.ln.startsWith(word)) return 60;
  if (entry.ln.includes(word)) return 40;
  if (entry.lx.includes(word)) return 15;
  return inFormaldefs && entry.lc.includes(word) ? IN_FORMALDEF : 0;
}

/** The entries that hold every word, each with its score, and whether a word was found in its formaldef alone. */
function found(entries, words, inFormaldefs = true) {
  if (!words.length) return [];
  const hits = [];
  for (const entry of entries) {
    const each = words.map((word) => worth(entry, word, inFormaldefs));
    if (each.every(Boolean)) hits.push({ entry, score: each.reduce((sum, one) => sum + one, 0), code: each.includes(IN_FORMALDEF) });
  }
  return hits;
}

/** The hits a scope keeps. */
const scoped = (hits, scope) => hits.filter((hit) => !SCOPES[scope] || SCOPES[scope].includes(hit.entry.k));

const place = (kind) => (ORDER.includes(kind) ? ORDER.indexOf(kind) : ORDER.length);

/** The hits by kind, the kinds in their order, and in each the best first. */
function grouped(hits) {
  const kinds = [...new Set(hits.map((hit) => hit.entry.k))].sort((a, b) => place(a) - place(b));
  return kinds.map((kind) => ({ kind, hits: hits.filter((hit) => hit.entry.k === kind).sort((a, b) => b.score - a.score) }));
}

/** A text made safe for the page, with every place a word is found marked. */
function marked(text, words) {
  const lower = text.toLowerCase();
  const places = [];
  for (const word of words) for (let at = lower.indexOf(word); at >= 0; at = lower.indexOf(word, at + word.length)) places.push([at, at + word.length]);
  places.sort((a, b) => a[0] - b[0]);
  let out = '';
  let done = 0;
  for (const [from, to] of places) {
    if (from < done) continue;
    out += `${esc(text.slice(done, from))}<mark>${esc(text.slice(from, to))}</mark>`;
    done = to;
  }
  return out + esc(text.slice(done));
}

/** A long text, from a little before the first place a word is found. */
const around = (text, word) => {
  const at = text.toLowerCase().indexOf(word);
  return at > 60 ? `…${text.slice(at - 40)}` : text;
};
