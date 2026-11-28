// doc/derived.md says every rule opspicy derives a category by, and where its code is. What it
// names must be there: a function renamed or taken away without the page fails here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const at = (path: string): string => fileURLToPath(new URL(`../${path}`, import.meta.url));
const page = readFileSync(at('doc/derived.md'), 'utf8');

test('each rule of doc/derived.md says where its code is, and what it names there is there', () => {
  const rules = [...page.matchAll(/^### (.+)$/gm)].map((match) => match[1]);
  const codes = [...page.matchAll(/^- \*\*Code:\*\* (.+)$/gm)].map((match) => match[1] ?? '');
  assert.equal(codes.length, rules.length, 'a rule says where its code is');
  for (const line of codes) {
    // `name` and `other` in [`src/file.ts`](../src/file.ts): the names said before a link are in the file it leads to.
    const linked = [...line.matchAll(/(.*?)\[`[^`]*`\]\(\.\.\/([^)]+)\)/g)];
    assert.ok(linked.length, `${line}: leads to a file`);
    for (const [, before, file] of linked) {
      const text = readFileSync(at(file ?? ''), 'utf8');
      for (const [, name] of (before ?? '').matchAll(/`(\w+)`/g)) assert.match(text, new RegExp(`\\b${name}\\b`), `${name} in ${file}`);
    }
  }
});
