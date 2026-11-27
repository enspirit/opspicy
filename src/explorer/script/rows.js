// The tools column of a table: a last cell on every row, which the script makes, so that a page
// read without it has no button that does nothing. What a row has to offer comes from ROW_TOOLS:
// each part that has a button for a row adds a function to it, and this part never names them.

/**
 * What the parts offer for a row, in the order of the buttons. Each is `(row, about) => html`,
 * where `about` says what the row is about (see aboutOf), and gives '' for a row it has nothing for.
 */
const ROW_TOOLS = [];

/** What a row is about: the citizen it lists at home elsewhere, the case it tells the run of, or its own address. */
const aboutOf = (row) => row.dataset.home || row.dataset.case || row.id;

/** The rows that belong to another row: its formaldef, its note, its run. */
const SECONDARY = '.formal-row, .note-row, .run-row';

/** The ƒ of a row, when it has a formaldef to show. */
ROW_TOOLS.push((row) =>
  formalOf(row)
    ? `<button type="button" class="rb fd" title="Show or hide its formaldef" aria-label="Show or hide its formaldef" aria-expanded="${row.classList.contains('fd-on')}">ƒ</button>`
    : '',
);

/** The tools of one row, as the cell that ends it. */
const toolsCell = (row) => {
  const cell = document.createElement('td');
  cell.className = 'rt';
  cell.innerHTML = ROW_TOOLS.map((tool) => tool(row, aboutOf(row))).join('');
  return cell;
};

/** A table made ready: its head and its rows each end with the cell of the tools, and what spans its columns spans one more. */
function prepareTable(table) {
  for (const head of $$('thead tr', table)) {
    const cell = document.createElement('th');
    cell.className = 'rt';
    head.append(cell);
  }
  for (const row of $$('tbody > tr', table)) {
    if (row.matches('.formal-row')) row.cells[0].colSpan += 1;
    else if (!row.matches(SECONDARY)) {
      if (row.matches('.citizen') && formalOf(row)) row.classList.add('has-fd');
      row.append(toolsCell(row));
    }
  }
}

/** A page made ready, once, the first time it is shown. */
function prepare(page) {
  if (page.dataset.prepared) return;
  page.dataset.prepared = '1';
  for (const table of $$('table.t', page)) prepareTable(table);
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button.rb.fd');
  if (button) toggleRow(button.closest('tr'));
});
