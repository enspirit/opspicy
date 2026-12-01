// What a note is once the browser has kept it, and gives it back. Pure: what was kept is given,
// so a table of cases holds it outside a browser.
//
// The notes are kept by their anchor, each `{kind, text, item}`: its kind, its text as typed, and
// what its item was when it was written (markdown.js). The store they come back from was written
// by a page, and not always by this one: another version of the explorer, another document of
// the same origin. What is not a note is left out, so that it costs neither the page nor the others.

/** What an item says of itself, each a text. */
const ITEM_KEYS = ['ref', 'kind', 'where', 'title', 'operation', 'module', 'source', 'quote', 'formaldef'];

/** What an item was, read back: each of its keys a text, whatever was kept under it. */
const itemKept = (item) => Object.fromEntries(ITEM_KEYS.map((key) => [key, asText(item[key])]));

/** One note read back: a kind there is, a text that says something, and what its item was when one was kept; nothing when it is no note. */
function noteKept(value) {
  if (!isRecord(value) || !asText(value.text).trim()) return null;
  const kind = NOTE_KINDS.includes(value.kind) ? value.kind : NOTE_KINDS[0];
  return { kind, text: value.text, ...(isRecord(value.item) ? { item: itemKept(value.item) } : {}) };
}

/** The notes read back, by their anchor. */
const notesKept = (value) =>
  Object.fromEntries(
    Object.entries(isRecord(value) ? value : {})
      .map(([ref, note]) => [ref, noteKept(note)])
      .filter(([, note]) => note),
  );

/** What an item says, and a note is taken on: its sentence or its description, and its formaldef. Where it is written and what it is called are how it is found, not what it says. */
const SAYS = ['quote', 'formaldef'];

/**
 * What of an item is no longer what it was when a note was taken on it, among `quote` and
 * `formaldef`: none when it says the same, or when nothing was kept of what it was. An anchor
 * says where an item stands: a clause added above it, and the note is under another sentence.
 */
const changedSince = (then, now) => (then && now ? SAYS.filter((key) => asText(then[key]) !== asText(now[key])) : []);
