// The formaldef of a citizen is folded in a row of its own, under it. It shows at three sizes,
// each at one click: one row, one table, everything. The choice of everything is remembered.

const formalButton = $('#formal');

/** The row that holds the formaldef of a citizen's row, when it has one. */
const formalOf = (row) => {
  const next = row.nextElementSibling;
  return next && next.classList.contains('formal-row') && next.textContent.trim() ? next : null;
};

function setFormal(on) {
  document.body.classList.toggle('formal-all', on);
  formalButton.setAttribute('aria-pressed', String(on));
  local.set('opspicy.formal', on);
}

/** Shows or hides the formaldef of one row: `on` says which, and nothing toggles it. */
function toggleRow(row, on) {
  row.classList.toggle('fd-on', on);
}

/** Shows or hides the formaldefs of one table, from the button beside its title. */
function toggleTable(button) {
  const open = button.closest('.citizens').classList.toggle('fd-open');
  button.setAttribute('aria-expanded', String(open));
}

/** The rows of a page that have a formaldef say so, once: a click anywhere on one shows it. */
function markRows(page) {
  if (page.dataset.marked) return;
  page.dataset.marked = '1';
  for (const row of $$('tr.citizen', page)) if (formalOf(row)) row.classList.add('has-fd');
}

/** A click on a row is for its formaldef, unless it is on something of its own: a link, a field, a text being selected. */
const forItsFormaldef = (event) => {
  const row = event.target.closest('tr.has-fd');
  return row && !event.target.closest('a, button, input, textarea, select, summary') && !String(getSelection()) ? row : null;
};

formalButton.addEventListener('click', () => setFormal(!document.body.classList.contains('formal-all')));
