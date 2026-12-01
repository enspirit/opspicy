// "Where is it used": the ⇄ of a row opens a dialog that says who uses its citizen and what it
// uses, in every module, by kind. Each name leads to its citizen, and its own ⇄ tells its uses in
// turn, without leaving the dialog. What it says is `#uses` of the document, which is derived
// from the formaldefs (depending.ts), and the index.

const USES = JSON.parse(($('#uses') || { textContent: '[]' }).textContent);
/** The citizens that use another, or are used by one: those a row has a ⇄ for. */
const IN_USE = new Set(USES.flatMap((use) => [use[0], use[1]]));

const usage = document.createElement('dialog');
usage.id = 'usage';
usage.setAttribute('aria-labelledby', 'usage-t');
document.body.append(usage);

ROW_TOOLS.push((_row, about) => (IN_USE.has(about) ? `<button type="button" class="rb us" data-usage="${esc(about)}" title="Where it is used, and what it uses" aria-label="Where it is used, and what it uses">⇄</button>` : ''));

/** Opens the dialog on a citizen, or says another in it when it is open. */
function showUsage(anchor) {
  usage.innerHTML = `${usageHtml(anchor, (one) => byAnchor.get(one), USES)}<div class="bar"><button type="button" class="tb" value="cancel">Close</button></div>`;
  if (!usage.open) usage.showModal();
  usage.scrollTop = 0;
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-usage]');
  if (button) showUsage(button.dataset.usage);
  // A name leads to its citizen: the dialog steps aside. So does a click beside it.
  else if (event.target.closest('#usage a, #usage button[value=cancel]') || event.target === usage) usage.close();
});
