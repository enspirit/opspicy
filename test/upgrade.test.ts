// `opspicy upgrade`: a suite written for an earlier opspicy, rewritten in place in the form this
// one reads, as it was written otherwise; and nothing more to do once it is.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { readSuite } from '../src/files.ts';
import { upgraded } from '../src/upgrading.ts';
import { opspicy } from './command.ts';

/** The keeper of boards as opspicy 0.2 read it: its suite, each of the three files a list alone. */
function suiteOf02(): string {
  const root = mkdtempSync(join(tmpdir(), 'opspicy-'));
  cpSync(fileURLToPath(new URL('./boards/suite', import.meta.url)), root, { recursive: true });
  for (const key of ['areas', 'agents', 'backgrounds']) {
    const file = join(root, 'specification', `${key}.yml`);
    writeFileSync(file, stringify((parse(readFileSync(file, 'utf8')) as Record<string, unknown>)[key]));
  }
  return root;
}

test('a list alone is moved under its key, as it was written: its comments, its order and its quotes', () => {
  const text = '# The agents.\n- name: Visitor   # anybody\n  description: "Anybody."\n\n# Signed in.\n- name: Member\n  description: Somebody.\n  is: Visitor\n';
  assert.equal(upgraded(text, 'agents'), '# The agents.\n\nagents:\n  - name: Visitor # anybody\n    description: "Anybody."\n\n  # Signed in.\n  - name: Member\n    description: Somebody.\n    is: Visitor\n');
  // What is already a map, or not YAML, is left as it is.
  assert.equal(upgraded('agents:\n  - name: Visitor\n', 'agents'), null);
  assert.equal(upgraded('- [', 'agents'), null);
});

test('a suite of opspicy 0.2 is upgraded, reads, and is then left as it is: 0', async () => {
  const suite = suiteOf02();
  assert.match(readSuite(suite).problems.join('\n'), /a list alone is the form of opspicy 0\.2/);
  const once = await opspicy(['upgrade', suite]);
  assert.deepEqual([once.code, once.err], [0, '']);
  assert.match(once.out, /is upgraded:\n {2}specification\/areas\.yml: its list is now under "areas"[^\n]*\n {2}specification\/agents\.yml[^\n]*\n {2}specification\/backgrounds\.yml/);
  assert.deepEqual(readSuite(suite).problems, []);
  const upgradedAgents = readFileSync(join(suite, 'specification', 'agents.yml'), 'utf8');
  const twice = await opspicy(['upgrade', suite]);
  assert.deepEqual([twice.code, twice.out.trim()], [0, `${suite} is already in the form this opspicy reads: nothing to do.`]);
  assert.equal(readFileSync(join(suite, 'specification', 'agents.yml'), 'utf8'), upgradedAgents);
});

test('a directory that holds no specification is told so, and nothing is written: 2', async () => {
  const nowhere = mkdtempSync(join(tmpdir(), 'opspicy-'));
  const { code, err } = await opspicy(['upgrade', nowhere]);
  assert.deepEqual([code, err.trim()], [2, `${nowhere} holds no specification/: nothing to upgrade`]);
});
