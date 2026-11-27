// The one HTML document of the explorer: its navigation, its bar of tools, its pages, and what
// its search finds. Pure: its style and its script are given, as texts. Offline and online, it is
// this same text: a file to open, or a page a server sends.
import { LEGEND, esc, link, plural } from './html.ts';
import { areaTitle } from './operation.ts';
import type { Page } from './operation.ts';
import { specPagesOf } from './pages.ts';
import { testPagesOf } from './tests.ts';
import { idOf } from './wiki.ts';
import type { Wiki } from './wiki.ts';

/** An entry of the search: its anchor, its kind, its name or its sentence, and what else it says. */
interface Hit {
  h: string;
  k: string;
  n: string;
  x: string;
}

/** What the search finds: every page, and every citizen at its own address. A condition is found by its sentence. */
function hitsOf(wiki: Wiki, pages: Page[]): Hit[] {
  const at = (kind: string, label: string, all: { name: string; description: string }[], sentence = false): Hit[] =>
    all.map((one) => ({ h: idOf(kind, one.name), k: label, n: sentence ? one.description : one.name, x: sentence ? one.name : one.description }));
  const of = <T>(pick: (area: Wiki['areas'][number]) => T[]): T[] => wiki.areas.flatMap(pick);
  return [
    ...pages.map((page) => ({ h: page.id, k: page.kind, n: page.title, x: '' })),
    ...at('predicate', 'Predicate', of((area) => area.predicates)),
    ...at('function', 'Function', of((area) => area.functions)),
    ...at('condition', 'Condition', of((area) => area.conditions), true),
    ...at('type', 'Type', of((area) => area.types)),
    ...at('state', 'State', wiki.state),
    ...at('relation', 'Relation', wiki.relations),
    ...at('actor', 'Actor', wiki.actors),
    ...at('background', 'Background', wiki.backgrounds),
  ];
}

const THEMES = '<select id="thm" aria-label="Theme"><option value="">System theme</option><option value="light">Light</option><option value="dark">Dark</option></select>';

const navOf = (wiki: Wiki): string => `<nav class="side" aria-label="Explorer">
  <a class="brand" href="#home"><i aria-hidden="true"></i>opspicy explorer</a>
  <div class="searchbox"><input class="find" id="q" type="search" placeholder="Search" aria-label="Search the pages and the citizens" aria-keyshortcuts="/" autocomplete="off"><kbd>/</kbd></div>
  <p class="chap">Specification</p>
  <div class="nav">
    ${link('#home', 'Overview')}
    ${link('#agents', 'Agents and actors')}
    ${link('#words', 'Words')}
    ${link('#types', 'Types')}
    ${link('#state', 'State and world')}
  </div>
  <p class="chap">Areas</p>
  <div class="nav">${wiki.areas
    .map((area) => `<a href="#${esc(idOf('area', area.name))}">${esc(areaTitle(area.name))}<span>${area.operations.length}</span></a>`)
    .join('')}</div>
  <p class="chap">Tests</p>
  <div class="nav">
    <a href="#tests">Last run${wiki.run ? `<span>${wiki.run.failed ? '✗' : '✓'} ${esc(plural(wiki.run.ran, 'case'))}</span>` : ''}</a>
  </div>
  <footer class="foot">${LEGEND}
  ${THEMES}</footer>
</nav>`;

/** The bar that stays on top of every page, and under it where the search shows what it finds, in place of the page. */
const TOOLS = `<div class="tools" id="tools">
  <span class="sp"></span>
  <button type="button" class="tb" id="formal" aria-pressed="false" aria-keyshortcuts="d" title="Show or hide every formaldef, on every page"><b>ƒ</b> Formal definitions <kbd>d</kbd></button>
</div>
<section id="results" aria-live="polite"></section>`;

/** Before anything is painted: the page says its script runs, and takes the theme that was chosen. */
const EARLY = "document.documentElement.classList.add('js');try{const t=JSON.parse(localStorage.getItem('opspicy.theme'));if(t)document.documentElement.dataset.theme=t}catch{}";

/** What the document is dressed with: its style and its script, as texts. The script adds to a page that reads without it. */
export interface Dress {
  css: string;
  script: string;
}

/** A JSON text that cannot close the script it sits in, nor break the line it is read from. */
const safeJson = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** The whole explorer, as one HTML document, from the wiki of a suite and what it is dressed with. */
export function documentOf(wiki: Wiki, { css, script }: Dress): string {
  const pages = [...specPagesOf(wiki), ...testPagesOf(wiki)];
  const section = (page: Page): string => `<section class="page" id="${esc(page.id)}" data-kind="${esc(page.kind)}"${page.nav ? ` data-nav="${esc(page.nav)}"` : ''}>${page.body}</section>`;
  const sections = pages.map(section).join('\n');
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
<script>${EARLY}</script>
</head>
<body>
<div class="layout">
${navOf(wiki)}
<main id="main">
${TOOLS}
${sections}
</main>
</div>
<script type="application/json" id="index">${safeJson(hitsOf(wiki, pages))}</script>
<script>${script}</script>
</body>
</html>
`;
}
