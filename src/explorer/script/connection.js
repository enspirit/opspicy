// The connection: where a call made from this page goes, and what it carries. Asked in a dialog
// opened from the sidebar, which says the host calls go to.
//
// The target is kept in this browser, apart for each specification. The token and the headers
// are kept until the tab closes and no longer (`sessionStorage`), and are written nowhere else:
// not in a note, not in the review, not in a command that is copied. The target they were saved
// for is kept beside them: they are sent to that one only, since the target itself is kept where
// another page of the same origin can change it (every file opened in Chrome is one origin).

const TARGET = `opspicy.target:${META.name}`;
const TOKEN = `opspicy.token:${META.name}`;
const HEADERS = `opspicy.headers:${META.name}`;
const SAVED_FOR = `opspicy.for:${META.name}`;
const session = storeOf('sessionStorage');
const dialog = $('#conf');

/** A target as it is kept and compared: with no slash at its end. */
const targetOf = (text) => asText(text).trim().replace(/\/+$/, '');

/** Where calls go, and what they carry there: a target, a token, headers by name, and whether some were saved for another target and are `withheld`. */
function connection() {
  const target = targetOf(local.get(TARGET, ''));
  return { target, ...carriedTo(target, { target: session.get(SAVED_FOR, null), token: session.get(TOKEN, ''), headers: session.get(HEADERS, {}) }) };
}

/** The host of an address, with its port; nothing of what is not one. */
const hostOf = (url) => {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
};

/** The sidebar says the host calls go to: the Connection's target, or else the one the server of the page runs against; and whoever shows the connection is told it changed. */
function sayConnection() {
  $('#conf-state').textContent = hostOf(connection().target) || servedHost();
  document.dispatchEvent(new Event('opspicy:connection'));
}

function openConnection() {
  const { target, token, headers } = connection();
  $('#c-target').value = target;
  $('#c-token').value = token;
  $('#c-headers').value = Object.entries(headers).map(([name, value]) => `${name}: ${value}`).join('\n');
  $('#c-problem').textContent = '';
  dialog.showModal();
}

/**
 * Keeps what the dialog says, unless a line of its headers is none or its target is: then it says
 * which, and stays open. Save is the one button that submits, so Enter in a field saves; Cancel and Esc close and keep nothing.
 */
function saveConnection(event) {
  const { headers, problems } = headersOf($('#c-headers').value);
  const target = $('#c-target').value.trim();
  const problem = problems.length ? `Not a header, which is written "Name: value": ${problems[0]}` : target ? whyNoTarget(target) : '';
  if (problem) {
    event.preventDefault();
    $('#c-problem').textContent = problem;
    return;
  }
  local.set(TARGET, target);
  session.set(SAVED_FOR, targetOf(target));
  session.set(TOKEN, $('#c-token').value);
  session.set(HEADERS, headers);
  sayConnection();
}

$('form', dialog).addEventListener('submit', saveConnection);

document.addEventListener('click', (event) => {
  if (event.target.closest('button[data-conf]')) openConnection();
  else if (event.target.closest('#conf button[value=cancel]')) dialog.close();
});

sayConnection();
document.addEventListener('opspicy:served', sayConnection);

// Another page changed what this browser keeps: the connection is said again, so that nothing here names a target calls no longer go to.
addEventListener('storage', (event) => {
  if (event.key === null || event.key === TARGET) sayConnection();
});
