// Notes, taken while reading: on a row with its ✎, on the page with "Note" in the bar. A note has
// a kind and a text, is written in place under what it is about, and is saved as it is typed.
//
// They are kept in this browser, apart for each specification, by the anchor of what they are
// about: a note taken on a row that lists a citizen, or that tells the run of a case, belongs to
// the citizen and to the case. Each keeps what its item was when it was written, so that it is
// still told when the specification has lost the item, and told for what it was taken on when
// something else stands at its anchor (review.js, noting.js, markdown.js).

const META = JSON.parse($('#meta').textContent);
const NOTES = `opspicy.notes:${META.name}`;
let notes = notesKept(local.get(NOTES, {}));

let toldNotKept = false;

/**
 * Writes the notes where the browser keeps them. Where it keeps nothing (a private window, a
 * store that is full, a file in a browser that gives files none), the reader is told, once and
 * for long enough to read it: notes typed for an hour must not be found gone at the next visit.
 */
function keepNotes() {
  if (local.set(NOTES, notes) || toldNotKept || !Object.keys(notes).length) return;
  toldNotKept = true;
  toast('This browser keeps nothing for this page: your notes will be gone when it is closed. Copy the review before you leave.', 12000);
}

/** What an anchor names, as a note tells it: nothing when the specification has no such item. */
function describe(ref) {
  const entry = byAnchor.get(ref);
  const element = document.getElementById(ref);
  return entry ? itemOf(entry, element ? element.dataset.source : '') : null;
}

const noteCount = () => {
  $('#note-count').textContent = Object.keys(notes).length || '';
};

/**
 * Keeps the note of an anchor, or forgets it when it says nothing. What its item was is kept
 * once, when the note is first written, and not at each edit: an anchor says where an item
 * stands (the second ReqPre), and what stands there later may be something else.
 */
function saveNote(ref, kind, text) {
  const item = (notes[ref] && notes[ref].item) || describe(ref);
  if (text.trim()) notes[ref] = { kind, text, ...(item ? { item } : {}) };
  else delete notes[ref];
  keepNotes();
  noteCount();
}

/** Says a note is about what its item says now: what the item was is replaced by what it is. */
function noteAboutNow(ref) {
  const item = describe(ref);
  if (!notes[ref] || !item) return;
  notes[ref] = { ...notes[ref], item };
  keepNotes();
}

/** The field a note is written in: its kind, its text, and the button that deletes it. */
function noteBox(ref) {
  const note = notes[ref] || { kind: 'comment', text: '' };
  const box = document.createElement('div');
  box.className = 'note';
  box.dataset.ref = ref;
  const kinds = NOTE_KINDS.map((kind) => `<option${kind === note.kind ? ' selected' : ''}>${kind}</option>`).join('');
  box.innerHTML = `<select aria-label="Kind of note">${kinds}</select><textarea rows="1" placeholder="Your note on this" aria-label="Note"></textarea><button type="button" class="rb" data-del title="Delete this note" aria-label="Delete this note">×</button>`;
  $('textarea', box).value = note.text;
  return box;
}

/** The row that holds the note of a citizen's row, among those that belong to it. */
const noteRowOf = (row) => {
  for (let next = row.nextElementSibling; next && next.matches(SECONDARY); next = next.nextElementSibling) if (next.classList.contains('note-row')) return next;
  return null;
};

function addNoteRow(row) {
  const noteRow = document.createElement('tr');
  const cell = document.createElement('td');
  noteRow.className = 'note-row';
  cell.colSpan = row.cells.length;
  cell.append(noteBox(aboutOf(row)));
  noteRow.append(cell);
  let last = row;
  while (last.nextElementSibling && last.nextElementSibling.matches(SECONDARY)) last = last.nextElementSibling;
  last.after(noteRow);
  return noteRow;
}

/** The ✎ of a row says whether the row has its note open: by its disc to the eye, and as a button that is pressed to who does not see it. */
function sayNoted(button, on) {
  button.classList.toggle('on', on);
  button.setAttribute('aria-pressed', String(on));
}

/** Opens the note of a row, to write in it when asked; asked again of one that says nothing, closes it. */
function noteOn(row, focus) {
  let noteRow = noteRowOf(row);
  const button = $('.rb.nt', row);
  if (noteRow && focus && !$('textarea', noteRow).value.trim()) {
    noteRow.remove();
    sayNoted(button, false);
    return;
  }
  if (!noteRow) noteRow = addNoteRow(row);
  sayNoted(button, true);
  if (focus) $('textarea', noteRow).focus();
}

/** Opens the note of a page, under what the page says of itself. */
function pageNote(page, focus) {
  let box = $(':scope > .pagenote', page);
  if (!box) {
    box = document.createElement('div');
    box.className = 'pagenote';
    box.append(noteBox(page.id));
    ($(':scope > .meta', page) || $(':scope > .lead', page) || $('h1', page)).after(box);
  }
  if (focus) $('textarea', box).focus();
}

/**
 * The notes taken on a page and on its rows are shown each time the page is, where they are not
 * yet: a note belongs to its item, and one taken since on another row of the same item (a
 * listing, the tests) is under this one too.
 */
function showNotes(page) {
  if (!page.dataset.kind) return;
  if (notes[page.id]) pageNote(page);
  for (const row of $$('tr.citizen', page)) if (notes[aboutOf(row)] && !noteRowOf(row)) noteOn(row);
}

/** What the field of a note was opened from: the ✎ of its row, or "Note" in the bar for the note of a page. */
function openerOf(box) {
  let row = box.closest('tr.note-row');
  while (row && row.matches(SECONDARY)) row = row.previousElementSibling;
  return row ? $('.rb.nt', row) : $('#pnote');
}

/**
 * Deletes a note, from wherever its field is: under a row, under a page, or in the review. The
 * focus was on the button that goes with the field: it is given to what the field was opened
 * from, or in the review to the note that takes its place, and never left nowhere.
 */
function deleteNote(box) {
  const ref = box.dataset.ref;
  const item = box.closest('.review-item');
  const opener = item ? null : openerOf(box);
  const place = item ? $$('#review-list .review-item').indexOf(item) : -1;
  saveNote(ref, '', '');
  for (const other of $$('.note')) {
    if (other.dataset.ref !== ref) continue;
    const noteRow = other.closest('tr.note-row');
    if (noteRow) sayNoted(openerOf(other), false);
    (noteRow || other.closest('.pagenote, .review-item') || other).remove();
  }
  if (currentPage().id === 'review-comments') renderReview(place);
  else if (opener) opener.focus();
}

ROW_TOOLS.push((row, about) => (about ? '<button type="button" class="rb nt" title="Write a note on it" aria-label="Write a note on it" aria-pressed="false">✎</button>' : ''));

document.addEventListener('input', (event) => {
  const box = event.target.closest('.note');
  if (!box) return;
  const ref = box.dataset.ref;
  saveNote(ref, $('select', box).value, $('textarea', box).value);
  for (const other of $$('.note')) {
    if (other === box || other.dataset.ref !== ref) continue;
    $('select', other).value = $('select', box).value;
    $('textarea', other).value = $('textarea', box).value;
  }
  if (box.closest('#review-comments')) $('#review-md').value = reviewText();
});

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.matches('.rb.nt')) noteOn(button.closest('tr'), true);
  else if (button.matches('.note [data-del]')) deleteNote(button.closest('.note'));
  else if (button.id === 'pnote') pageNote(currentPage(), true);
});

noteCount();
