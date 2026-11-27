// What the card of a link says and where it goes. Pure: the entry and the rectangles are given,
// nothing of the page is read, so a table of cases holds it outside a browser.

/** The card of an entry: its kind, its name, what it says, and its formaldef when it has one (already HTML, as its own row shows it: a formaldef holds no id, and nothing of it is rewritten here). */
function peekHtml(entry, formalHtml) {
  const said = entry.x ? `<p>${esc(entry.x)}</p>` : '';
  const formal = formalHtml ? `<pre class="elo">${formalHtml}</pre>` : '';
  return `<span class="k">${esc(entry.k)}</span><b>${esc(entry.n)}</b>${said}${formal}`;
}

/** Where the card goes, from the rectangle of the link, the size of the card and of the window: under the link, over it when there is no room, never out of the window. */
function peekPlace(link, card, view) {
  const gap = 8;
  const under = link.bottom + gap;
  const above = link.top - card.height - gap;
  const top = under + card.height > view.height && above > 0 ? above : under;
  const left = Math.max(gap, Math.min(link.left, view.width - card.width - 12));
  return { left, top };
}
