// The documents lead where they say: every relative link of a Markdown file of the repository
// leads to a file that exists, and a heading it names is one that file has.
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const LINK = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?\s*\)/g;
const ELSEWHERE = /^[a-z][a-z0-9+.-]*:|^\/\//i;

/** The lines of a Markdown text that are prose: outside fenced blocks, and without their inline code. */
function prose(markdown: string): string[] {
  let fence = '';
  return markdown.split('\n').map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? '';
    if (mark && (!fence || mark.startsWith(fence))) fence = fence ? '' : mark;
    return fence || mark ? '' : line.replace(/`[^`]*`(?!\])/g, '');
  });
}

/** The address GitHub gives a heading: its text in lower case, without what is neither a letter, a digit, a space nor a hyphen, its spaces as hyphens. */
export const anchorOf = (heading: string): string => heading.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-');

/** The addresses of the headings of a Markdown text: those outside fenced blocks, their inline code kept as text. */
export function anchorsOf(markdown: string): string[] {
  const lines = markdown.split('\n');
  return prose(markdown).flatMap((line, at) => {
    const heading = line.startsWith('#') ? /^#{1,6}\s+(.*)$/.exec(lines[at] ?? '')?.[1] : undefined;
    return heading ? [anchorOf(heading.trim())] : [];
  });
}

/** The links of a document that lead nowhere, as a reader would be told. */
function brokenIn(file: string, markdown: string): string[] {
  return prose(markdown)
    .flatMap((line) => [...line.matchAll(LINK)].map((match) => match[1] ?? ''))
    .filter((target) => target && !ELSEWHERE.test(target))
    .flatMap((target) => {
      const [path = '', anchor] = target.split('#');
      const to = path ? join(dirname(file), decodeURI(path)) : file;
      if (!existsSync(join(root, to))) return [`${file}: (${target}) leads nowhere`];
      return anchor && !anchorsOf(readFileSync(join(root, to), 'utf8')).includes(anchor) ? [`${file}: (${target}) names a heading ${to} has not`] : [];
    });
}

test('every link of the documents leads somewhere, and to a heading that is there', () => {
  const files = globSync('**/*.md', { cwd: root, exclude: (name) => name === 'node_modules' });
  assert.ok(files.includes('README.md') && files.includes(join('doc', 'suite.md')));
  assert.deepEqual(files.flatMap((file) => brokenIn(file, readFileSync(join(root, file), 'utf8'))), []);
});

test('a heading has the address GitHub gives it, and a link that leads nowhere or to no heading is told', () => {
  assert.deepEqual(anchorsOf('# One\n```\n# not one\n```\n## The configuration: `config.ts`\n### Served with `--api`'), ['one', 'the-configuration-configts', 'served-with---api']);
  const here = join('doc', 'suite.md');
  assert.deepEqual(brokenIn(here, 'See [this](nowhere.md), [that](../README.md#no-such-heading) and [it](../README.md#status).'), [`${here}: (nowhere.md) leads nowhere`, `${here}: (../README.md#no-such-heading) names a heading README.md has not`]);
});
