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
import { boardsSuite } from './system.ts';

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
  // Nothing to look at in this one; what no file shows is told, once.
  assert.doesNotMatch(once.out, /To look at/);
  assert.match(once.out, /\n\nAnd what no file shows:\n {2}`opspicy` alone now says how it is used[^\n]*\n {2}After an example, every state that changed must be one the operation controls[^\n]*\n {2}The explorer goes by the name[^\n]*\n\nCHANGELOG\.md says everything that changed\.\n$/);
  assert.deepEqual(readSuite(suite).problems, []);
  const upgradedAgents = readFileSync(join(suite, 'specification', 'agents.yml'), 'utf8');
  const twice = await opspicy(['upgrade', suite]);
  assert.deepEqual([twice.code, twice.out.trim()], [0, `${suite} is already in the form this opspicy reads: nothing to rewrite.`]);
  assert.equal(readFileSync(join(suite, 'specification', 'agents.yml'), 'utf8'), upgradedAgents);
});

test('what it cannot decide is found and told: a counterexample whose input is not of its type, a description that was a value of the world', async () => {
  const suite = suiteOf02();
  const world = join(suite, 'specification', 'world.yml');
  writeFileSync(world, `description: kept as a value\n${readFileSync(world, 'utf8')}`);
  const created = join(suite, 'specification', 'boards', 'operations', 'CreateBoard.yml');
  writeFileSync(created, readFileSync(created, 'utf8').replace("input: { name: '  ' }", 'input: { name: 3 }'));
  const { code, out } = await opspicy(['upgrade', suite]);
  assert.equal(code, 0, out);
  assert.match(out, /\n\nTo look at, which it cannot decide:\n {2}specification\/world\.yml: its "description" was a value of the world;[^\n]*\n {2}specification\/boards\/operations\/CreateBoard\.yml: counterexample "the name is blank": its input is not a BoardGiven \(\.name: expected String, got number\): correct it, or say `for: BoardGiven` where that is what it shows\n/);
  // Run again, the counterexample is still told, until it is corrected; the world, once.
  const twice = await opspicy(['upgrade', suite]);
  assert.match(twice.out, /CreateBoard\.yml: counterexample "the name is blank"/);
  assert.doesNotMatch(twice.out, /world\.yml|And what no file shows/);
});

test('a directory that holds no specification is told so, and nothing is written: 2', async () => {
  const nowhere = mkdtempSync(join(tmpdir(), 'opspicy-'));
  const { code, err } = await opspicy(['upgrade', nowhere]);
  assert.deepEqual([code, err.trim()], [2, `${nowhere} holds no specification/: nothing to upgrade`]);
});

/** The keeper of boards as opspicy 0.3 read it: the routes of the state and the relations apart, an item read by a function, a link by the name of its state. */
const suiteOf03 = (): string =>
  boardsSuite({
    'specification/state.yml': [
      '# What the keeper keeps.',
      'state:',
      '  - name: boards',
      '    description: >-',
      '      The boards who looks sees,',
      '      each with its name.',
      '    formaldef: GET /api/boards -> Boards # all of them',
      '',
      '# Behind the front door.',
      'relations:',
      '  - name: boards',
      '    description: The boards as they are kept.',
      '    table: boards',
      '    key: [id]',
      '    attributes: [name, owner_id, made_at, changed_at, filter_json, shared, position, archived_at, colour]',
      '',
      '  # Who signs in.',
      '  - name: users',
      '    description: The accounts.',
      '    table: users',
      '    key: [email]',
      '    attributes: [name]',
      '',
    ].join('\n'),
    'specification/boards/functions.yml': '# What is read of the boards.\n\n# One of them.\n- name: board(id)\n  description: The board of this number.\n  formaldef: first(filter(boards, b ~> b.id == id))\n\n# All of them.\n- name: names\n  description: Their names.\n  formaldef: >-\n    map(boards,\n      b ~> b.name)\n',
    'specification/boards/operations/RenameBoard.yml': readFileSync(fileURLToPath(new URL('./boards/suite/specification/boards/operations/RenameBoard.yml', import.meta.url)), 'utf8').replace('output: Board\n', 'output: Board\ncontrols:   [boards]  # what it renames\n'),
  });

test('a suite of opspicy 0.3 is upgraded: its state is one, which a route and a table observe, a collection says its item, and a link says what it meant', async () => {
  const suite = suiteOf03();
  const at = (file: string): string => readFileSync(join(suite, 'specification', file), 'utf8');
  assert.match(readSuite(suite).problems.join('\n'), /state\.yml: "relations" is no longer a list of its own[^\n]*`opspicy upgrade` rewrites\nstate\.yml: state "boards": its route is said as "web"/);
  const once = await opspicy(['upgrade', suite]);
  assert.deepEqual([once.code, once.err], [0, '']);
  // Each file is as it was written otherwise: its comments, its long lists in their line. Of state.yml, a folded text is folded again.
  assert.equal(at('state.yml'), [
    '# What the keeper keeps.',
    'state:',
    '  - name: boards',
    '    description: >-',
    '      The boards who looks sees, each with its name.',
    '    item: board(id)',
    '    web: GET /api/boards -> Boards # all of them',
    '    db:',
    '      table: boards',
    '      attributes: [name, owner_id, made_at, changed_at, filter_json, shared, position, archived_at, colour]',
    '',
    '  # Who signs in.',
    '  - name: users',
    '    description: The accounts.',
    '    item: user(email)',
    '    db:',
    '      table: users',
    '      attributes: [name]',
    '',
  ].join('\n'));
  assert.equal(at('boards/functions.yml'), '# What is read of the boards.\n\n# All of them.\n- name: names\n  description: Their names.\n  formaldef: >-\n    map(boards,\n      b ~> b.name)\n');
  assert.match(at('boards/operations/RenameBoard.yml'), /^controls: {3}\[boards, boards\(\*\)\] {2}# what it renames$/m);
  assert.deepEqual(readSuite(suite).problems, []);
  assert.match(once.out, /is upgraded:\n {2}specification\/state\.yml: each state says what observes it[^\n]*\n {2}specification\/boards\/functions\.yml: "board" is said by the state, as the item of a collection\n {2}specification\/boards\/operations\/RenameBoard\.yml: what it monitors and controls of a collection is said as it was meant, the collection and every item of it\n/);
  assert.match(once.out, /\n\nTo look at, which it cannot decide:\n {2}specification\/state\.yml: state "users": its item is called "user", after its name:[^\n]*\n\nAnd what no file shows:\n {2}What an example alone also shows[^\n]*\n {2}What the database shows is the state[^\n]*\n {2}What changed is named as narrowly as it is seen[^\n]*\n\nCHANGELOG\.md says everything that changed\.\n$/);
  // What a suite of 0.2 is told is not told a suite of 0.3.
  assert.doesNotMatch(once.out, /`opspicy` alone now says how it is used/);
  const twice = await opspicy(['upgrade', suite]);
  assert.deepEqual([twice.code, twice.out.trim()], [0, `${suite} is already in the form this opspicy reads: nothing to rewrite.`]);
});

test('what it cannot decide of a state is told: an item it had to name, one the table knows by something else, a state that says none', async () => {
  const state = [
    'state:',
    '  - name: me',
    '    description: Who looks.',
    '    formaldef: GET /api/me',
    '  - name: boards',
    '    description: The boards.',
    '    formaldef: GET /api/boards -> Boards',
    '  - name: cards',
    '    description: The cards.',
    '    formaldef: GET /api/cards',
    'relations:',
    '  - name: boards',
    '    description: The boards as they are kept.',
    '    table: boards',
    '    key: [board_id]',
    '    attributes: [name]',
    '  - name: cards',
    '    description: The cards as they are kept.',
    '    table: cards',
    '    key: [id]',
    '    attributes: []',
    '',
  ].join('\n');
  // A function that reads a card otherwise than by its key is not the item of the cards, and keeps its name.
  const functions = '- name: board(number)\n  description: The board of this number.\n  formaldef: find(boards | [], b ~> number == b.id)\n- name: card(id)\n  description: The first card.\n  formaldef: first(cards)\n';
  const suite = boardsSuite({ 'specification/state.yml': state, 'specification/boards/functions.yml': functions });
  const { out } = await opspicy(['upgrade', suite]);
  const written = parse(readFileSync(join(suite, 'specification', 'state.yml'), 'utf8')) as { state: Record<string, unknown>[] };
  assert.deepEqual(written.state.map((one) => [one.name, one.item, one.db]), [['me', undefined, undefined], ['boards', 'board(id)', { table: 'boards', key: ['board_id'], attributes: ['name'] }], ['cards', 'cardKept(id)', { table: 'cards', attributes: [] }]]);
  assert.equal(readFileSync(join(suite, 'specification', 'boards', 'functions.yml'), 'utf8'), '- name: card(id)\n  description: The first card.\n  formaldef: first(cards)\n');
  for (const told of [/state "boards": its item is known by its id, and its rows by their board_id: "db" says, as its "key", the columns that hold the id of the item/, /state "cards": its item is called "cardKept", after its name: call it as the suite would/, /"me" says no item, and is read whole: one that is a collection says what an item of it is known by, as in `item: board\(id\)`/]) assert.match(out, told);
  assert.deepEqual(readSuite(suite).problems, []);
});
