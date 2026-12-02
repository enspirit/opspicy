// What a suite says apart from its operations becomes its model: its citizens, each with a name
// and a description; what cannot be read is told.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'yaml';
import { linesOf } from '../src/lines.ts';
import { inOrder, modelOf } from '../src/modelling.ts';
import { credentialsOf, isA } from '../src/suite.ts';
import { typesOf } from '../src/words.ts';
import { AGENTS, SAID, actor, kept, keeping, state, word } from './said.ts';

test('the system is its name, its description, and its modules', () => {
  const { model, problems } = modelOf({ system: { name: 'Splitter', description: 'Shared expenses.\n' }, lines: { system: linesOf('name: x\ndescription: x\n') } });
  assert.deepEqual(problems, []);
  assert.deepEqual([model.system, model.descriptions], [{ name: 'Splitter', source: 'system.yml:1' }, { system: 'Shared expenses.' }]);
  // Both are optional: a suite that says nothing of its system has no name and no description.
  assert.deepEqual([modelOf({}).model.system, modelOf({}).model.descriptions], [{}, {}]);
  const told = (said: Record<string, unknown>): string => modelOf(said).problems.join('\n');
  assert.match(told({ system: { title: 'Splitter' } }), /^system\.yml: "title" is not something it says \(name, description, modules\)$/);
  assert.match(told({ system: { description: ['a', 'list'] } }), /system\.yml: "description" is a text, in Markdown/);
  assert.match(told({ system: { name: '  ' } }), /system\.yml: "name" is the name of the system, a text/);
  assert.match(told({ system: ['Splitter'] }), /system\.yml: it says the "name" of the system, its "description", and its "modules"/);
});

test('the modules are those the system lists, in its order, whatever the order of their directories: each a directory, and every directory one', () => {
  const system = { modules: [{ name: 'members', description: 'Who is there.' }, { name: 'boards', description: 'The boards.' }] };
  const words = [{ module: 'boards', types: '# A board.\nBoard = { id: Int, owner: Member }' }, { module: 'members', types: '# A member.\nMember = { id: Int }' }];
  const { model, problems } = modelOf({ system, words });
  assert.deepEqual([problems, model.modules.map((one) => one.name), model.types.map((one) => `${one.module}/${one.name}`)], [[], ['members', 'boards'], ['members/Member', 'boards/Board']]);
  assert.deepEqual(inOrder([{ module: 'zebras' }, { module: 'boards' }, { module: 'apes' }, { module: 'members' }], model.modules).map((one) => one.module), ['members', 'boards', 'apes', 'zebras']);
  const told = (said: Record<string, unknown>): string => modelOf(said).problems.join('\n');
  assert.equal(told({ system: { modules: [system.modules[1]] }, words }), 'system.yml: members/ is not a module it lists, under "modules"');
  assert.equal(told({ system, words: [words[0]] }), 'system.yml: module "members" has no directory in the specification');
  assert.match(told({ system: { modules: [...system.modules, system.modules[0]] }, words }), /system\.yml: module "members" is said twice/);
  assert.match(told({ system: { modules: [{ name: 'boards' }] }, words: [words[0]] }), /system\.yml: module "boards" says its "description"/);
  assert.match(told({ system: { modules: { boards: 'The boards.' } } }), /system\.yml: expected a list, of each module with its name and its description/);
});

test('each file at the root that lists citizens is a map: its description, and its list under its name; a list alone was the form of 0.2', () => {
  const told = (said: Record<string, unknown>): string => modelOf(said).problems.join('\n');
  for (const [file, key] of [['agents', 'agents'], ['backgrounds', 'backgrounds']] as const) {
    assert.equal(told({ [file]: [] }), `${file}.yml: it says its "description" and its "${key}": a list alone is the form of opspicy 0.2, which \`opspicy upgrade\` rewrites`, file);
    assert.match(told({ [file]: { [key]: [], items: [] } }), new RegExp(`${file}\\.yml: "items" is not something it says \\(description, ${key}\\)`), file);
    assert.match(told({ [file]: { description: 3 } }), new RegExp(`${file}\\.yml: "description" is a text, in Markdown`), file);
  }
  // The world says what its runner knows: its description is not among it.
  const { model } = modelOf({ ...SAID, world: { ...SAID.world, description: 'Who calls.', token: 't' } });
  assert.deepEqual([model.world, model.descriptions.world], [{ token: 't' }, 'Who calls.']);
});

test('a state says the route that tells it, and may say the type of what is told', () => {
  const { model, problems } = modelOf(keeping([state('me', 'GET /api/me -> Profile'), state('boards', 'GET /api/boards')]));
  assert.deepEqual(problems, []);
  assert.deepEqual(model.state.map((one) => [one.name, one.description, one.formaldef, one.web]), [['me', 'What me is.', 'GET /api/me -> Profile', { path: '/api/me', type: 'Profile' }], ['boards', 'What boards is.', 'GET /api/boards', { path: '/api/boards' }]]);
  assert.match(modelOf(keeping([state('me', 'GET /api/me -> a profile')])).problems.join('\n'), /^boards\/state\.yml: state "me": "web": observed by a GET route/);
});

test('a state is kept by the module that says it, and is said once, whichever says it', () => {
  const { model, problems } = modelOf({ system: { modules: [{ name: 'members', description: 'Who.' }, { name: 'boards', description: 'The boards.' }] }, words: [kept([state('boards', 'GET /api/boards')]), kept([state('me', 'GET /api/me')], 'members')] });
  assert.deepEqual([problems, model.state.map((one) => [one.module, one.name])], [[], [['members', 'me'], ['boards', 'boards']]]);
  const told = (...words: unknown[]): string => modelOf({ words: words as never }).problems.join('\n');
  assert.equal(told(kept([state('me', 'GET /api/me')]), kept([state('me', 'GET /api/me')], 'members')).split('\n').at(-1), 'state "me" is said twice: by boards/state.yml and members/state.yml');
  assert.match(told({ module: 'boards', state: { description: 'What is kept.', state: [] } }), /boards\/state\.yml: it is a list of the states the module keeps: a map, of its "description" and its "state", was the form of opspicy 0\.6, which `opspicy upgrade` rewrites/);
  assert.match(told({ module: 'boards', state: 'none' }), /boards\/state\.yml: expected a list, of each state with its name and its description/);
});

test('a state that is a collection says its item, and what its route tells may be a member of what is told', () => {
  const { model, problems } = modelOf(keeping([state('boards', 'GET /api/boards -> Boards', { item: 'board(id)' }), state('emails', 'GET /api/emails?box=all -> EmailsOfBox.emails', { item: 'email(id)' }), state('shares', 'GET /api/shares', { item: 'share(board, member)' })]));
  assert.deepEqual(problems, []);
  assert.deepEqual(model.state.map((one) => [one.item, one.web]), [
    [{ name: 'board', key: ['id'] }, { path: '/api/boards', type: 'Boards' }],
    [{ name: 'email', key: ['id'] }, { path: '/api/emails?box=all', type: 'EmailsOfBox', member: ['emails'] }],
    [{ name: 'share', key: ['board', 'member'] }, { path: '/api/shares' }],
  ]);
});

test('the front door may tell one item alone, by a route that names its key: said beside the route that tells them all, each under what it tells', () => {
  const web = { boards: 'GET /api/boards -> Boards', 'board(id)': 'GET /api/boards/:id -> Board' };
  const { model, problems } = modelOf(keeping([{ name: 'boards', description: 'The boards.', item: 'board(id)', web }]));
  assert.deepEqual([problems, model.state[0]?.web, model.state[0]?.formaldef], [[], { path: '/api/boards', type: 'Boards', one: { path: '/api/boards/:id', type: 'Board' } }, 'GET /api/boards -> Boards']);
  const told = (web: unknown, item: unknown = 'board(id)'): string => modelOf(keeping([{ name: 'boards', description: 'The boards.', item, web }])).problems.join('\n');
  assert.match(told({ 'board(id)': 'GET /api/boards/:id' }), /state "boards": "web": it says the route that tells "boards" whole, under "boards"/);
  assert.match(told({ boards: 'GET /api/boards', 'board(id)': 'GET /api/boards/:number' }), /state "boards": "web": one item is observed by a GET route that names its key, :id/);
  assert.match(told({ boards: 'GET /api/boards', 'card(id)': 'GET /api/cards/:id' }), /state "boards": "web": "card\(id\)" is not what a route tells: "boards", or one item, "board\(id\)"/);
  assert.match(told({ boards: 'GET /api/boards', 'board(id)': 'GET /api/boards/:id' }, null), /"board\(id\)" is not what a route tells: "boards"$/m);
  assert.match(told('GET /api/boards/:id'), /state "boards": "web": observed by a GET route with nothing to fill in/);
});

test('the database shows a state in a table: its rows are known by the key of the item, under the columns it says, and the attributes read of it', () => {
  const users = { name: 'users', description: 'The accounts.', item: 'user(email)', db: { table: 'users', attributes: ['name'] } };
  const boards = { ...state('boards', 'GET /api/boards', { item: 'board(id)' }), db: { table: 'boards', key: ['board_id'], attributes: ['name'] } };
  const { model, problems } = modelOf(keeping([users, boards]));
  assert.deepEqual(problems, []);
  assert.deepEqual(model.state.map((one) => [one.name, one.web, one.db]), [['users', undefined, { table: 'users', key: ['email'], attributes: ['name'] }], ['boards', { path: '/api/boards' }, { table: 'boards', key: ['board_id'], attributes: ['name'] }]]);
  const told = (more: Record<string, unknown>): string => modelOf(keeping([{ name: 'users', description: 'x', ...more }])).problems.join('\n');
  assert.match(told({ db: { table: 'users', key: ['email'] } }), /state "users": "db": a table holds items: the state says its "item", as in "board\(id\)"/);
  assert.match(told({ item: 'user(email)', db: { table: 'users', key: ['id', 'email'] } }), /state "users": "db": its key is that of the item, email: as many columns, in that order/);
  assert.match(told({ item: 'user(email)', db: { table: 'users; DROP' } }), /state "users": "db": a table, its key and its attributes, each by its plain name/);
  assert.match(told({ item: 'user(email)', db: { table: 'users', where: 'x' } }), /state "users": "db": "where" is not something it says \(table, key, attributes\)/);
  // A column is the attribute the state says it is, where the table calls it otherwise.
  const named = modelOf(keeping([{ ...boards, db: { table: 'boards', attributes: ['name', { filter_json: 'filter' }, { owner_id: 'ownerId' }] } }]));
  assert.deepEqual([named.problems, named.model.state[0]?.db], [[], { table: 'boards', key: ['id'], attributes: ['name', 'filter_json', 'owner_id'], named: { filter_json: 'filter', owner_id: 'ownerId' } }]);
  for (const odd of [[{ filter_json: 'a filter' }], [3], [{ a: 'b', c: 'd' }, {}]]) assert.match(told({ item: 'user(email)', db: { table: 'users', attributes: odd } }), /state "users": "db": an attribute is a column by its plain name, or a column and the attribute it is, as in "filter_json: filter"/, JSON.stringify(odd));
  assert.match(told({}), /state "users" says what observes it: "web", the route that tells it, or "db", the table that shows it/);
});

test('the names the state gives are each one thing: a state, or the item of one', () => {
  const told = (...all: unknown[]): string => modelOf(keeping(all)).problems.join('\n');
  assert.match(told(state('boards', 'GET /api/boards', { item: 'boards(id)' })), /state "boards": its item is called "boards", which is a state/);
  assert.match(told(state('boards', 'GET /api/boards', { item: 'one(id)' }), state('cards', 'GET /api/cards', { item: 'one(id)' })), /state "cards": its item is called "one", as the item of another state is/);
  assert.match(told(state('boards', 'GET /api/boards', { item: 'board' })), /state "boards": "item": an item is known by something, as in "board\(id\)", got "board"/);
  assert.match(told(state('boards', 'GET /api/boards', { item: 'old(id)' })), /state "boards": "item": the name "old" is taken by the suite/);
  // A predicate or a function is not called as a state is, nor as the item of one.
  const words = [{ module: 'boards', functions: [word('board(id)', 'find(boards, b ~> b.id == id)')] }] as const;
  assert.match(modelOf({ words: [{ ...words[0], state: [state('boards', 'GET /api/boards', { item: 'board(id)' })] }] }).problems.join('\n'), /function "board": the name is taken by a state/);
});

test('a state of opspicy 0.3 is not read, and says what rewrites it', () => {
  const told = modelOf(keeping([{ name: 'me', description: 'x', formaldef: 'GET /api/me' }])).problems.join('\n');
  assert.match(told, /boards\/state\.yml: state "me": its route is said as "web", no longer as "formaldef": the form of opspicy 0\.3, which `opspicy upgrade` rewrites/);
});

/** A file as it is written, and what is read of it. */
const file = (text: string) => ({ data: parse(text), lines: linesOf(text) });

test('each citizen knows where it is written: its file and its line', () => {
  const system = file('name: Keeper\nmodules:\n- name: shared\n  description: What every module says.\n- name: boards\n  description: The boards.\n');
  const agents = file('description: Who.\nagents:\n  - name: Visitor\n    description: Nobody.\n');
  const backgrounds = file('backgrounds:\n- name: test/base\n  description: An organisation.\n');
  const world = file('actors:\n  - name: visitor\n    description: Nobody.\n    is: Visitor\n  - name: member\n    description: A member.\n    is: Visitor\n    with: { email: m@x.example }\n');
  const state = file('- name: me\n  description: Who looks.\n  web: GET /api/me\n\n- name: users\n  description: The accounts.\n  item: user(email)\n  db:\n    table: users\n    attributes: [name]\n');
  const predicates = file('- name: signedIn\n  description: Who looks is signed in.\n  formaldef: me != null\n');
  const functions = file('\n- name: board(id)\n  description: The board.\n  formaldef: find(boards, b ~> b.id == id)\n');
  const conditions = file('- description: it is signed in\n  formaldef: signedIn\n\n- name: managed\n  description: it is managed\n  formaldef: signedIn\n');
  const { model, problems } = modelOf({
    system: system.data, agents: agents.data, backgrounds: backgrounds.data, world: world.data,
    lines: { system: system.lines, agents: agents.lines, backgrounds: backgrounds.lines, world: world.lines },
    words: [{ module: 'shared' }, { module: 'boards', state: state.data, predicates: predicates.data, functions: functions.data, conditions: conditions.data, types: '# A board.\nBoard = { id: Int }\n', lines: { state: state.lines, predicates: predicates.lines, functions: functions.lines, conditions: conditions.lines } }],
  });
  assert.deepEqual(problems, []);
  const sources = (all: { source?: string }[]): (string | undefined)[] => all.map((one) => one.source);
  assert.deepEqual(sources(model.modules), ['system.yml:3', 'system.yml:5']);
  assert.deepEqual(sources(model.agents), ['agents.yml:3']);
  assert.deepEqual(sources(model.backgrounds), ['backgrounds.yml:2']);
  assert.deepEqual(sources(model.actors), ['world.yml:2', 'world.yml:5']);
  assert.deepEqual(sources(model.state), ['boards/state.yml:1', 'boards/state.yml:5']);
  assert.deepEqual(sources(model.definitions), ['boards/predicates.yml:1', 'boards/functions.yml:2']);
  assert.deepEqual(sources(model.conditions), ['boards/conditions.yml:1', 'boards/conditions.yml:4']);
  assert.deepEqual(sources(model.types), ['boards/types.elo:2']);
});

test('read as plain data, each citizen is in its file, and no line is made up', () => {
  const { model } = modelOf({ ...SAID, words: [{ module: 'boards', state: [state('me', 'GET /api/me')], predicates: [word('signedIn', 'me != null')], conditions: [{ description: 'it is signed in', formaldef: 'signedIn' }] }] });
  assert.deepEqual([model.agents[0]?.source, model.backgrounds[0]?.source, model.actors[0]?.source, model.state[0]?.source, model.definitions[0]?.source, model.conditions[0]?.source], ['agents.yml', 'backgrounds.yml', 'world.yml', 'boards/state.yml', 'boards/predicates.yml', 'boards/conditions.yml']);
});

test('what is said of the state, of the world and in the words is told where it cannot be read', () => {
  const told = modelOf({
    agents: { agents: [...AGENTS, { name: 'Member', description: 'Again.' }, { name: 'Owner', description: 'x', is: 'Ghost' }, { name: 'A', description: 'x', is: 'B' }, { name: 'B', description: 'x', is: 'A' }, { name: 'Silent' }] },
    backgrounds: { backgrounds: { 'test/base': 'An organisation.' } },
    world: { actors: [actor('member'), { name: 'a', description: 'x', is: 'Ghost' }, { name: 'b', description: 'x' }, { name: 'c', description: 'x', is: 'Member', with: 'a password' }], requester: 'me' },
    words: [{
      module: 'boards',
      state: [state('me', 'POST /api/me'), state('db', 'GET /api/db'), { name: 'boards', web: 'GET /api/boards' }, { name: 'users', description: 'x', item: 'user(email)', db: { table: 'users; DROP' } }],
      predicates: [{ signedIn: 'me != null' }, { name: 'Sees(id)', description: 'x', formaldef: 'true' }],
      conditions: [{ description: 'x', formaldef: 'true', violated: 'as ghost -> 401' }, { description: 'no formaldef' }, 'a sentence alone', { description: '(x) marked', formaldef: 'true' }, { 'said as it was': 'true' }, { description: 'X', formaldef: 'false' }],
    }],
  }).problems.join('\n');
  const expected = [
    /agents\.yml: agent "Member" is said twice/, /agents\.yml: agent "Owner" is a "Ghost", which is not an agent/, /agents\.yml: agent "A" is itself in the end: A → B → A/, /agents\.yml: agent "Silent" says its "description"/,
    /backgrounds\.yml: expected a list, of each background with its name and its description/,
    /world\.yml: actor "a" is a "Ghost", which is not an agent of agents\.yml/, /world\.yml: actor "b" says the agent they are: "is"/, /world\.yml: actor "c": "with" is what they sign in with/, /world\.yml: "requester" is who calls/,
    /boards\/state\.yml: state "me": "web": observed by a GET route/, /state "db": the name is taken/, /boards\/state\.yml: state "boards" says its "description"/, /boards\/state\.yml: state "users": "db": a table, its key and its attributes/,
    /boards\/predicates\.yml: a predicate says its "name", its "description" and its "formaldef", got \{"signedIn":"me != null"\}/, /boards\/predicates\.yml: predicate "Sees\(id\)": expected a name, and what it is given/,
    /condition "x": nobody is called "ghost" in the world/, /boards\/conditions\.yml: condition "x": "violated": what is answered is a refusal: a status of 400 or more, and its code/, /boards\/conditions\.yml: condition "no formaldef" says its "formaldef"/, /boards\/conditions\.yml: condition "a sentence alone" says its "formaldef"/, /boards\/conditions\.yml: a condition: its long form says no mark, and "\(x\) marked" starts with one/, /boards\/conditions\.yml: a condition: "said as it was" says its formaldef in its long form, as "description" and "formaldef", no longer as "sentence: formaldef": the form of opspicy 0\.7, which `opspicy upgrade` rewrites/, /condition "X" is said twice: its formaldef is given once/,
  ];
  for (const one of expected) assert.match(told, one);
});

test('a file of words says a list: one that says something else is told, and not read as one that says nothing', () => {
  const system = { modules: [{ name: 'boards', description: 'The boards.' }] };
  const told = modelOf({ ...SAID, system, words: [{ module: 'boards', conditions: { 'the requester is signed in': 'me != null' }, predicates: { name: 'signedIn', description: 'x', formaldef: 'true' }, functions: 'none' }] }).problems;
  assert.deepEqual(told, ['boards/conditions.yml: the file says a list, got {"the requester is signed in":"me != null"}', 'boards/predicates.yml: the file says a list, got {"name":"signedIn","description":"x","formaldef":"true"}', 'boards/functions.yml: the file says a list, got "none"']);
  assert.deepEqual(modelOf({ ...SAID, system, words: [{ module: 'boards', conditions: null, predicates: [], functions: undefined }] }).problems, []);
});
