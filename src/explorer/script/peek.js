// See where a link leads: the card that a link to a citizen or a page shows, after a moment of
// the pointer or at once with the keyboard. What it says is the index, and the formaldef is the
// one of the target's own row. The card never takes the pointer.

const peek = document.createElement('div');
peek.id = 'peek';
peek.hidden = true;
document.body.append(peek);

const byAnchor = new Map(entries.map((entry) => [entry.h, entry]));

/** How long the pointer rests on a link before the card shows. */
const REST = 260;
/** Where a link already says what it leads to: no card for a page there. */
const SAYS_ITSELF = 'tr.citizen, .nav, .crumb, .tools, #results';

/** The entry a link leads to, and the formaldef of its row; nothing for a link that is not to be shown. */
function peekTarget(link) {
  const element = document.getElementById(decodeURIComponent(link.getAttribute('href').slice(1)));
  if (!element) return null;
  if (element.matches('.page')) return link.closest(SAYS_ITSELF) ? null : { entry: byAnchor.get(element.id), formal: null };
  if (!element.matches('tr.citizen')) return null;
  const formal = formalOf(element);
  return { entry: byAnchor.get(aboutOf(element)), formal: formal && $('pre.elo', formal) };
}

/** Shows the card of a link, beside it. */
function showPeek(link) {
  const found = peekTarget(link);
  if (!found || !found.entry || link.closest('#results')) return;
  peek.innerHTML = peekHtml(found.entry, found.formal ? found.formal.innerHTML : '');
  peek.hidden = false;
  const at = peekPlace(link.getBoundingClientRect(), { width: peek.offsetWidth, height: peek.offsetHeight }, { width: innerWidth, height: innerHeight });
  peek.style.left = `${at.left + scrollX}px`;
  peek.style.top = `${at.top + scrollY}px`;
}

let timer;

/** Closes the card, and the wait for one. */
function hidePeek() {
  clearTimeout(timer);
  peek.hidden = true;
}

const linkOf = (event) => (event.target.closest ? event.target.closest('main a[href^="#"]') : null);

document.addEventListener('mouseover', (event) => {
  const link = linkOf(event);
  if (!link) return;
  clearTimeout(timer);
  timer = setTimeout(() => showPeek(link), REST);
});
document.addEventListener('mouseout', (event) => {
  if (linkOf(event)) hidePeek();
});
document.addEventListener('focusin', (event) => {
  const link = linkOf(event);
  if (link && link.matches(':focus-visible')) showPeek(link);
});
document.addEventListener('focusout', hidePeek);
addEventListener('scroll', hidePeek, { passive: true });
