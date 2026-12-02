// `opspicy upgrade`: a suite written for an earlier opspicy, rewritten in place in the form this
// one reads, as it was written otherwise; and nothing more to do once it is.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { readSuite } from '../src/files.ts';
import { sentencesLong } from '../src/upgrading-sentences.ts';
import { upgraded } from '../src/upgrading.ts';
import { opspicy } from './command.ts';
import { boardsSuite } from './system.ts';

/**
 * The keeper of boards as opspicy 0.6 read it: its areas described by areas.yml, `_shared` among
 * them, and its state said by one state.yml, of no area. With some of its files written otherwise.
 */
function suiteOf06(changes: Record<string, string> = {}): string {
  const root = boardsSuite({
    'specification/system.yml': null,
    'specification/boards/state.yml': null,
    'specification/areas.yml': 'description: |\n  What every area says, and the boards.\nareas:\n  # Listed first, and read last.\n  - name: boards\n    description: The boards.\n  - name: _shared\n    description: What every area says.\n',
    'specification/state.yml': '# What the keeper keeps.\ndescription: The boards, and nothing else.\nstate:\n  # All of them.\n  - name: boards\n    description: The boards who looks sees.\n    item: board(id)\n    web: GET /api/boards -> Boards\n',
  });
  renameSync(join(root, 'specification', 'shared'), join(root, 'specification', '_shared'));
  for (const [file, text] of Object.entries(changes)) if (text !== null) writeFileSync(join(root, file), text);
  return root;
}

/** The keeper of boards as opspicy 0.2 read it: its suite, each of the three files a list alone. */
function suiteOf02(): string {
  const root = suiteOf06();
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
  assert.match(once.out, /is upgraded:\n {2}specification\/agents\.yml: its list is now under "agents"[^\n]*\n {2}specification\/backgrounds\.yml[^\n]*\n {2}specification\/system\.yml: it lists the modules of the system, as its "modules", in the order they are read: _shared, boards\n/);
  // What no file shows is told, once: of each form it was rewritten from.
  assert.match(once.out, /\n\nAnd what no file shows:\n {2}`opspicy` alone now says how it is used[^\n]*\n {2}A case checks what its clauses say[^\n]*\n {2}The explorer goes by the name[^\n]*\n {2}The modules are read in the order system\.yml lists them[^\n]*\n {2}`_shared` is a module as any other[^\n]*\n {2}The explorer calls a module what it called an area[^\n]*\n {2}Five pages of the explorer are titled and addressed as its menu names them[^\n]*\n\nCHANGELOG\.md says everything that changed\.\n$/);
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
  assert.match(out, /\n\nTo look at, which it cannot decide:\n {2}specification\/world\.yml: its "description" was a value of the world;[^\n]*\n(?: {2}specification\/_shared\/state\.yml[^\n]*\n)+ {2}specification\/boards\/operations\/CreateBoard\.yml: counterexample "the name is blank": its input is not a BoardGiven \(\.name: expected String, got number\): correct it, or say `for: BoardGiven` where that is what it shows\n/);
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
  suiteOf06({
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
  const once = await opspicy(['upgrade', suite]);
  assert.deepEqual([once.code, once.err], [0, '']);
  // Each state is as it was written otherwise: its comments, its long lists in their line; a folded text is folded again.
  // It is said by the module that keeps it: the boards, which the words of `boards` read, by `boards`; the accounts, which nothing reads, by the first.
  assert.equal(at('boards/state.yml'), [
    '# What the keeper keeps.',
    '',
    '- name: boards',
    '  description: >-',
    '    The boards who looks sees, each with its name.',
    '  item: board(id)',
    '  web: GET /api/boards -> Boards # all of them',
    '  db:',
    '    table: boards',
    '    attributes: [name, owner_id, made_at, changed_at, filter_json, shared, position, archived_at, colour]',
    '',
  ].join('\n'));
  assert.equal(at('_shared/state.yml'), ['# Who signs in.', '- name: users', '  description: The accounts.', '  item: user(email)', '  db:', '    table: users', '    attributes: [name]', ''].join('\n'));
  assert.equal(existsSync(join(suite, 'specification', 'state.yml')), false);
  assert.equal(at('boards/functions.yml'), '# What is read of the boards.\n\n# All of them.\n- name: names\n  description: Their names.\n  formaldef: >-\n    map(boards,\n      b ~> b.name)\n');
  // The key that said what it controls is removed, and the rest of the file is kept.
  assert.equal(at('boards/operations/RenameBoard.yml').includes('controls'), false);
  assert.deepEqual(readSuite(suite).problems, []);
  assert.match(once.out, /is upgraded:\n {2}specification\/state\.yml: each state says what observes it[^\n]*\n {2}specification\/boards\/functions\.yml: "board" is said by the state, as the item of a collection\n {2}specification\/boards\/operations\/RenameBoard\.yml: "monitors" and "controls" are removed: what its clauses read is derived from them, and nothing says what it changes\n/);
  assert.match(once.out, /\n\nTo look at, which it cannot decide:\n {2}specification\/state\.yml: state "users": its item is called "user", after its name:[^\n]*\n/);
  assert.match(once.out, /\n\nAnd what no file shows:\n {2}What an example alone also shows[^\n]*\n {2}What the database shows[^\n]*\n {2}What an operation changed is not checked[^\n]*\n {2}The modules are read in the order[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*\n\nCHANGELOG\.md says everything that changed\.\n$/);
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
  const suite = suiteOf06({ 'specification/state.yml': state, 'specification/boards/functions.yml': functions });
  const { out } = await opspicy(['upgrade', suite]);
  const written = ['_shared', 'boards'].flatMap((module) => parse(readFileSync(join(suite, 'specification', module, 'state.yml'), 'utf8')) as Record<string, unknown>[]);
  assert.deepEqual(written.map((one) => [one.name, one.item, one.db]), [['me', undefined, undefined], ['boards', 'board(id)', { table: 'boards', key: ['board_id'], attributes: ['name'] }], ['cards', 'cardKept(id)', { table: 'cards', attributes: [] }]]);
  assert.equal(readFileSync(join(suite, 'specification', 'boards', 'functions.yml'), 'utf8'), '- name: card(id)\n  description: The first card.\n  formaldef: first(cards)\n');
  for (const told of [/state "boards": its item is known by its id, and its rows by their board_id: "db" says, as its "key", the columns that hold the id of the item/, /state "cards": its item is called "cardKept", after its name: call it as the suite would/, /"me" says no item, and is read whole: one that is a collection says what an item of it is known by, as in `item: board\(id\)`/]) assert.match(out, told);
  assert.deepEqual(readSuite(suite).problems, []);
});

test('a suite of opspicy 0.6 is upgraded: its areas are the modules of system.yml, in the order they were read, and each says the state it keeps', async () => {
  const suite = suiteOf06();
  const at = (file: string): string => readFileSync(join(suite, 'specification', file), 'utf8');
  assert.match(readSuite(suite).problems.join('\n'), /^areas\.yml is no longer read: [^\n]*`opspicy upgrade` rewrites\nstate\.yml is no longer read: [^\n]*`opspicy upgrade` rewrites$/m);
  const once = await opspicy(['upgrade', suite]);
  assert.deepEqual([once.code, once.err], [0, '']);
  // The modules are in the order the areas were read, `_shared` first, whatever the order areas.yml had them in: each as it was written.
  assert.equal(at('system.yml'), '# What every area says, and the boards.\nmodules:\n  - name: _shared\n    description: What every area says.\n  # Listed first, and read last.\n  - name: boards\n    description: The boards.\n');
  // The one state is read by a condition of `_shared` and by the operations of `boards`, and by the words of neither: it is put in the first, and told.
  assert.equal(at('_shared/state.yml'), '# What the keeper keeps.\n\n# The boards, and nothing else.\n\n# All of them.\n- name: boards\n  description: The boards who looks sees.\n  item: board(id)\n  web: GET /api/boards -> Boards\n');
  assert.deepEqual(['areas.yml', 'state.yml'].map((file) => existsSync(join(suite, 'specification', file))), [false, false]);
  assert.deepEqual(readSuite(suite).problems, []);
  assert.deepEqual(readSuite(suite).model.modules.map((one) => one.name), ['_shared', 'boards']);
  assert.match(once.out, /is upgraded:\n {2}specification\/system\.yml: it lists the modules of the system, as its "modules", in the order they are read: _shared, boards\n {2}specification\/areas\.yml: its areas are the modules of system\.yml, and it is removed\n {2}specification\/_shared\/state\.yml: the module keeps "boards", which state\.yml said\n {2}specification\/state\.yml: each of its states is said by the module that keeps it, and it is removed\n/);
  assert.match(once.out, /\n\nTo look at, which it cannot decide:\n {2}specification\/system\.yml: what areas\.yml said as its description is a comment above "modules"[^\n]*\n {2}specification\/_shared\/state\.yml: state "boards" is read by _shared and boards: it is put in _shared, the first of them: move it to the state\.yml of the module that keeps it\n {2}specification\/_shared\/state\.yml: what state\.yml said as its description is a comment above it[^\n]*\n\nAnd what no file shows:\n {2}The modules are read in the order system\.yml lists them/);
  // What a suite of an earlier form is told is not told a suite of 0.6.
  assert.doesNotMatch(once.out, /`opspicy` alone now says how it is used|What the database shows/);
  const twice = await opspicy(['upgrade', suite]);
  assert.deepEqual([twice.code, twice.out.trim()], [0, `${suite} is already in the form this opspicy reads: nothing to rewrite.`]);
});

test('a state goes to the one module whose words read it, by its name or by its item; and system.yml keeps what it said', async () => {
  const suite = suiteOf06({
    'specification/system.yml': '# The keeper.\nname: Keeper # of boards\ndescription: It keeps boards.\n',
    'specification/state.yml': 'state:\n  - name: boards\n    description: The boards who looks sees.\n    item: board(id)\n    web: GET /api/boards -> Boards\n\n  - name: me\n    description: Who looks.\n    web: GET /api/me\n',
    'specification/boards/predicates.yml': '- name: seesBoard(id)\n  description: There is a board of this number, as the boards say.\n  formaldef: board(id) != null\n',
    'specification/_shared/predicates.yml': '- name: signedIn\n  description: Who looks is signed in, and sees boards.\n  formaldef: me != null\n',
  });
  const { out } = await opspicy(['upgrade', suite]);
  const at = (file: string): string => readFileSync(join(suite, 'specification', file), 'utf8');
  assert.equal(at('system.yml'), '# The keeper.\nname: Keeper # of boards\ndescription: It keeps boards.\n# What every area says, and the boards.\nmodules:\n  - name: _shared\n    description: What every area says.\n  # Listed first, and read last.\n  - name: boards\n    description: The boards.\n');
  assert.equal(at('boards/state.yml'), '- name: boards\n  description: The boards who looks sees.\n  item: board(id)\n  web: GET /api/boards -> Boards\n');
  assert.equal(at('_shared/state.yml'), '- name: me\n  description: Who looks.\n  web: GET /api/me\n');
  assert.doesNotMatch(out, /move it to the state\.yml/);
  assert.deepEqual(readSuite(suite).problems, []);
  assert.deepEqual(readSuite(suite).model.state.map((one) => [one.module, one.name]), [['_shared', 'me'], ['boards', 'boards']]);
});

/** An operation as opspicy 0.7 read it: its sentences say their formaldef after them, some with a mark, one in a block, one in a line. */
const OPERATION_07 = [
  'name: RenameBoard',
  'description: A member gives a board another name.',
  'agent: Member',
  'entry: PUT /api/boards/:id',
  'input: BoardRenamed',
  'DomPre:',
  '  - (x) the board has another name: board(input.id).name != input.name   # of the board there is',
  'DomPost:',
  '  - the board has the name given: >-',
  '      board(input.id).name',
  '        == input.name',
  'ReqPre:',
  '  - (x) the requester is signed in',
  '  # Of a board that is there.',
  '  - "(x) the board is known: to the member": "!isBlank(input.name)"',
  '  - ( ) the name is no insult',
  '  - name: short',
  '    description: the name is short',
  '    formaldef: length(input.name) < 99',
  'ReqPost:',
  '  - { "(+) no: other board moved": "count(boards) == count(old.boards)" }',
  'ReqTrig:',
  '  - ( ) a board has no name: board(input.id).name == null',
  'examples:',
  '  - when: a member renames a board',
  '    given: test/base, as member',
  '    input: { id: 1, name: Bills }',
  '    then: 200',
  '    and:',
  '      - it is answered',
  "      - 'true': board(input.id) != null",
  '',
].join('\n');

test('a sentence that says its formaldef after it says it in its long form, the file being as it was written otherwise', () => {
  const long = sentencesLong(OPERATION_07);
  assert.equal(long?.text, [
    'name: RenameBoard',
    'description: A member gives a board another name.',
    'agent: Member',
    'entry: PUT /api/boards/:id',
    'input: BoardRenamed',
    'DomPre:',
    '  - description: the board has another name',
    '    formaldef: board(input.id).name != input.name   # of the board there is',
    'DomPost:',
    '  - description: the board has the name given',
    '    formaldef: >-',
    '      board(input.id).name',
    '        == input.name',
    'ReqPre:',
    // A sentence alone says no formaldef of its own: it is left as it is, with its mark.
    '  - (x) the requester is signed in',
    '  # Of a board that is there.',
    // What a sentence could say as a key and cannot as it is, is quoted.
    '  - description: "the board is known: to the member"',
    '    formaldef: "!isBlank(input.name)"',
    '  - ( ) the name is no insult',
    '  - name: short',
    '    description: the name is short',
    '    formaldef: length(input.name) < 99',
    'ReqPost:',
    '  - { description: "no: other board moved", formaldef: "count(boards) == count(old.boards)" }',
    'ReqTrig:',
    '  - description: a board has no name',
    '    formaldef: board(input.id).name == null',
    'examples:',
    '  - when: a member renames a board',
    '    given: test/base, as member',
    '    input: { id: 1, name: Bills }',
    '    then: 200',
    '    and:',
    '      - it is answered',
    // A sentence that reads as something else than a text is quoted too.
    '      - description: "true"',
    '        formaldef: board(input.id) != null',
    '',
  ].join('\n'));
  // The mark goes with the short form, and (+) is the one that said what a long form cannot.
  assert.deepEqual([long?.count, long?.complete], [6, ['no: other board moved']]);
  assert.deepEqual(parse(long?.text ?? ''), { ...(parse(OPERATION_07) as object), ...(parse(long?.text ?? '') as Record<string, unknown>) });
  assert.equal(sentencesLong(long?.text ?? ''), null);
});

test('the conditions of a module say their formaldef in their long form too, and what is no sentence with its formaldef is left to be told', () => {
  assert.deepEqual(sentencesLong('# What many say.\n- the requester is signed in: boards != null\n\n- description: it is known\n  formaldef: "true"\n', true), { text: '# What many say.\n- description: the requester is signed in\n  formaldef: boards != null\n\n- description: it is known\n  formaldef: "true"\n', count: 1, complete: [] });
  // A file of operations is not read as a list, nor a conditions.yml as an operation.
  assert.equal(sentencesLong('- the requester is signed in: boards != null\n'), null);
  // What looks like a mark and is none, a value that is no text, two keys, a list in a line without braces: the suite says what is wrong with each.
  for (const left of ['ReqPre:\n  - (X) it has a name: "true"\n', 'ReqPre:\n  - it has a name: true\n', 'ReqPre:\n  - it has a name: "true"\n    violated: as visitor -> 401 x\n', 'ReqPre: [it has a name: "true"]\n', 'ReqPre:\n  - [\n']) assert.equal(sentencesLong(left), null, left);
});

test('a suite of opspicy 0.7 is upgraded: a sentence says its formaldef in its long form, and a (+) that read no database is told', async () => {
  const earlier = (file: string): string => {
    const text = readFileSync(join(boardsSuite(), 'specification', file), 'utf8').replace(/^(\s*)- description: (.*)\n\s*formaldef: (.*)$/gm, '$1- (x) $2: $3');
    assert.doesNotMatch(text, /formaldef/);
    return text;
  };
  const suite = boardsSuite({
    'specification/shared/conditions.yml': '- the requester is signed in: boards != null\n',
    'specification/boards/operations/CreateBoard.yml': earlier('boards/operations/CreateBoard.yml'),
    'specification/boards/operations/RenameBoard.yml': earlier('boards/operations/RenameBoard.yml').replace('(x) the board has the name given', '(+) the board has the name given'),
  });
  const at = (file: string): string => readFileSync(join(suite, 'specification', file), 'utf8');
  assert.match(readSuite(suite).problems.join('\n'), /^shared\/conditions\.yml: a condition: "the requester is signed in" says its formaldef in its long form, as "description" and "formaldef", no longer as "sentence: formaldef": the form of opspicy 0\.7, which `opspicy upgrade` rewrites$/m);
  assert.match(readSuite(suite).problems.join('\n'), /^boards\/operations\/RenameBoard\.yml: DomPost: "\(\+\) the board has the name given" says its formaldef in its long form, [^\n]*`opspicy upgrade` rewrites$/m);
  const once = await opspicy(['upgrade', suite]);
  assert.deepEqual([once.code, once.err], [0, '']);
  assert.match(once.out, /is upgraded:\n {2}specification\/boards\/operations\/CreateBoard\.yml: 3 sentences say their formaldef in the long form, as "description" and "formaldef"\n {2}specification\/boards\/operations\/RenameBoard\.yml: 3 sentences say their formaldef in the long form[^\n]*\n {2}specification\/shared\/conditions\.yml: a sentence says its formaldef in the long form, as "description" and "formaldef"\n/);
  assert.match(once.out, /\n\nTo look at, which it cannot decide:\n {2}specification\/boards\/operations\/RenameBoard\.yml: "the board has the name given" said \(\+\), and reads no database: in its long form it is checked in the fast run too; to keep it for the complete run, say its formaldef as a condition, and the sentence alone with \(\+\)\n\nAnd what no file shows:\n {2}A sentence in its long form says no mark: /);
  // Each is as the suite of this opspicy says it, but for what a condition also says there.
  assert.equal(at('shared/conditions.yml'), '- description: the requester is signed in\n  formaldef: boards != null\n');
  for (const file of ['boards/operations/CreateBoard.yml', 'boards/operations/RenameBoard.yml']) assert.equal(at(file), readFileSync(join(boardsSuite(), 'specification', file), 'utf8'), file);
  assert.deepEqual(readSuite(suite).problems, []);
  // What a suite of an earlier form is told is not told a suite of 0.7.
  assert.doesNotMatch(once.out, /The modules are read in the order|`opspicy` alone now says how it is used/);
  const twice = await opspicy(['upgrade', suite]);
  assert.deepEqual([twice.code, twice.out.trim()], [0, `${suite} is already in the form this opspicy reads: nothing to rewrite.`]);
});
