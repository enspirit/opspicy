// The review file: the notes a reader took, as one Markdown text that a person reads and that an
// AI agent can map back to the specification without help. Pure: the notes, what the page knows
// of itself and the time are given, so the same text is held by a table of cases outside a browser.
//
// Each note names its item three ways: `ref`, its anchor in the explorer; `source`, the file and
// the line that declare it; `quote`, its text as written. Nothing of a connection is ever here.

/** What a note is. */
const NOTE_KINDS = ['comment', 'question', 'issue', 'suggestion'];

/** The citizens that are sentences: named after where they stand, and quoted by what they say. */
const STANDING = ['Clause', 'Case', 'Condition'];

const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

/**
 * What a note is about, from the entry the index has of it and where it is written: enough to
 * find it again, and kept with the note, so that it is still told when the specification has
 * lost it. A clause and a case are of their operation; a condition is named by where it stands.
 */
function itemOf(entry, source) {
  const standing = STANDING.includes(entry.k);
  const inOperation = standing && entry.k !== 'Condition';
  return {
    ref: entry.h,
    kind: entry.k.toLowerCase(),
    where: entry.w || '',
    title: inOperation ? `${entry.ctx} · ${entry.w}` : standing ? entry.w : entry.n,
    operation: inOperation ? entry.ctx : '',
    area: entry.a || '',
    source: source || '',
    quote: oneLine(entry.q || (standing ? entry.n : '')),
    formaldef: (entry.c || '').trim(),
  };
}

const two = (number) => String(number).padStart(2, '0');

/** The last run, in a line: when, in the reader's own time, which of the two runs, and what it decided. */
function runLine(run) {
  if (!run) return 'not run';
  const at = new Date(run.when);
  const when = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}`;
  return `${when}, ${run.mode} run, ${run.passed} passed, ${run.failed} failed${run.notRun ? `, ${run.notRun} not run` : ''}`;
}

/** How many notes, and of each kind: `2 (1 question, 1 issue)`. */
function countLine(notes) {
  const each = NOTE_KINDS.map((kind) => [kind, notes.filter((note) => note.kind === kind).length]).filter(([, count]) => count);
  const said = each.map(([kind, count]) => `${count} ${kind}${count > 1 ? 's' : ''}`).join(', ');
  return `${notes.length}${said ? ` (${said})` : ''}`;
}

/** A formaldef of one line is inline; a longer one is a block of Elo, under its key. */
const formaldefLine = (formaldef) => (formaldef.includes('\n') ? `- formaldef:\n\n  \`\`\`elo\n${formaldef.replace(/^/gm, '  ')}\n  \`\`\`` : `- formaldef: \`${formaldef}\``);

/**
 * The keys of an item, always in this order; one that does not apply is left out, never written
 * empty. `changed` is last, and there when the item at this `ref` no longer says what it said
 * when the note was taken: it names which of `quote` and `formaldef` the specification says
 * otherwise now, and the item is then told as it was.
 */
function keysOf(item, changed = []) {
  return [
    `- ref: \`${item.ref}\``,
    `- kind: ${item.kind}${item.where ? ` (${item.where})` : ''}`,
    item.operation && `- operation: \`${item.operation}\``,
    item.area && `- area: \`${item.area}\``,
    item.source && `- source: \`${item.source}\``,
    item.quote && `- quote: "${item.quote.replace(/"/g, '\\"')}"`,
    item.formaldef && formaldefLine(item.formaldef),
    changed.length && `- changed: ${changed.join(', ')}`,
  ].filter(Boolean);
}

/** One note, as a section: its number, its kind and what it is about, the keys of its item, then its text as typed. */
const sectionOf = (note, number, level) => [`${level} ${number}. ${note.kind} · ${note.item.title}`, '', ...keysOf(note.item, note.changed), '', note.text.trim(), ''];

const GONE = ['## No longer in the specification', '', 'The specification this explorer was written from has none of these items any more. Each is told', 'as it was when its note was taken.', ''];

/**
 * The review, as Markdown. The notes are given in the order of the specification, each with its
 * item; one whose item the specification no longer has says so (`gone`), and is told last, under
 * a heading of its own, as it was when the note was taken.
 */
function reviewOf({ meta, exported, notes }) {
  const here = notes.filter((note) => !note.gone);
  const gone = notes.filter((note) => note.gone);
  const head = [
    '# Specification review',
    '',
    `- specification: ${meta.name}`,
    meta.version ? `- version: ${meta.version}` : null,
    `- tests: ${runLine(meta.run)}`,
    `- exported: ${exported.toISOString().replace(/\.\d+Z$/, 'Z')}`,
    `- notes: ${countLine(notes)}`,
    '',
    'Each note names its item three ways: `ref` is its anchor in explorer.html,',
    '`source` is the file and line that declare it, `quote` is its text as written.',
    '',
  ].filter((line) => line !== null);
  const told = here.flatMap((note, at) => sectionOf(note, at + 1, '##'));
  const lost = gone.length ? [...GONE, ...gone.flatMap((note, at) => sectionOf(note, here.length + at + 1, '###'))] : [];
  return [...head, ...told, ...lost].join('\n').replace(/\n+$/, '\n');
}
