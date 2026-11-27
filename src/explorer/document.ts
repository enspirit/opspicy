// The one HTML document of the explorer: its navigation, its pages, its search, its style. Pure.
// Offline and online, it is this same text: a file to open, or a page a server sends.
import { LEGEND, esc, link, plural } from './html.ts';
import { AREA_TITLE, specPagesOf } from './pages.ts';
import type { Page } from './pages.ts';
import { testPagesOf } from './tests.ts';
import type { Wiki } from './wiki.ts';

interface Hit {
  t: string;
  h: string;
  k: string;
}

/** What the search finds: every page, and every word of the specification that has a page of its own. */
function hitsOf(wiki: Wiki, pages: Page[]): Hit[] {
  return [
    ...pages.map((page) => ({ t: page.title, h: `#${page.id}`, k: page.kind })),
    ...wiki.predicates.map((one) => ({ t: one.name, h: '#words', k: 'Predicate' })),
    ...wiki.functions.map((one) => ({ t: one.name, h: '#words', k: 'Function' })),
    ...wiki.state.map((one) => ({ t: one.name, h: '#state', k: 'State' })),
  ];
}

const navOf = (wiki: Wiki): string => `<nav class="side" aria-label="Explorer">
  <a class="brand" href="#home">opspicy explorer</a>
  <input class="find" id="q" type="search" placeholder="Find a page   /" aria-label="Find a page" autocomplete="off">
  <div class="hits" id="hits"></div>
  <label class="switch"><input type="checkbox" id="formal-all"> Show every formaldef</label>
  <p class="chap">Specification</p>
  <div class="nav">
    ${link('#home', 'Overview')}
    ${link('#words', 'Words')}
    ${link('#state', 'State and world')}
    ${link('#types', 'Types')}
  </div>
  <p class="chap">Areas</p>
  <div class="nav">${wiki.areas
    .map((area) => `<a href="#area-${esc(area.id)}">${esc(AREA_TITLE(area.id))}<span>${area.operations.length}</span></a>`)
    .join('')}</div>
  <p class="chap">Tests</p>
  <div class="nav">
    ${link('#tests', 'Last run')}${wiki.run ? ` <span class="m s">${wiki.run.failed ? '✗' : '✓'}</span>` : ''}
    ${wiki.run ? `<span class="m s">${esc(plural(wiki.run.ran, 'case'))} run</span>` : ''}
  </div>
  <footer class="foot">${LEGEND}</footer>
</nav>`;

/** The search and the formaldef switch: a script of its own, needing no server. Navigation is `:target`, with no script. */
const SCRIPT = `(() => {
  const index = JSON.parse(document.getElementById('index').textContent);
  const q = document.getElementById('q'), hits = document.getElementById('hits');
  const show = () => {
    const s = q.value.trim().toLowerCase();
    hits.replaceChildren();
    if (!s) return;
    for (const hit of index.filter((one) => one.t.toLowerCase().includes(s)).slice(0, 12)) {
      const a = document.createElement('a');
      a.href = hit.h; a.textContent = hit.t;
      const k = document.createElement('span'); k.textContent = hit.k; a.append(k);
      hits.append(a);
    }
  };
  q.addEventListener('input', show);
  q.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && hits.querySelector('a')) { location.hash = hits.querySelector('a').getAttribute('href'); }
  });
  addEventListener('hashchange', () => { q.value = ''; hits.replaceChildren(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && document.activeElement !== q && !/input|textarea/i.test(document.activeElement.tagName)) { event.preventDefault(); q.focus(); }
  });
  document.addEventListener('click', (event) => {
    const toggle = event.target.closest('.fold-all');
    if (!toggle) return;
    const folds = toggle.closest('section.page').querySelectorAll('details.fold');
    const expand = [...folds].every((one) => !one.open);
    folds.forEach((one) => { one.open = expand; });
    toggle.textContent = expand ? 'Collapse all' : 'Expand all';
    toggle.setAttribute('aria-expanded', String(expand));
  });
  const all = document.getElementById('formal-all');
  all.addEventListener('change', () => { document.body.classList.toggle('formal-all', all.checked); document.querySelectorAll('details.formaldef').forEach((one) => { one.open = all.checked; }); });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('.fd-toggle');
    if (!button) return;
    const open = button.closest('.clause-group').classList.toggle('fd-open');
    button.setAttribute('aria-expanded', String(open));
  });
})();`;

/** A JSON text that cannot close the script it sits in, nor break the line it is read from. */
const safeJson = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** The whole explorer, as one HTML document, from the wiki of a suite and the CSS of its tokens. */
export function documentOf(wiki: Wiki, css: string): string {
  const pages = [...specPagesOf(wiki), ...testPagesOf(wiki)];
  const sections = pages.map((page) => `<section class="page" id="${esc(page.id)}" data-kind="${esc(page.kind)}">${page.body}</section>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="opspicy explorer">
<title>Specification · opspicy explorer</title>
<style>
${css}
</style>
</head>
<body>
<div class="layout">
${navOf(wiki)}
<main id="main">
${sections}
</main>
</div>
<script type="application/json" id="index">${safeJson(hitsOf(wiki, pages))}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
