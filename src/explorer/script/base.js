// The script of the explorer's page, in parts: site.ts reads them one after the other into one
// function, so nothing here is global, and a part may name what another declares. The page reads
// without it: it adds the search, the formaldef at one click, the theme and the keys.
//
// This part is what every other uses: finding elements, text made safe, what the browser keeps.

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Any value, as text of the page. */
const esc = (value) => String(value).replace(/[&<>"']/g, (character) => ENTITIES[character]);
/** What an element says, on one line. */
const txt = (element) => (element ? element.textContent.replace(/\s+/g, ' ').trim() : '');

/** A store of the browser, read and written as JSON. One that refuses (a private window) is not an error: the page forgets. */
const keep = (area) => ({
  get(key, fallback) {
    try {
      const value = area.getItem(key);
      return value == null ? fallback : JSON.parse(value);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      area.setItem(key, JSON.stringify(value));
    } catch {
      /* refused: nothing is kept */
    }
  },
});

function storeOf(name) {
  try {
    return keep(window[name]);
  } catch {
    return keep({ getItem: () => null, setItem() {} });
  }
}

/** What outlives the tab: choices of how to read, never anything secret. */
const local = storeOf('localStorage');

/** What the address names: a page, or a row of one. */
const target = () => {
  const id = decodeURIComponent(location.hash.slice(1));
  return id ? document.getElementById(id) : null;
};

/** The page shown: the one the address names or holds, the overview when it names none. */
const currentPage = () => {
  const named = target();
  return (named && named.closest('.page')) || $('#home');
};
