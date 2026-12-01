// The Review comments page: the notes in the order of the specification, each still editable and leading
// to its item, then the review file made of them (markdown.js), to copy or to save. A note whose
// item the specification no longer has is listed last, as it was when the note was taken.

/**
 * One note, with the item it is told with: the item as the specification has it now, or as it
 * was when the note was taken, when what stands at its anchor now says something else
 * (`changed` names what) or when nothing stands there any more (`gone`).
 */
function noteTold(ref, note) {
  const now = describe(ref);
  const changed = changedSince(note.item, now);
  const item = (changed.length ? note.item : now) || note.item || { ref, kind: 'item', title: ref };
  return { ref, kind: note.kind, text: note.text, item, now, changed, gone: !now, element: document.getElementById(ref) };
}

/** The notes, in the order the specification shows their items; those whose item is gone, last. */
function notesInOrder() {
  const all = Object.entries(notes).map(([ref, note]) => noteTold(ref, note));
  const before = (a, b) => (a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  return [...all.filter((note) => !note.gone).sort(before), ...all.filter((note) => note.gone)];
}

/** The review file, as it would be written now. */
const reviewText = () => reviewOf({ meta: META, exported: new Date(), notes: notesInOrder() });

/** What the Review comments page says of a note whose item changed: what stands there now, and the button that says the note is about that. */
function changedHtml(note) {
  if (!note.changed.length) return '';
  const says = note.changed.includes('quote') ? `The specification now says “${esc(note.now.quote)}” there.` : 'Its formaldef is no longer the one the note was taken on.';
  return `<p class="now s">${says} <button type="button" class="tb sm" data-now>The note is about what it says now</button></p>`;
}

function reviewItem(note) {
  const { item } = note;
  const element = document.createElement('div');
  element.className = 'review-item';
  const tag = note.gone ? 'no longer in the specification' : note.changed.length ? 'changed since the note was taken' : '';
  const title = `${note.gone ? `<b>${esc(item.title)}</b>` : `<a href="#${esc(note.ref)}"><b>${esc(item.title)}</b></a>`}${tag ? ` <span class="tag">${tag}</span>` : ''}`;
  const where = `<span class="m s">${esc(item.kind)}${item.source ? ` · <span class="mono">${esc(item.source)}</span>` : ''}</span>`;
  element.innerHTML = `<div class="where">${title}${where}</div>${item.quote ? `<p class="quote">“${esc(item.quote)}”</p>` : ''}${changedHtml(note)}`;
  element.append(noteBox(note.ref));
  return element;
}

/**
 * The focus, when the Review comments page was written again from under it: on the note that now stands
 * at that place, on the last one when none does, and on the title of the page when no note is
 * left. What had it (a button of a note, "Delete every note") is no longer there to have it.
 */
function focusInReview(place) {
  const fields = $$('#review-list textarea');
  const to = fields[Math.min(place, fields.length - 1)] || $('#review-comments h1');
  if (!fields.length) to.tabIndex = -1;
  to.focus();
}

/** Writes the Review comments page from the notes as they are now; `place` is given by who had the focus in it, and says where it goes. */
function renderReview(place = -1) {
  const all = notesInOrder();
  $('#review-empty').hidden = all.length > 0;
  $('#review-export').hidden = all.length === 0;
  $('#review-list').replaceChildren(...all.map(reviewItem));
  $('#review-md').value = reviewText();
  const clear = $('#clear-notes');
  clear.textContent = 'Delete every note';
  delete clear.dataset.sure;
  if (place >= 0) focusInReview(place);
}

/** Saves the review as a file the browser downloads. */
function downloadReview() {
  try {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([reviewText()], { type: 'text/markdown' }));
    link.download = 'review.md';
    link.click();
    URL.revokeObjectURL(link.href);
  } catch {
    toast('Saving was refused here: use Copy');
  }
}

/** Has the server write the review to its disk, and says where; false, after saying why, when it did not. */
async function writeReview() {
  const answer = await serverFetch('api/review', { method: 'PUT', headers: { 'content-type': 'text/markdown' }, body: reviewText() }, WAITS.review);
  const data = answer && answer.data;
  if (answer && answer.status === 200 && data && data.path) {
    toast(`Review written to ${data.path}`);
    return true;
  }
  toast(`${(data && data.refused) || 'The server did not answer'}: the review is downloaded instead`);
  return false;
}

/** Saves the review: on the server's disk when the page is served, and as a download when it is not or when the server did not. */
async function saveReview() {
  if (!served() || !(await writeReview())) downloadReview();
}

/** Deletes every note, when asked twice. */
function clearNotes(button) {
  if (!button.dataset.sure) {
    button.dataset.sure = '1';
    button.textContent = 'Delete every note: sure?';
    return;
  }
  notes = {};
  keepNotes();
  noteCount();
  for (const row of $$('tr.note-row')) row.remove();
  for (const box of $$('.pagenote')) box.remove();
  for (const mark of $$('.rb.nt.on')) sayNoted(mark, false);
  renderReview(0);
}

$('#copy-md').addEventListener('click', () => copy(reviewText(), 'Review copied as Markdown'));
$('#save-md').addEventListener('click', saveReview);
$('#clear-notes').addEventListener('click', (event) => clearNotes(event.currentTarget));
$('#review-list').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-now]');
  if (!button) return;
  const item = button.closest('.review-item');
  noteAboutNow($('.note', item).dataset.ref);
  renderReview($$('#review-list .review-item').indexOf(item));
});
