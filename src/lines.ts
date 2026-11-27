// Where a citizen is written. Pure: from the text of a YAML file, the line of what is at a path
// in it. What does not parse, or leads nowhere, has none.
import { LineCounter, isNode, parseDocument } from 'yaml';

/** The 1-based line where the node at a path of the document starts. */
export type Lines = (...path: (string | number)[]) => number | undefined;

/** Where a path is written, as a citizen tells it: `boards/conditions.yml:12`, the file alone where no line is known. */
export type Place = (...path: (string | number)[]) => string;

const NOWHERE: Lines = () => undefined;

/** The lookup of the lines of a YAML text. */
export function linesOf(text: string): Lines {
  const counter = new LineCounter();
  try {
    const document = parseDocument(text, { lineCounter: counter });
    if (document.errors.length) return NOWHERE;
    return (...path) => {
      try {
        const node = path.length ? document.getIn(path, true) : document.contents;
        return isNode(node) && node.range ? counter.linePos(node.range[0]).line : undefined;
      } catch {
        return undefined;
      }
    };
  } catch {
    return NOWHERE;
  }
}

/** Where a file says things, given what is known of its lines. */
export const placeOf = (file: string, lines?: Lines): Place => (...path) => {
  const line = lines?.(...path);
  return line === undefined ? file : `${file}:${line}`;
};
