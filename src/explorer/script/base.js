// The script of the explorer's page, in parts: site.ts reads them one after the other into one
// function, so nothing here is global, and a part may name what another declares. The page reads
// without it: it adds the search, the filter, the formaldef at one click, the notes, the theme
// and the keys.
//
// This part is what every other uses: finding elements, text made safe, what the browser keeps.

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Any value, as text of the page. */
const esc = (value) => String(value).replace(/[&<>"']/g, (character) => ENTITIES[character]);
/** What an element says, on one line. */
const txt = (element) => (element ? element.textContent.replace(/\s+/g, ' ').trim() : '');

/** Whether a value is a record: an object with names, and not a list. */
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** A value read back from the browser, when it is a text; nothing otherwise. What a store gives back was written by a page, and not always by this one. */
const asText = (value) => (typeof value === 'string' ? value : '');

/** A store of the browser, read and written as JSON. One that refuses (a private window, a store that is full) is not an error: the page forgets, and `set` says whether it kept. */
const keep = (module) => ({
  get(key, fallback) {
    try {
      const value = module.getItem(key);
      return value == null ? fallback : JSON.parse(value);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      module.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
});

function storeOf(name) {
  try {
    return keep(window[name]);
  } catch {
    return keep({
      getItem: () => null,
      setItem() {
        throw new Error('this browser has no such store for this page');
      },
    });
  }
}

/** What outlives the tab: choices of how to read, never anything secret. */
const local = storeOf('localStorage');

/** Says something for a moment, at the foot of the window: a longer one for what must not be missed. */
function toast(message, moment = 1800) {
  let said = $('#toast');
  if (!said) {
    said = document.createElement('div');
    said.id = 'toast';
    said.setAttribute('role', 'status');
    document.body.append(said);
  }
  said.textContent = message;
  said.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    said.hidden = true;
  }, moment);
}

/** Copies a text, and says so; where the browser refuses, says what to do instead. */
async function copy(text, said = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(said);
  } catch {
    toast('Copy was refused: select the text and copy it');
  }
}

/** What an address names (`#type-Board`): a page, or a row of one. One that cannot be read (`#%`) names nothing, as one nothing has. */
const elementAt = (hash) => {
  try {
    const id = decodeURIComponent(hash.slice(1));
    return id ? document.getElementById(id) : null;
  } catch {
    return null;
  }
};

/** What the address of the page names. */
const target = () => elementAt(location.hash);

/** The page shown: the one the address names or holds, the overview when it names none. */
const currentPage = () => {
  const named = target();
  return (named && named.closest('.page')) || $('#home');
};
