// Elo's grammar for highlight.js says no types of its own: it is a function highlight.js registers.
declare module '@enspirit/highlightjs-elo' {
  import type { LanguageFn } from 'highlight.js';
  const grammar: LanguageFn;
  export default grammar;
}
