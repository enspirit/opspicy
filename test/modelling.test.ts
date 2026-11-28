// What a suite says apart from its operations becomes its model: its citizens, each with a name
// and a description; what cannot be read is told.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'yaml';
import { linesOf } from '../src/lines.ts';
import { modelOf } from '../src/modelling.ts';
import { credentialsOf, isA } from '../src/suite.ts';
import { typesOf } from '../src/words.ts';
import { AGENTS, SAID, actor, state, word } from './said.ts';

test('the system is its name and its description, and its objects what its domain is made of, each with the type of its shape', () => {
  const lines = linesOf('name: x\ndescription: x\n');
  const objects = { description: 'What is kept.', objects: [{ name: 'Expense', description: 'What one paid.', type: 'Expense' }, { name: 'Group', description: 'Who share.' }] };
  const { model, problems } = modelOf({ system: { name: 'Splitter', description: 'Shared expenses.\n' }, objects, lines: { system: lines, objects: linesOf('description: x\nobjects:\n  - name: Expense\n    description: x\n    type: Expense\n  - name: Group\n    description: x\n') } });
  assert.deepEqual(problems, []);
  assert.deepEqual([model.system, model.descriptions, model.objects], [{ name: 'Splitter', source: 'system.yml:1' }, { system: 'Shared expenses.', objects: 'What is kept.' }, [{ name: 'Expense', description: 'What one paid.', source: 'objects.yml:3', type: 'Expense' }, { name: 'Group', description: 'Who share.', source: 'objects.yml:6' }]]);
  // Each is optional: a suite that says nothing of its system has no name, no description and no object.
  assert.deepEqual([modelOf({}).model.system, modelOf({}).model.descriptions, modelOf({}).model.objects], [{}, {}, []]);
  const told = (said: Record<string, unknown>): string => modelOf(said).problems.join('\n');
  assert.match(told({ system: { title: 'Splitter' } }), /^system\.yml: "title" is not something it says \(name, description\)$/);
  assert.match(told({ system: { description: ['a', 'list'] } }), /system\.yml: "description" is a text, in Markdown/);
  assert.match(told({ system: { name: '  ' } }), /system\.yml: "name" is the name of the system, a text/);
  assert.match(told({ system: ['Splitter'] }), /system\.yml: it says the "name" of the system, and its "description"/);
  assert.match(told({ objects: { objects: [{ name: 'Expense' }] } }), /objects\.yml: .*object/);
  assert.match(told({ objects: { objects: [{ name: 'Expense', description: 'a' }, { name: 'Expense', description: 'b' }] } }), /objects\.yml: object "Expense" is said twice/);
  assert.match(told({ objects: { objects: [{ name: 'Expense', description: 'a', type: 'Expense', attributes: [] }] } }), /objects\.yml: .*attributes/);
});

test('each file at the root that lists citizens is a map: its description, and its list under its name; a list alone was the form of 0.2', () => {
  const told = (said: Record<string, unknown>): string => modelOf(said).problems.join('\n');
  for (const [file, key] of [['areas', 'areas'], ['agents', 'agents'], ['backgrounds', 'backgrounds'], ['objects', 'objects']] as const) {
    assert.equal(told({ [file]: [] }), `${file}.yml: it says its "description" and its "${key}": a list alone is the form of opspicy 0.2, which \`opspicy upgrade\` rewrites`, file);
    assert.match(told({ [file]: { [key]: [], items: [] } }), new RegExp(`${file}\\.yml: "items" is not something it says \\(description, ${key}\\)`), file);
    assert.match(told({ [file]: { description: 3 } }), new RegExp(`${file}\\.yml: "description" is a text, in Markdown`), file);
  }
  // The world says what its runner knows: its description is not among it.
  const { model } = modelOf({ ...SAID, world: { ...SAID.world, description: 'Who calls.', token: 't' } });
  assert.deepEqual([model.world, model.descriptions.world], [{ token: 't' }, 'Who calls.']);
  assert.deepEqual(modelOf({ state: { description: 'What is kept.' } }).model.descriptions, { state: 'What is kept.' });
});

test('a state says the route that tells it, and may say the type of what is told', () => {
  const { model, problems } = modelOf({ state: { state: [state('me', 'GET /api/me -> Profile'), state('boards', 'GET /api/boards')] } });
  assert.deepEqual(problems, []);
  assert.deepEqual(model.state.map((one) => [one.name, one.description, one.formaldef, one.path, one.type]), [['me', 'What me is.', 'GET /api/me -> Profile', '/api/me', 'Profile'], ['boards', 'What boards is.', 'GET /api/boards', '/api/boards', undefined]]);
  assert.match(modelOf({ state: { state: [state('me', 'GET /api/me -> a profile')] } }).problems.join('\n'), /state\.yml: state "me": observed by a GET route/);
});

test('a relation says its table, its key and the attributes read of it', () => {
  const { model, problems } = modelOf({ state: { relations: [{ name: 'users', description: 'The accounts.', table: 'users', key: ['email'], attributes: ['name'] }] } });
  assert.deepEqual(problems, []);
  assert.deepEqual(model.relations, [{ name: 'users', description: 'The accounts.', source: 'state.yml', table: 'users', key: ['email'], attributes: ['name'] }]);
});

test('the world is what its file says: who may call, each the agent they are, and whatever else the runner is to know', () => {
  const { model, problems } = modelOf({ ...SAID, world: { actors: [actor('member', 'Member', { email: 'm@x.example' }), actor('visitor', 'Visitor', null)], password: 'p', invitation: { token: 't' } } });
  assert.deepEqual(problems, []);
  assert.deepEqual(model.actors.map((one) => [one.name, one.is, one.with]), [['member', 'Member', { email: 'm@x.example' }], ['visitor', 'Visitor', null]]);
  assert.deepEqual([credentialsOf(model), model.world], [{ member: { email: 'm@x.example' }, visitor: null }, { password: 'p', invitation: { token: 't' } }]);
});

test('an agent may be another, and is then whatever the other is', () => {
  const { model, problems } = modelOf(SAID);
  assert.deepEqual(problems, []);
  assert.deepEqual(model.agents.map((one) => [one.name, one.is]), [['Visitor', undefined], ['Member', 'Visitor'], ['Administrator', 'Member']]);
  assert.deepEqual([isA(model.agents, 'Administrator', 'Visitor'), isA(model.agents, 'Member', 'Member'), isA(model.agents, 'Member', 'Administrator'), isA(model.agents, 'Nobody', 'Member')], [true, true, false, false]);
});

test('the areas are the directories of the specification, each described', () => {
  const areas = [{ name: '_shared', description: 'What every area says.' }, { name: 'boards', description: 'The boards.' }];
  const { model, problems } = modelOf({ areas: { description: 'Where things are.', areas }, words: [{ area: '_shared' }, { area: 'boards' }] });
  assert.deepEqual([problems, model.areas, model.descriptions], [[], areas.map((area) => ({ ...area, source: 'areas.yml' })), { areas: 'Where things are.' }]);
  const told = modelOf({ areas: { areas: [...areas, { name: 'prompts', description: 'The prompts.' }] }, words: [{ area: '_shared' }, { area: 'boards' }, { area: 'emails' }] }).problems.join('\n');
  assert.match(told, /areas\.yml: emails\/ is not an area it describes/);
  assert.match(told, /areas\.yml: area "prompts" has no directory in the specification/);
});

test('the words of an area are citizens of it: predicates, functions, conditions, each read once', () => {
  const { model, problems } = modelOf({
    ...SAID,
    areas: { areas: [{ name: '_shared', description: 'What every area says.' }, { name: 'boards', description: 'The boards.' }] },
    state: { state: [state('boards', 'GET /api/boards'), state('me', 'GET /api/me')] },
    words: [
      { area: '_shared', predicates: [word('signedIn', 'me != null')], conditions: [{ description: 'the requester is signed in', formaldef: 'signedIn', violated: 'as visitor -> 401 auth.signedOut' }] },
      { area: 'boards', predicates: [word('seesBoard(id)', 'board(id) != null')], functions: [word('board( id )', 'find(boards, b ~> b.id == id)')], conditions: [{ 'it is a board the member sees': 'seesBoard(input.id)' }, { name: 'managed', description: 'the member manages it', formaldef: 'board(input.id).canManage' }] },
    ],
  });
  assert.deepEqual(problems, []);
  assert.deepEqual(model.definitions.map((one) => [one.area, one.kind, one.name, one.parameters, one.description, one.formaldef]), [
    ['_shared', 'predicate', 'signedIn', [], 'What signedIn is.', 'me != null'],
    ['boards', 'predicate', 'seesBoard', ['id'], 'What seesBoard(id) is.', 'board(id) != null'],
    ['boards', 'function', 'board', ['id'], 'What board( id ) is.', 'find(boards, b ~> b.id == id)'],
  ]);
  assert.deepEqual(model.conditions.map((one) => [one.area, one.name, one.description, one.formaldef, one.violated?.actor]), [
    ['_shared', '_shared/conditions/1', 'the requester is signed in', 'signedIn', 'visitor'],
    ['boards', 'boards/conditions/1', 'it is a board the member sees', 'seesBoard(input.id)', undefined],
    ['boards', 'managed', 'the member manages it', 'board(input.id).canManage', undefined],
  ]);
});

test('a type is a citizen: the comment right above it describes it, and what follows "=" defines it', () => {
  const types = '# Boards.\n\n# A board, as a member\n# sees it.\nBoard = {\n  id: Int,\n  name: String\n}\n# The boards a member sees.\nBoards = [Board]\n\nBoardNamed = { id: Int }\n';
  const problems: string[] = [];
  assert.deepEqual(typesOf(types, 'boards', problems), [
    { name: 'Board', description: 'A board, as a member sees it.', formaldef: '{\n  id: Int,\n  name: String\n}', area: 'boards', source: 'boards/types.elo:5' },
    { name: 'Boards', description: 'The boards a member sees.', formaldef: '[Board]', area: 'boards', source: 'boards/types.elo:10' },
    { name: 'BoardNamed', description: '', formaldef: '{ id: Int }', area: 'boards', source: 'boards/types.elo:12' },
  ]);
  assert.deepEqual(problems, ['boards/types.elo: type "BoardNamed" says its description, in a comment right above it']);
  assert.deepEqual(modelOf({ areas: { areas: [{ name: 'boards', description: 'The boards.' }] }, words: [{ area: 'boards', types: '# A board.\nBoard = { id: Int }\n' }] }).model.types.map((one) => [one.area, one.name]), [['boards', 'Board']]);
});

/** A file as it is written, and what is read of it. */
const file = (text: string) => ({ data: parse(text), lines: linesOf(text) });

test('each citizen knows where it is written: its file and its line', () => {
  const areas = file('areas:\n- name: _shared\n  description: What every area says.\n- name: boards\n  description: The boards.\n');
  const agents = file('description: Who.\nagents:\n  - name: Visitor\n    description: Nobody.\n');
  const backgrounds = file('backgrounds:\n- name: test/base\n  description: An organisation.\n');
  const world = file('actors:\n  - name: visitor\n    description: Nobody.\n    is: Visitor\n  - name: member\n    description: A member.\n    is: Visitor\n    with: { email: m@x.example }\n');
  const state = file('state:\n  - name: me\n    description: Who looks.\n    formaldef: GET /api/me\nrelations:\n  - name: users\n    description: The accounts.\n    table: users\n    key: [email]\n    attributes: [name]\n');
  const predicates = file('- name: signedIn\n  description: Who looks is signed in.\n  formaldef: me != null\n');
  const functions = file('\n- name: board(id)\n  description: The board.\n  formaldef: find(boards, b ~> b.id == id)\n');
  const conditions = file('- it is signed in: signedIn\n\n- name: managed\n  description: it is managed\n  formaldef: signedIn\n');
  const { model, problems } = modelOf({
    areas: areas.data, agents: agents.data, backgrounds: backgrounds.data, world: world.data, state: state.data,
    lines: { areas: areas.lines, agents: agents.lines, backgrounds: backgrounds.lines, world: world.lines, state: state.lines },
    words: [{ area: '_shared' }, { area: 'boards', predicates: predicates.data, functions: functions.data, conditions: conditions.data, types: '# A board.\nBoard = { id: Int }\n', lines: { predicates: predicates.lines, functions: functions.lines, conditions: conditions.lines } }],
  });
  assert.deepEqual(problems, []);
  const sources = (all: { source?: string }[]): (string | undefined)[] => all.map((one) => one.source);
  assert.deepEqual(sources(model.areas), ['areas.yml:2', 'areas.yml:4']);
  assert.deepEqual(sources(model.agents), ['agents.yml:3']);
  assert.deepEqual(sources(model.backgrounds), ['backgrounds.yml:2']);
  assert.deepEqual(sources(model.actors), ['world.yml:2', 'world.yml:5']);
  assert.deepEqual(sources(model.state), ['state.yml:2']);
  assert.deepEqual(sources(model.relations), ['state.yml:6']);
  assert.deepEqual(sources(model.definitions), ['boards/predicates.yml:1', 'boards/functions.yml:2']);
  assert.deepEqual(sources(model.conditions), ['boards/conditions.yml:1', 'boards/conditions.yml:3']);
  assert.deepEqual(sources(model.types), ['boards/types.elo:2']);
});

test('read as plain data, each citizen is in its file, and no line is made up', () => {
  const { model } = modelOf({ ...SAID, state: { state: [state('me', 'GET /api/me')] }, words: [{ area: 'boards', predicates: [word('signedIn', 'me != null')], conditions: [{ 'it is signed in': 'signedIn' }] }] });
  assert.deepEqual([model.agents[0]?.source, model.backgrounds[0]?.source, model.actors[0]?.source, model.state[0]?.source, model.definitions[0]?.source, model.conditions[0]?.source], ['agents.yml', 'backgrounds.yml', 'world.yml', 'state.yml', 'boards/predicates.yml', 'boards/conditions.yml']);
});

test('what is said of the state, of the world and in the words is told where it cannot be read', () => {
  const told = modelOf({
    agents: { agents: [...AGENTS, { name: 'Member', description: 'Again.' }, { name: 'Owner', description: 'x', is: 'Ghost' }, { name: 'A', description: 'x', is: 'B' }, { name: 'B', description: 'x', is: 'A' }, { name: 'Silent' }] },
    backgrounds: { backgrounds: { 'test/base': 'An organisation.' } },
    world: { actors: [actor('member'), { name: 'a', description: 'x', is: 'Ghost' }, { name: 'b', description: 'x' }, { name: 'c', description: 'x', is: 'Member', with: 'a password' }], requester: 'me' },
    state: { state: [state('me', 'POST /api/me'), state('db', 'GET /api/db'), { name: 'boards', formaldef: 'GET /api/boards' }], relations: [{ name: 'users', description: 'x', table: 'users; DROP' }], extra: 1 },
    words: [{
      area: 'boards',
      predicates: [{ signedIn: 'me != null' }, { name: 'Sees(id)', description: 'x', formaldef: 'true' }],
      conditions: [{ description: 'x', formaldef: 'true', violated: 'as ghost -> 401' }, { description: 'no formaldef' }, { '(x) marked': 'true' }, { description: 'X', formaldef: 'false' }],
    }],
  }).problems.join('\n');
  const expected = [
    /agents\.yml: agent "Member" is said twice/, /agents\.yml: agent "Owner" is a "Ghost", which is not an agent/, /agents\.yml: agent "A" is itself in the end: A → B → A/, /agents\.yml: agent "Silent" says its "description"/,
    /backgrounds\.yml: expected a list, of each background with its name and its description/,
    /world\.yml: actor "a" is a "Ghost", which is not an agent of agents\.yml/, /world\.yml: actor "b" says the agent they are: "is"/, /world\.yml: actor "c": "with" is what they sign in with/, /world\.yml: "requester" is who calls/,
    /state\.yml: state "me": observed by a GET route/, /state "db": the name is taken/, /state\.yml: state "boards" says its "description"/, /state\.yml: relation "users"/, /state\.yml: "extra" is not something it says/,
    /boards\/predicates\.yml: a predicate says its "name", its "description" and its "formaldef", got \{"signedIn":"me != null"\}/, /boards\/predicates\.yml: predicate "Sees\(id\)": expected a name, and what it is given/,
    /condition "x": nobody is called "ghost" in the world/, /boards\/conditions\.yml: condition "x": "violated": what is answered is a refusal: a status of 400 or more, and its code/, /boards\/conditions\.yml: condition "no formaldef" says its "formaldef"/, /boards\/conditions\.yml: condition "marked" says no mark/, /condition "X" is said twice: its formaldef is given once/,
  ];
  for (const one of expected) assert.match(told, one);
});

test('a file of words says a list: one that says something else is told, and not read as one that says nothing', () => {
  const areas = { areas: [{ name: 'boards', description: 'The boards.' }] };
  const told = modelOf({ ...SAID, areas, words: [{ area: 'boards', conditions: { 'the requester is signed in': 'me != null' }, predicates: { name: 'signedIn', description: 'x', formaldef: 'true' }, functions: 'none' }] }).problems;
  assert.deepEqual(told, ['boards/conditions.yml: the file says a list, got {"the requester is signed in":"me != null"}', 'boards/predicates.yml: the file says a list, got {"name":"signedIn","description":"x","formaldef":"true"}', 'boards/functions.yml: the file says a list, got "none"']);
  assert.deepEqual(modelOf({ ...SAID, areas, words: [{ area: 'boards', conditions: null, predicates: [], functions: undefined }] }).problems, []);
});
