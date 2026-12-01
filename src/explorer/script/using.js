// Where a citizen is used, and what it uses: what the dialog of a citizen says. Pure: the uses and
// the index are given, nothing of the page is read, so a table of cases holds it outside a browser.
//
// A use is `[from, to, through]`, as the document says them in `#uses`: the anchors of the citizen
// that names, says, is made of or reads, and of the one it does it to, in its module or in another.

/** The kinds of what a citizen is used by or uses, in the order they are told, each with the start of its anchors. */
const USE_KINDS = [
  ['op-', 'Operations'],
  ['condition-', 'Conditions'],
  ['predicate-', 'Predicates'],
  ['function-', 'Functions'],
  ['type-', 'Types'],
  ['state-', 'States'],
];

/** The citizens that use one, and those it uses, by their anchors, each once. */
function usageOf(anchor, uses) {
  const once = (all) => [...new Set(all)];
  return { by: once(uses.filter((use) => use[1] === anchor).map((use) => use[0])), of: once(uses.filter((use) => use[0] === anchor).map((use) => use[1])) };
}

/** The operations that say a condition: who reaches, through it, what the condition names. */
const sayingIt = (anchor, uses) => (anchor.startsWith('condition-') ? usageOf(anchor, uses).by.filter((one) => one.startsWith('op-')) : []);

/** One citizen of a list: its name, which leads to it, its module, and the button that tells its own uses. A condition is told with the operations that say it. */
function usageItem(anchor, entryOf, uses) {
  const entry = entryOf(anchor) || { n: anchor };
  const name = (one) => (entryOf(one) || { n: one }).n;
  const said = sayingIt(anchor, uses);
  const through = said.length ? `<span class="m s">said by ${said.map((one) => `<a class="mono" href="#${esc(one)}">${esc(name(one))}</a>`).join(', ')}</span>` : '';
  // A citizen says the page it is on, which is its module; an operation is a page, and says the name of its module.
  const home = entry.ctx || (entry.a ? name(`module-${entry.a}`) : '');
  return `<li><a class="${anchor.startsWith('condition-') ? '' : 'mono'}" href="#${esc(anchor)}">${esc(entry.n)}</a> <span class="m s">${esc(home)}</span><button type="button" class="rb us" data-usage="${esc(anchor)}" title="Where it is used, and what it uses" aria-label="Where ${esc(entry.n)} is used, and what it uses">⇄</button>${through}</li>`;
}

/** A list of citizens, by kind, under what it is the list of; it says so when it is empty. */
function usageList(title, anchors, entryOf, uses) {
  const groups = USE_KINDS.map(([start, label]) => ({ label, of: anchors.filter((one) => one.startsWith(start)) })).filter((group) => group.of.length);
  const told = groups.map((group) => `<h4>${esc(group.label)} <span class="m">${group.of.length}</span></h4><ul>${group.of.map((one) => usageItem(one, entryOf, uses)).join('')}</ul>`).join('');
  return `<section><h3>${esc(title)} <span class="m">${anchors.length}</span></h3>${told || '<p class="m s">Nothing.</p>'}</section>`;
}

/** What the dialog of a citizen says: what it is, who uses it, and what it uses. */
function usageHtml(anchor, entryOf, uses) {
  const entry = entryOf(anchor) || { k: '', n: anchor };
  const { by, of } = usageOf(anchor, uses);
  return `<h2 id="usage-t"><span class="k">${esc(entry.k)}</span><a class="${anchor.startsWith('condition-') ? '' : 'mono'}" href="#${esc(anchor)}">${esc(entry.n)}</a></h2>
<div class="usage-lists">${usageList('Used by', by, entryOf, uses)}${usageList('Uses', of, entryOf, uses)}</div>`;
}
