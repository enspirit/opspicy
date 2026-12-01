// The drawings of the Dependencies page: an area, an operation or a name that is pointed at, or
// reached by the keyboard, shows what it is joined to, and the rest steps back. The drawings read
// without this: every arc is there, and the tables under them say the same.

/** What an element of a drawing is joined by: the arcs of an area, the wires of an operation or of a name. */
function joinedTo(drawing, element) {
  const { area, dep } = element.dataset;
  return $$('[data-from]', drawing).filter((wire) => (area ? wire.dataset.from === area || wire.dataset.to === area : wire.dataset.from === dep || wire.dataset.to === dep));
}

/** Lights what an element is joined to, and what is at the other end; nothing, when no element is given. */
function lightDependencies(drawing, element) {
  for (const lit of $$('.lit', drawing)) lit.classList.remove('lit');
  drawing.classList.toggle('lighting', Boolean(element));
  if (!element) return;
  element.classList.add('lit');
  for (const wire of joinedTo(drawing, element)) {
    wire.classList.add('lit');
    for (const end of [wire.dataset.from, wire.dataset.to]) for (const other of $$('[data-area], [data-dep]', drawing)) if ((other.dataset.area || other.dataset.dep) === end) other.classList.add('lit');
  }
}

for (const drawing of $$('svg.dep')) {
  const pointed = (event) => event.target.closest('[data-area], [data-dep]');
  drawing.addEventListener('pointerover', (event) => lightDependencies(drawing, pointed(event)));
  drawing.addEventListener('pointerleave', () => lightDependencies(drawing, null));
  drawing.addEventListener('focusin', (event) => lightDependencies(drawing, pointed(event)));
  drawing.addEventListener('focusout', () => lightDependencies(drawing, null));
}
