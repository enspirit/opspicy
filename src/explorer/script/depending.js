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

// The switch of the drawing of a module shows it in detail with no script. With it, the choice is
// that of every module, and is remembered.
const detailed = $$('.dep-detail-on');

function setDetailed(on) {
  for (const one of detailed) one.checked = on;
  local.set('opspicy.detailed', on);
}

for (const one of detailed) one.addEventListener('change', () => setDetailed(one.checked));
setDetailed(local.get('opspicy.detailed', false) === true);
