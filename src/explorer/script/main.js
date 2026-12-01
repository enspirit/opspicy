// The page shown, the theme, the clicks and the keys. Which page is shown is decided by the address alone,
// through `:target` in the style: this part follows it, and never decides it.

const theme = $('#thm');

const systemIsDark = matchMedia('(prefers-color-scheme: dark)');
/** The theme the page is in: the one chosen, or the system's. */
const themeNow = () => document.documentElement.dataset.theme || (systemIsDark.matches ? 'dark' : 'light');

/** The theme: the system's, unless one of the two is chosen, and then it is remembered. Its button says the other, which a click gives. */
function setTheme(chosen) {
  const name = ['light', 'dark'].includes(chosen) ? chosen : '';
  if (name) document.documentElement.dataset.theme = name;
  else delete document.documentElement.dataset.theme;
  const other = themeNow() === 'dark' ? 'light' : 'dark';
  theme.title = `Switch to the ${other} theme`;
  theme.setAttribute('aria-label', theme.title);
  local.set('opspicy.theme', name);
}

/** The other theme. Where that is the system's own, nothing is chosen any more: the page follows the system again. */
function switchTheme() {
  const other = themeNow() === 'dark' ? 'light' : 'dark';
  setTheme(other === (systemIsDark.matches ? 'dark' : 'light') ? '' : other);
}

/** Opens or closes every section of a page, from the button at its top. */
function foldAll(button) {
  const folds = $$('details.fold:not(.try)', button.closest('.page'));
  const open = folds.every((fold) => !fold.open);
  for (const fold of folds) fold.open = open;
  button.textContent = open ? 'Collapse all' : 'Expand all';
  button.setAttribute('aria-expanded', String(open));
}

/** The sidebar says where the page shown is: itself, or the entry it is under. */
function sayWhere(page) {
  const at = `#${page.dataset.nav || page.id}`;
  for (const link of $$('.side .nav a')) {
    if (link.getAttribute('href') === at) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = `${txt($('h1', page))} · opspicy explorer`;
}

/** What follows a change of address: the page it names is prepared, with the notes taken on it, and a row it names shows its formaldef. */
function route() {
  leaveSearch();
  const page = currentPage();
  const named = target();
  prepare(page);
  resetFilter(page);
  hidePeek();
  showNotes(page);
  addCall(page);
  addRunner(page);
  if (named && named.matches('tr.has-fd')) toggleRow(named, true);
  if (page.id === 'review-comments') renderReview();
  $('#pnote').hidden = formalButton.hidden = !page.dataset.kind;
  sayWhere(page);
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button && button.matches('.fold-all')) foldAll(button);
  else if (button && button.matches('.fd-toggle')) toggleTable(button);
  const row = forItsFormaldef(event);
  if (row) toggleRow(row);
});

const typing = (event) => /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable;

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && event.target.matches('.note textarea, .note select')) event.target.blur();
  // A dialog that is open has the keys: the page under it is not there to be noted, filtered or unfolded.
  if (event.metaKey || event.ctrlKey || event.altKey || typing(event) || $('dialog[open]')) return;
  if (event.key === '/') {
    event.preventDefault();
    q.focus();
  } else if (event.key === 'f' && !filter.hidden) {
    event.preventDefault();
    filter.focus();
  } else if (event.key === 'd' && !formalButton.hidden) formalButton.click();
  else if (event.key === 'n' && !$('#pnote').hidden) {
    event.preventDefault();
    pageNote(currentPage(), true);
  }
});

theme.addEventListener('click', switchTheme);
systemIsDark.addEventListener('change', () => setTheme(document.documentElement.dataset.theme || ''));
addEventListener('hashchange', route);

setTheme(local.get('opspicy.theme', ''));
setFormal(local.get('opspicy.formal', false) === true);
route();
