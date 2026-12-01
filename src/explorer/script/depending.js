// The drawings of what the modules depend on, on the Dependency analysis page and on the page of each module:
// a module, an operation or a name that is pointed at, or reached by the keyboard, shows what it is
// joined to, and the rest steps back. The drawings read without this: every arc is there.

/** What an element of a drawing is joined by: the arcs of a module, the wires of an operation or of a name. */
function joinedTo(drawing, element) {
  const { module, dep } = element.dataset;
  return $$('[data-from]', drawing).filter((wire) => (module ? wire.dataset.from === module || wire.dataset.to === module : wire.dataset.from === dep || wire.dataset.to === dep));
}

/** Lights what an element is joined to, and what is at the other end; nothing, when no element is given. */
function lightDependencies(drawing, element) {
  for (const lit of $$('.lit', drawing)) lit.classList.remove('lit');
  drawing.classList.toggle('lighting', Boolean(element));
  if (!element) return;
  element.classList.add('lit');
  for (const wire of joinedTo(drawing, element)) {
    wire.classList.add('lit');
    for (const end of [wire.dataset.from, wire.dataset.to]) for (const other of $$('[data-module], [data-dep]', drawing)) if ((other.dataset.module || other.dataset.dep) === end) other.classList.add('lit');
  }
}

for (const drawing of $$('svg.dep')) {
  const pointed = (event) => event.target.closest('[data-module], [data-dep]');
  drawing.addEventListener('pointerover', (event) => lightDependencies(drawing, pointed(event)));
  drawing.addEventListener('pointerleave', () => lightDependencies(drawing, null));
  drawing.addEventListener('focusin', (event) => lightDependencies(drawing, pointed(event)));
  drawing.addEventListener('focusout', () => lightDependencies(drawing, null));
}

// The kinds of citizens a drawing shows: in the menu of the heading over each drawing of citizens
// (the three dots), a box to tick for each
// part it has (State, Predicates, Functions, Conditions, Types, Operations). A kind that is not
// ticked is hidden with every wire that ends at it, and so is a citizen that no wire joins any
// more; what is left is placed again, as diagrams.ts placed the whole, from what the drawing says
// of how it is placed (`data-places`). The choice is that of every drawing, and is remembered.

const HIDDEN = 'opspicy.hidden';
const KINDS = ['state', 'predicate', 'function', 'condition', 'type', 'operation'];
const citizensDrawn = $$('svg.dep[data-places]');
const round = (value) => String(Math.round(value * 10) / 10);
const asList = (value) => (Array.isArray(value) ? value.filter((one) => typeof one === 'string') : []);
/** Moves a part of a drawing down by so much, from where it was drawn. */
const moved = (element, by) => (Math.abs(by) < 0.05 ? element.removeAttribute('transform') : element.setAttribute('transform', `translate(0,${round(by)})`));
const gone = (element, on) => element.classList.toggle('gone', on);

/** The wires of a drawing that are left when some kinds are hidden: those whose two ends are still shown. */
function wiresLeft(drawing, hidden) {
  const kind = new Map($$('.dep-row', drawing).map((row) => [row.dataset.dep, row.parentNode.dataset.kind]));
  return $$('.dep-wire', drawing).filter((wire) => {
    const left = !hidden.has(kind.get(wire.dataset.from)) && !hidden.has(kind.get(wire.dataset.to));
    gone(wire, !left);
    return left;
  });
}

/** The rows of a box that a wire still joins, placed one under the other from `top`, part by part; gives where the box ends, and says where each row is. */
function boxPlaced(box, top, joined, y, { line, head, part }) {
  const by = top - Number($('.dep-box', box).getAttribute('y'));
  let at = top + head;
  for (const partition of $$('.dep-partition', box)) {
    const rows = $$('.dep-row', partition).filter((row) => !gone(row, !joined.has(row.dataset.dep)));
    gone(partition, !rows.length);
    if (!rows.length) continue;
    const partBy = at - Number($('.dep-rule', partition).getAttribute('y1'));
    moved(partition, partBy - by);
    rows.forEach((row, n) => {
      const middle = at + part + n * line + line / 2;
      moved(row, middle - line / 2 - Number($('.dep-hit', row).getAttribute('y')) - partBy);
      y.set(row.dataset.dep, middle);
    });
    at += part + rows.length * line;
  }
  gone(box, at === top + head);
  if (at === top + head) return top;
  moved(box, by);
  $('.dep-box', box).setAttribute('height', round(at + 7 - top));
  return at + 7;
}

/** A wire, drawn again between where its two ends now are: as wide as it is long, down at the right, up at the left. */
function wireDrawn(wire, y, { left, wide }) {
  const [from, to] = [y.get(wire.dataset.from), y.get(wire.dataset.to)];
  const [side, x] = wire.classList.contains('against') ? [-1, left] : [1, left + wide];
  const out = (14 + 8 * Math.sqrt(Math.abs(to - from))) * side;
  $('.wire', wire).setAttribute('d', `M${round(x)},${round(from)} C${round(x + out)},${round(from)} ${round(x + out)},${round(to)} ${round(x + 7 * side)},${round(to)}`);
  $('.tip', wire).setAttribute('d', `M${round(x)},${round(to)} l${7 * side},-3.5 v7 z`);
}

/** A drawing of citizens, with some kinds hidden: what is left, placed again, and each count that of the citizens still shown. */
function hideKinds(drawing, hidden) {
  const [left, wide, line, head, part, gap] = drawing.dataset.places.split(' ').map(Number);
  const wires = wiresLeft(drawing, hidden);
  const joined = new Set(wires.flatMap((wire) => [wire.dataset.from, wire.dataset.to]));
  const y = new Map();
  let top = 4;
  for (const box of $$('.dep-module', drawing)) {
    const end = boxPlaced(box, top, joined, y, { line, head, part });
    if (end !== top) top = end + gap;
  }
  for (const wire of wires) wireDrawn(wire, y, { left, wide });
  for (const row of $$('.dep-row:not(.gone)', drawing)) {
    const count = $('.dep-count', row);
    if (count) count.textContent = wires.filter((wire) => wire.dataset.to === row.dataset.dep).length || '';
  }
  const box = drawing.getAttribute('viewBox').split(' ');
  drawing.setAttribute('viewBox', `0 0 ${box[2]} ${round(Math.max(top - gap, 4) + 4)}`);
}

/** The kinds that are hidden, as they were chosen: every drawing shows the others, and every box says so. */
function setHidden(kinds) {
  const hidden = new Set(kinds.filter((kind) => KINDS.includes(kind)));
  for (const drawing of citizensDrawn) hideKinds(drawing, hidden);
  for (const box of $$('.dep-kinds input')) box.checked = !hidden.has(box.value);
  local.set(HIDDEN, [...hidden]);
}

/** The boxes of a drawing, over it: one for each part it has, which says how many citizens it is. */
function kindsOf(drawing) {
  const boxes = KINDS.map((kind) => {
    const rows = $$(`.dep-partition[data-kind="${kind}"] .dep-row`, drawing);
    return rows.length ? `<label><input type="checkbox" value="${kind}" checked>${esc(txt($('.dep-part', rows[0].parentNode)))} <span class="m">${rows.length}</span></label>` : '';
  });
  const bar = document.createElement('div');
  bar.className = 'dep-kinds';
  bar.innerHTML = `<span class="m">Show</span>${boxes.join('')}`;
  return bar;
}

/** The menu of the heading over a drawing, made when the document wrote none: a drawing that has no switch has one only for its kinds. */
function menuOver(drawing) {
  const mode = drawing.closest('.dep-mode');
  if (!$('.dep-options', mode)) $('.group', mode).insertAdjacentHTML('beforeend', '<details class="dep-menu"><summary title="What the drawing shows" aria-label="What the drawing shows">⋯</summary><div class="dep-options"></div></details>');
  return $('.dep-options', mode);
}

for (const drawing of citizensDrawn) menuOver(drawing).append(kindsOf(drawing));

// A menu steps aside at a click beside it, and at Esc, which gives the keyboard back to its button.
document.addEventListener('click', (event) => {
  for (const menu of $$('.dep-menu[open]')) if (!menu.contains(event.target)) menu.open = false;
});
document.addEventListener('keydown', (event) => {
  const menu = event.key === 'Escape' && event.target.closest && event.target.closest('.dep-menu[open]');
  if (!menu) return;
  menu.open = false;
  $('summary', menu).focus();
});

// A box that changes says one kind: the others stay as they were chosen, those this drawing has no part of among them.
document.addEventListener('change', (event) => {
  const box = event.target.closest('.dep-kinds input');
  if (box) setHidden([...asList(local.get(HIDDEN, [])).filter((kind) => kind !== box.value), ...(box.checked ? [] : [box.value])]);
});

// Nothing hidden is the drawing as it was written: it is left as it is.
if (asList(local.get(HIDDEN, [])).length) setHidden(asList(local.get(HIDDEN, [])));

// The switch of a drawing of modules shows it in detail with no script. With it, the choice is
// that of every drawing, and is remembered.
const detailed = $$('.dep-detail-on');

function setDetailed(on) {
  for (const one of detailed) one.checked = on;
  local.set('opspicy.detailed', on);
}

for (const one of detailed) one.addEventListener('change', () => setDetailed(one.checked));
setDetailed(local.get('opspicy.detailed', false) === true);
