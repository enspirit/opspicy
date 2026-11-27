// "Filter this page": the field of the top bar hides the rows of the page shown that do not hold
// every word, in the row and in its formaldef. It begins again when the page changes.

const filter = $('#filter');
const fcount = $('#fcount');

/** A page with fewer rows than this has nothing to filter. */
const FILTERABLE = 6;

/** The rows of a page, the ones a filter keeps or hides: not those that belong to another row. */
const rowsOf = (page) => $$('table.t > tbody > tr', page).filter((row) => !row.matches(SECONDARY));

/** What a row says, for a filter: its cells but the tools, and its formaldef. */
function sayingOf(row) {
  const cells = [...row.cells].filter((cell) => !cell.classList.contains('rt'));
  const formal = formalOf(row);
  return `${cells.map((cell) => cell.textContent).join(' ')} ${formal ? formal.textContent : ''}`;
}

/** Shows or hides a row and what belongs to it. */
function showRow(row, on) {
  row.hidden = !on;
  for (let next = row.nextElementSibling; next && next.matches(SECONDARY); next = next.nextElementSibling) next.hidden = !on;
}

/** Hides the rows of the page shown that lack a word, and the groups left empty; says how many remain. */
function applyFilter() {
  const page = currentPage();
  const words = wordsOf(filter.value);
  const rows = rowsOf(page);
  let kept = 0;
  for (const row of rows) {
    const on = holdsAll(sayingOf(row), words);
    showRow(row, on);
    if (on) kept += 1;
  }
  for (const group of $$('.citizens', page)) group.classList.toggle('none', words.length > 0 && !rowsOf(group).some((row) => !row.hidden));
  fcount.textContent = words.length ? `${kept} of ${rows.length}` : '';
}

/** The filter, empty, for a page that has just been shown: offered when the page has rows enough. */
function resetFilter(page) {
  filter.value = '';
  filter.hidden = rowsOf(page).length < FILTERABLE;
  applyFilter();
}

filter.addEventListener('input', applyFilter);

filter.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  filter.value = '';
  applyFilter();
  filter.blur();
});
