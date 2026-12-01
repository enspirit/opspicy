// The one HTML document of the explorer: its navigation, its bar of tools, its pages, and what
// its search finds. Pure: its style and its script are given, as texts. Offline and online, it is
// this same text: a file to open, or a page a server sends.
import { callsOf } from './calls.ts';
import { LEGEND, esc, link, plural } from './html.ts';
import { indexOf } from './index.ts';
import { crumbs, moduleTitle } from './operation.ts';
import type { Page } from './operation.ts';
import { specPagesOf } from './pages.ts';
import { testPagesOf } from './tests.ts';
import { idOf } from './wiki.ts';
import type { Wiki } from './wiki.ts';

/** What the document is the explorer of, and when it was written: the review of a reader names them. */
export interface About {
  /** The name of the specification. Notes taken on one are kept apart from those taken on another. */
  name: string;
  /** Its version, or the commit it is at, when one is told. */
  version?: string;
  /** When the document was written. */
  generated: string;
  /** The command that runs the suite, which the environment narrows to one case: `O=CreateBoard CASE='…' <runner>`. */
  runner: string;
}

/** What the page knows of itself: what it is the explorer of, and the last run, when there is one. */
function metaOf(wiki: Wiki, about: About): object {
  const run = wiki.run && { when: wiki.run.when, mode: wiki.run.fast ? 'fast' : 'complete', narrowed: wiki.run.narrowed, ran: wiki.run.ran, passed: wiki.run.ran - wiki.run.failed, failed: wiki.run.failed, notRun: wiki.run.notRun };
  return { name: about.name, ...(about.version ? { version: about.version } : {}), generated: about.generated, runner: about.runner, run };
}

const THEMES = '<select id="thm" aria-label="Theme"><option value="">System theme</option><option value="light">Light</option><option value="dark">Dark</option></select>';

/** The name the explorer goes by: that of the specified system, as its specification says it, or the name it was given. */
const nameOf = (wiki: Wiki, about: About): string => wiki.system.name ?? about.name;

const navOf = (wiki: Wiki, about: About): string => `<nav class="side" aria-label="Explorer">
  <a class="brand" href="#home"><i aria-hidden="true"></i>${esc(nameOf(wiki, about))}</a>
  <div class="searchbox"><input class="find" id="q" type="search" placeholder="Search everything" aria-label="Search every page, citizen and formaldef" aria-keyshortcuts="/" autocomplete="off"><kbd>/</kbd></div>
  <p class="chap">The system</p>
  <div class="nav">
    ${link('#home', 'Overview')}
    ${link('#agents', 'Agents')}
  </div>
  <p class="chap">The specification</p>
  <div class="nav">${wiki.modules
    .map((module) => `<a href="#${esc(idOf('module', module.name))}">${esc(moduleTitle(module.name))}<span>${module.operations.length}</span></a>`)
    .join('')}</div>
  <p class="chap">The tests</p>
  <div class="nav">
    <button type="button" class="work" data-conf>Connection <span id="conf-state"></span></button>
    ${link('#world', 'World')}
    ${link('#backgrounds', 'Backgrounds')}
    <a href="#runs">Runs${wiki.run ? `<span>${wiki.run.failed ? '✗' : '✓'} ${esc(plural(wiki.run.ran, 'case'))}</span>` : ''}</a>
  </div>
  <p class="chap">The process</p>
  <div class="nav">
    ${link('#dependency-analysis', 'Dependency analysis')}
    <a class="work" href="#review-comments">Review comments <span class="count" id="note-count"></span></a>
  </div>
  <p class="chap">The reference</p>
  <div class="nav">
    ${link('#states', 'States')}
    ${link('#types', 'Types')}
    ${link('#formal-mapping', 'Formal mapping')}
  </div>
  <footer class="foot">${LEGEND}
  ${THEMES}
  <p class="by">A specification read by <a href="https://github.com/enspirit/opspicy">opspicy</a></p></footer>
</nav>`;

/** The bar that stays on top of every page, and under it where the search shows what it finds, in place of the page. */
const TOOLS = `<div class="tools" id="tools">
  <input type="search" class="filter" id="filter" placeholder="Filter this page" aria-label="Filter this page" aria-keyshortcuts="f" autocomplete="off" hidden>
  <span class="m s" id="fcount" aria-live="polite"></span>
  <span class="sp"></span>
  <button type="button" class="tb" id="formal" aria-pressed="false" aria-keyshortcuts="d" title="Show or hide every formaldef, on every page"><b>ƒ</b> Formaldefs <kbd>d</kbd></button>
  <button type="button" class="tb" id="pnote" aria-keyshortcuts="n" title="Write a note on this page">✎ Note <kbd>n</kbd></button>
</div>
<section id="results" aria-live="polite"></section>`;

/** The page of the reader's notes, and of the review file made of them: the script fills it from what the browser keeps. */
const REVIEW = `<section class="page" id="review-comments">${crumbs('process', [], 'Review comments')}<h1>Review comments</h1>
  <p class="lead">Your notes, in the order of the specification. They stay in this browser until you delete them. The file below is written for a person and for an AI agent alike: each note names its item by its anchor, by the file and the line that declare it, and by its own words.</p>
  <p class="empty" id="review-empty">No note yet. On any page, the ✎ at the end of a row writes a note on that row, and “Note” in the bar writes one on the page. Press <kbd>n</kbd> for the same.</p>
  <div id="review-list"></div>
  <div id="review-export" hidden>
    <h2>The review file</h2>
    <div class="review-bar"><button type="button" class="tb primary" id="copy-md">Copy as Markdown</button><button type="button" class="tb" id="save-md">Save review.md</button><span class="sp"></span><button type="button" class="tb" id="clear-notes">Delete every note</button></div>
    <textarea class="export" id="review-md" readonly spellcheck="false" aria-label="The review, as Markdown"></textarea>
  </div>
</section>`;

/** Before anything is painted: the page says its script runs, and takes the theme that was chosen. */
const EARLY = "document.documentElement.classList.add('js');try{const t=JSON.parse(localStorage.getItem('opspicy.theme'));if(t)document.documentElement.dataset.theme=t}catch{}";

/**
 * What the document is dressed with: its style and its script, as texts. The script adds to a
 * page that reads without it. `form` is what builds the form an operation is called with: its
 * style, and its script, which the page holds as a text and reads the first time a form is asked for.
 */
export interface Dress {
  css: string;
  script: string;
  form?: { css: string; script: string };
}

/** Where calls made from the page go, and what they carry: asked from the sidebar. What it holds is the reader's, and never written here. */
const CONNECTION = `<dialog id="conf" aria-labelledby="conf-t"><form method="dialog">
  <h2 id="conf-t">Connection</h2>
  <p class="m s">Where a call made from this page goes, and what it carries. The target is kept in this browser; the token and the headers only until this tab closes.</p>
  <label>Target of the calls<input type="url" id="c-target" placeholder="http://localhost:3000" autocomplete="off"></label>
  <label>Token, sent as <span class="mono">Authorization: Bearer</span><input type="password" id="c-token" autocomplete="off"></label>
  <label>Other headers, a line each, as <span class="mono">Name: value</span><textarea id="c-headers" rows="3" spellcheck="false" autocomplete="off"></textarea></label>
  <p class="err s" id="c-problem" role="alert"></p>
  <div class="bar"><button type="button" class="tb" value="cancel">Cancel</button><button class="tb primary" value="save">Save</button></div>
</form></dialog>`;

/** A JSON text that cannot close the script it sits in, nor break the line it is read from. */
const safeJson = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** The whole explorer, as one HTML document, from the wiki of a suite and what it is dressed with. */
export function documentOf(wiki: Wiki, { css, script, form }: Dress, about: About): string {
  const pages = [...specPagesOf(wiki), ...testPagesOf(wiki)];
  const section = (page: Page): string => `<section class="page" id="${esc(page.id)}" data-kind="${esc(page.kind)}"${page.nav ? ` data-nav="${esc(page.nav)}"` : ''}${page.source ? ` data-source="${esc(page.source)}"` : ''}>${page.body}</section>`;
  const sections = pages.map(section).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="opspicy explorer">
<title>${esc(nameOf(wiki, about))} · specification</title>
<style>
${css}
</style>${form ? `\n<style id="elo-form-css">\n${form.css}\n</style>` : ''}
<script>${EARLY}</script>
</head>
<body>
<div class="layout">
${navOf(wiki, about)}
<main id="main">
${TOOLS}
${sections}
${REVIEW}
</main>
</div>
${CONNECTION}
<script type="application/json" id="meta">${safeJson(metaOf(wiki, about))}</script>
<script type="application/json" id="index">${safeJson(indexOf(wiki, pages))}</script>
<script type="application/json" id="calls">${safeJson(callsOf(wiki))}</script>${form ? `\n<script type="text/plain" id="elo-form">${form.script.replace(/<\/(script)/gi, '<\\/$1')}</script>` : ''}
<script>${script}</script>
</body>
</html>
`;
}
