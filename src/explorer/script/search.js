// The search of the sidebar: what it finds takes the place of the page for as long as the field
// holds something, by kind, with scopes to narrow it. What is found and in what order is
// ranking.js; this part shows it, and follows the keys.

const q = $('#q');
const results = $('#results');
const entries = searchable(JSON.parse($('#index').textContent));

/** How many of a kind are shown before "Show all". */
const SHOWN = 5;

let scope = 'All';
let inFormaldefs = true;
const opened = new Set();

const many = (kind) => (kind.endsWith('s') ? kind : `${kind}s`);
/** A sentence is read as text; a name, as code. */
const SENTENCES = ['Clause', 'Case', 'Condition'];
const isPage = (entry) => !entry.ctx;

function hitHtml({ entry, code }, words) {
  const name = `<span class="n${isPage(entry) || SENTENCES.includes(entry.k) ? '' : ' mono'}">${marked(entry.n, words)}</span>`;
  const where = entry.ctx ? `<span class="k">in ${esc(entry.ctx)}</span>` : '';
  const said = code ? marked(around(entry.c, words.find((word) => entry.lc.includes(word))), words) : marked(entry.x, words);
  return `<a class="hit" id="found-${esc(entry.h)}" href="#${esc(entry.h)}">${name}${where}<span class="x${code ? ' mono' : ''}">${said}</span></a>`;
}

function groupHtml({ kind, hits }, words, alone) {
  const all = alone || opened.has(kind) || hits.length <= SHOWN + 1;
  const more = all ? '' : `<button type="button" class="more" data-more="${esc(kind)}">Show all ${hits.length} ${esc(many(kind).toLowerCase())}</button>`;
  return `<h3>${esc(many(kind))} <span class="m s">${hits.length}</span></h3>${(all ? hits : hits.slice(0, SHOWN)).map((hit) => hitHtml(hit, words)).join('')}${more}`;
}

function scopesHtml(hits) {
  const button = (name) => {
    const count = scoped(hits, name).length;
    return `<button type="button" class="tb sm" data-scope="${name}" aria-pressed="${name === scope}"${count ? '' : ' disabled'}>${name} <span class="m">${count}</span></button>`;
  };
  const formaldefs = `<button type="button" class="tb sm" data-code aria-pressed="${inFormaldefs}" title="Also look inside the formaldefs"><b>ƒ</b> in formaldefs</button>`;
  return `<div class="scopes">${Object.keys(SCOPES).map(button).join('')}${formaldefs}</div>`;
}

function search() {
  const words = wordsOf(q.value);
  document.body.classList.toggle('searching', words.length > 0);
  if (!words.length) return;
  const hits = found(entries, words, inFormaldefs);
  if (!scoped(hits, scope).length) scope = 'All';
  const groups = grouped(scoped(hits, scope));
  const title = `${hits.length ? `${hits.length} result${hits.length > 1 ? 's' : ''}` : 'Nothing'} for “${esc(q.value.trim())}”`;
  const nothing = hits.length ? '' : '<p class="empty">No page, row or formaldef has these words. Try fewer words, or a part of a name.</p>';
  results.innerHTML = `<h1>${title}</h1>${scopesHtml(hits)}${groups.map((group) => groupHtml(group, words, groups.length === 1)).join('')}${nothing}`;
  pointAt(null);
  scrollTo(0, 0);
}

/** Leaves the search: the page the address names is shown again. */
function leaveSearch() {
  q.value = '';
  scope = 'All';
  opened.clear();
  document.body.classList.remove('searching');
  pointAt(null);
}

/**
 * The result the arrows are on, or none. The cursor stays in the field, so the field says which
 * one it is on (`aria-activedescendant`) and that one says it is the current one: who does not
 * see the tint hears the result named.
 */
function pointAt(hit) {
  const current = $('a.hit.cur', results);
  if (current) current.classList.remove('cur');
  if (current) current.removeAttribute('aria-current');
  if (!hit) return q.removeAttribute('aria-activedescendant');
  hit.classList.add('cur');
  hit.setAttribute('aria-current', 'true');
  q.setAttribute('aria-activedescendant', hit.id);
}

/** Moves through the results from the field. */
function step(by) {
  const hits = $$('a.hit', results);
  const next = hits[Math.max(0, Math.min(hits.length - 1, hits.indexOf($('a.hit.cur', results)) + by))];
  pointAt(next || null);
  if (next) next.scrollIntoView({ block: 'nearest' });
}

q.setAttribute('aria-controls', 'results');

q.addEventListener('input', () => {
  opened.clear();
  search();
});

q.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    step(event.key === 'ArrowDown' ? 1 : -1);
  } else if (event.key === 'Enter') {
    const hit = $('a.hit.cur', results) || $('a.hit', results);
    if (hit) hit.click();
  } else if (event.key === 'Escape') {
    leaveSearch();
    q.blur();
  }
});

results.addEventListener('click', (event) => {
  const narrowed = event.target.closest('[data-scope]');
  const more = event.target.closest('[data-more]');
  const hit = event.target.closest('a.hit');
  const code = event.target.closest('[data-code]');
  if (narrowed) scope = narrowed.dataset.scope;
  if (code) inFormaldefs = !inFormaldefs;
  if (more) opened.add(more.dataset.more);
  if (narrowed || more || code) search();
  if (!hit) return;
  const same = hit.getAttribute('href') === location.hash;
  leaveSearch();
  if (same) route();
});
