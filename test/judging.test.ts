// What a case shows, from what was observed around one call: no server, no mock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { whole } from '../src/finding.ts';
import { changed, inputMisfit as inputFound, judge as found } from '../src/judging.ts';
import type { Observed } from '../src/judging.ts';
import { namesOf } from '../src/files.ts';
import { meaningOf } from '../src/meaning.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { changeText } from '../src/variables.ts';
import { SAID, state, state as state_ } from './said.ts';

const meaning = meaningOf('Refusal = { error: String, code: String, params: . }\nBoard = { id: Int, name: String }\nBoardGiven = { name: String }');
const { model } = modelOf({ ...SAID, state: { state: [state('me', 'GET /api/me'), state('boards', 'GET /api/boards')] } });
const { operation } = operationOf('boards/CreateBoard.yml', {
  name: 'CreateBoard', description: 'A member makes a board.', agent: 'Member', entry: 'POST /api/boards', input: 'BoardGiven', output: 'Board',
  DomPost: [{ 'the member has one more board': 'count(_.after.boards) == count(_.before.boards) + 1 && any(_.after.boards, b ~> b.id == _.output.id)' }],
  ReqPre: [{ 'the requester is signed in': '_.before.me != null' }, { 'it has a name': "!isBlank(_.input.name | '')" }],
  examples: [{ when: 'made', given: 'test/base, as member', then: 201 }],
  counterexamples: [{ when: 'no name', for: 'it has a name', given: 'test/base, as member', then: '400 boards.nameRequired' }],
}, model);
const [example, counterexample] = operation.cases as [typeof operation.cases[0], typeof operation.cases[0]];

/** What is found, as who runs the case is told it. */
const judge = (...given: Parameters<typeof found>): string[] => found(...given).map(whole);
const inputMisfit = (...given: Parameters<typeof inputFound>): string[] => inputFound(...given).map(whole);

const refusal = { type: 'Refusal', code: (body: unknown) => (body as { code?: unknown } | null)?.code };
const me = { email: 'm@x.example' };
const made: Observed = { input: { name: 'x' }, world: {}, before: { me, boards: [] }, after: { me, boards: [{ id: 1, name: 'x' }] }, status: 201, body: { id: 1, name: 'x' } };
const refused: Observed = { input: { name: ' ' }, world: {}, before: { me, boards: [] }, after: { me, boards: [] }, status: 400, body: { error: 'A board has a name.', code: 'boards.nameRequired', params: {} } };

test('an example passes when its preconditions held, the answer is the one said, and its postconditions hold', () => {
  assert.deepEqual(judge(operation, example, made, meaning, refusal, model.state), []);
});

test('what does not hold around an example is told', () => {
  const cases: [Partial<Observed>, RegExp][] = [
    [{ before: { me: null, boards: [] } }, /ReqPre "the requester is signed in" does not hold before the call/],
    [{ status: 200 }, /answered 200 where 201 is said/],
    [{ body: { id: 1 } }, /what is answered is not a Board/],
    [{ body: { id: '1', name: 'x' } }, /what is answered is not a Board: \.id: expected a number, got the text "1"/],
    [{ after: { me, boards: [] } }, /DomPost "the member has one more board" does not hold after the call/],
  ];
  for (const [change, told] of cases) assert.match(judge(operation, example, { ...made, ...change }, meaning, refusal, model.state).join('\n'), told);
});

test('a counterexample passes when it violates what it is for and nothing else, is refused as said, and changes nothing', () => {
  assert.deepEqual(judge(operation, counterexample, refused, meaning, refusal, model.state), []);
});

test('what a counterexample does not show is told', () => {
  const cases: [Partial<Observed>, RegExp][] = [
    [{ input: { name: 'x' } }, /"it has a name" holds before the call: the case does not violate what it is for/],
    [{ before: { me: null, boards: [] }, after: { me: null, boards: [] } }, /violates more than what it is for/],
    [{ body: { error: 'no', code: 'boards.other', params: {} } }, /it is not refused as boards\.nameRequired: refused as "boards\.other"/],
    [{ body: { error: 'no' } }, /what is answered is not a Refusal/],
    [{ after: { me, boards: [{ id: 1 }] } }, /the call was refused, yet this is not as it was: boards/],
  ];
  for (const [change, told] of cases) assert.match(judge(operation, counterexample, { ...refused, ...change }, meaning, refusal, model.state).join('\n'), told);
});

test('a counterexample from a condition answers only for the condition it violates', () => {
  const generated = { ...counterexample, generated: true, for: 'the requester is signed in' };
  const observed = { ...refused, before: { me: null, boards: [] }, after: { me: null, boards: [] }, body: { error: 'no', code: 'boards.nameRequired', params: {} } };
  assert.deepEqual(judge(operation, generated, observed, meaning, refusal, model.state), []);
});

test('a formaldef that cannot be decided, or gives something else than true or false, is told', () => {
  const { operation: odd } = operationOf('f.yml', { name: 'X', description: 'x', agent: 'Member', entry: 'POST /x', ReqPost: [{ 'a number': 'count(_.after.boards)' }, { unreadable: 'upper(1)' }], examples: [{ when: 'x', given: 'test/base, as member', then: 201 }] }, model);
  const told = judge(odd, odd.cases[0]!, made, meaning, refusal, model.state).join('\n');
  assert.match(told, /ReqPost "a number" is neither true nor false: it gives 1/);
  assert.match(told, /"unreadable" could not be decided/);
});

test('a route that reads changes nothing', () => {
  const { operation: reading } = operationOf('f.yml', { name: 'ListBoards', description: 'x', agent: 'Member', entry: 'GET /api/boards', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }] }, model);
  assert.match(judge(reading, reading.cases[0]!, { ...made, status: 200 }, meaning, refusal, model.state).join('\n'), /a route that reads changes nothing, yet this is not as it was: boards/);
});

test('an observation changes nothing, whatever the method it is entered by', () => {
  const written = { name: 'TryFilter', description: 'x', agent: 'Member', entry: 'POST /api/boards/try', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }] };
  const { operation: trying } = operationOf('boards/observations/TryFilter.yml', written, model, true);
  assert.match(judge(trying, trying.cases[0]!, { ...made, status: 200 }, meaning, refusal, model.state).join('\n'), /an observation changes nothing, yet this is not as it was: boards/);
  assert.deepEqual(judge(trying, trying.cases[0]!, { ...made, after: made.before, status: 200 }, meaning, refusal, model.state), []);
  // An operation may change what it controls, and nothing else: saying nothing of the boards, it does not control them.
  const { operation: changing } = operationOf('boards/operations/TryFilter.yml', written, model);
  assert.deepEqual(judge(changing, changing.cases[0]!, { ...made, status: 200 }, meaning, refusal, model.state), ['"boards" changed, which TryFilter does not control']);
  const { operation: controlling } = operationOf('boards/operations/TryFilter.yml', { ...written, controls: ['boards'] }, model);
  assert.deepEqual(judge(controlling, controlling.cases[0]!, { ...made, status: 200 }, meaning, refusal, model.state), []);
});

/** A suite whose boards are a collection, which the database shows too, under a column of its own. */
const kept = modelOf({ ...SAID, state: { state: [state('me', 'GET /api/me'), { ...state('boards', 'GET /api/boards', { item: 'board(id)' }), db: { table: 'boards', key: ['board_id'], attributes: ['name'] } }] } }).model;
const names = (...given: [Observed['before'], Observed['after'], Observed['sight']?]): string[] => changed(given[0], given[1], kept.state, given[2]).map((one) => `${one.by ? `${one.by}.` : ''}${changeText(one, kept)}`);

test('what changed is named as a state variable is: an item that came or went, an attribute of one that stayed, their order, an attribute of what is no collection', () => {
  const [a, b, c] = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }];
  const cases: [string, unknown, unknown, string[]][] = [
    ['nothing', [a, b], [a, b], []],
    ['an item that came', [a], [a, b], ['board(2)']],
    ['an item that went', [a, b], [b], ['board(1)']],
    ['an attribute of one that stayed', [a, b], [a, { ...b, name: 'z' }], ['board(2).name']],
    ['an attribute that came', [a], [{ ...a, shared: true }], ['board(1).shared']],
    ['the order of those that stayed, which one that comes or goes does not change', [a, b, c], [b, a], ['board(3)', 'boards']],
    ['all of it', [a, b], [{ ...a, name: 'x' }, c], ['board(1).name', 'board(2)', 'board(3)']],
    // What has no key to be known by changed whole: a list that is none, items that are no records, two of one key.
    ['a collection told to nobody, then told', null, [a], ['boards']],
    ['items with no key', [{ name: 'a' }], [{ name: 'b' }], ['boards']],
    ['two items of one key', [a, a], [a], ['boards']],
  ];
  for (const [what, before, after, found] of cases) assert.deepEqual(names({ boards: before }, { boards: after }), found, what);
  assert.deepEqual(names({ me: { name: 'a', role: 'user' } }, { me: { name: 'b', role: 'user', language: 'fr' } }), ['me.name', 'me.language']);
  assert.deepEqual(names({ me: null }, { me: { name: 'b' } }), ['me']);
  assert.deepEqual(names({ me: 'a' }, { me: 'b' }), ['me']);
});

test('it is one state, whoever sees it change: who calls, whoever looks on, and the database, which knows an item by columns of its own', () => {
  const before = { boards: [{ id: 1, name: 'a' }], seenBy: { admin: { boards: [{ id: 1, name: 'a' }], me: { name: 'x' } } }, db: { boards: [{ board_id: 1, name: 'a' }, { board_id: 9, name: 'theirs' }] } };
  const after = { boards: [{ id: 1, name: 'b' }], seenBy: { admin: { boards: [], me: { name: 'y' } } }, db: { boards: [{ board_id: 1, name: 'b' }] } };
  assert.deepEqual(names(before, after), ['board(1).name', 'seenBy.admin.me.name', 'seenBy.admin.board(1)', 'db.board(1).name', 'db.board(9)']);
  assert.deepEqual(changed(before, after, kept.state).map((one) => [one.by, one.variable, one.what, one.key, one.attribute]).at(-1), ['db', 'boards', 'item', [9], undefined]);
  // A state the database does not show is not looked for there, nor one the front door does not tell among what somebody is told.
  assert.deepEqual(names({ db: { me: 1 }, users: 1 }, { db: { me: 2 }, users: 2 }), []);
});

test('where a case did not look at everything, what changed is said of what it saw both times: a variable whole, or the items it looked at', () => {
  const before = { me: { name: 'a' }, boards: [{ id: 1, name: 'a' }], db: { boards: [{ board_id: 1, name: 'a' }] } };
  const after = { me: { name: 'b' }, boards: [{ id: 1, name: 'b' }, { id: 2, name: 'n' }], db: { boards: [{ board_id: 1, name: 'b' }] } };
  assert.deepEqual(names(before, after, { '': { boards: ['["1"]'] } }), ['board(1).name']);
  assert.deepEqual(names(before, after, { '': { boards: ['["2"]', '["3"]'] } }), ['board(2)']);
  assert.deepEqual(names(before, after, { '': { me: 'whole' }, db: { boards: 'whole' } }), ['me.name', 'db.board(1).name']);
  assert.deepEqual(names(before, after, {}), []);
});

const changing = (controls: string[] | undefined, observed: Partial<Observed>, more: Record<string, unknown> = {}): string[] => {
  const written = { name: 'Change', description: 'x', agent: 'Member', entry: 'PUT /api/boards', ...(controls ? { controls } : {}), examples: [{ when: 'x', given: 'test/base, as member', then: 200 }], ...more };
  const { operation: one, problems } = operationOf('boards/operations/Change.yml', written, kept);
  assert.deepEqual(problems, []);
  return judge(one, one.cases[0]!, { input: { id: 1, name: 'b' }, world: { requester: { name: 'member' } }, before: {}, after: {}, status: 200, body: { id: 2 }, ...observed }, meaningOf('', namesOf(kept)), refusal, kept.state);
};

test('after an example, what changed is what the operation controls, as narrowly as it says: a collection, its items, one item, one attribute', () => {
  const [a, b] = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }];
  const renamed = { before: { boards: [a, b] }, after: { boards: [{ ...a, name: 'z' }, b] } };
  const made = { before: { boards: [a] }, after: { boards: [a, b] } };
  const moved = { before: { boards: [a, b] }, after: { boards: [b, a] } };
  const cases: [string, string[], Partial<Observed>, string[]][] = [
    ['one attribute of one item', ['board(input.id).name'], renamed, []],
    ['one item, whole', ['board(input.id)'], renamed, []],
    ['one attribute of every item', ['boards(*).name'], renamed, []],
    ['every item', ['boards(*)'], renamed, []],
    ['another attribute', ['board(input.id).shared'], renamed, ['"board(1).name" changed, which Change does not control']],
    ['another item', ['board(output.id)'], renamed, ['"board(1).name" changed, which Change does not control']],
    // The collection is which items there are and their order: nothing of what an item is.
    ['the collection', ['boards'], renamed, ['"board(1).name" changed, which Change does not control']],
    ['an item made, of the collection', ['boards'], made, []],
    ['an item made, by its key', ['board(output.id)'], made, []],
    ['an item made, of every item', ['boards(*)'], made, []],
    ['an item made, of an attribute of it', ['board(output.id).name'], made, ['"board(2)" changed, which Change does not control']],
    ['an item made, of an attribute of every item', ['boards(*).name'], made, ['"board(2)" changed, which Change does not control']],
    ['their order, of the collection', ['boards'], moved, []],
    ['their order, of every item', ['boards(*)'], moved, ['"boards" changed, which Change does not control']],
    ['nothing', [], made, ['"board(2)" changed, which Change does not control']],
  ];
  for (const [what, controls, observed, found] of cases) assert.deepEqual(changing(controls, observed), found, what);
});

test('what an operation controls covers the same state through whatever shows it: the database, and whoever looks on', () => {
  const before = { boards: [{ id: 1, name: 'a' }], seenBy: { admin: { boards: [{ id: 1, name: 'a' }] } }, db: { boards: [{ board_id: 1, name: 'a' }, { board_id: 9, name: 'theirs' }] } };
  const after = { boards: [{ id: 1, name: 'b' }], seenBy: { admin: { boards: [{ id: 1, name: 'b' }] } }, db: { boards: [{ board_id: 1, name: 'b' }, { board_id: 9, name: 'taken' }] } };
  assert.deepEqual(changing(['board(input.id).name'], { before, after }), ['"board(9).name" changed, which Change does not control']);
  assert.deepEqual(changing(['boards(*).name'], { before, after }), []);
});

test('a key is the same as its text: what one mechanism tells as a number, another may tell as the text of it', () => {
  const before = { boards: [{ id: '7', name: 'a' }], db: { boards: [{ board_id: 7, name: 'a' }] } };
  const after = { boards: [{ id: '7', name: 'b' }], db: { boards: [{ board_id: 7, name: 'b' }] } };
  assert.deepEqual(names(before, after, { '': { boards: ['["7"]'] }, db: { boards: 'whole' } }), ["board('7').name", 'db.board(7).name']);
  assert.deepEqual(changing(['board(input.key).name'], { input: { key: '7' }, before, after }), []);
  assert.deepEqual(changing(['board(input.key).name'], { input: { key: 7 }, before, after }), []);
});

test('a key that gives a list names each of them: an operation controls those items, and no other', () => {
  const boards = (names: string[]) => names.map((name, at) => ({ id: at + 1, name }));
  const observed = { input: { ids: [1, 3], none: [] }, before: { boards: boards(['a', 'b', 'c']) } };
  assert.deepEqual(changing(['board(input.ids).name'], { ...observed, after: { boards: boards(['x', 'b', 'z']) } }), []);
  assert.deepEqual(changing(['board(input.ids).name'], { ...observed, after: { boards: boards(['x', 'y', 'z']) } }), ['"board(2).name" changed, which Change does not control']);
  // A list of none names no item.
  assert.deepEqual(changing(['board(input.none)'], { ...observed, after: { boards: boards(['x', 'b', 'c']) } }), ['"board(1).name" changed, which Change does not control']);
});

test('a column of the database is the attribute the state says it is: what changed is named, and controlled, the same whatever shows it', () => {
  const state = modelOf({ ...SAID, state: { state: [{ ...state_('boards', 'GET /api/boards', { item: 'board(id)' }), db: { table: 'boards', attributes: ['name', { filter_json: 'filter' }] } }] } }).model.state;
  const before = { boards: [{ id: 1, filter: { a: 1 } }], db: { boards: [{ id: 1, name: 'a', filter_json: '{"a":1}' }] } };
  const after = { boards: [{ id: 1, filter: { a: 2 } }], db: { boards: [{ id: 1, name: 'b', filter_json: '{"a":2}' }] } };
  assert.deepEqual(changed(before, after, state).map((one) => `${one.by}:${changeText(one, { state })}`), [':board(1).filter', 'db:board(1).name', 'db:board(1).filter']);
});

test('a variable that is no collection is controlled whole, or by one attribute; one told to nobody before or after the call did not change for who looks', () => {
  const named = { before: { me: { name: 'a', language: 'en' } }, after: { me: { name: 'b', language: 'en' } } };
  assert.deepEqual(changing(['me.name'], named), []);
  assert.deepEqual(changing(['me'], named), []);
  assert.deepEqual(changing(['me.language'], named), ['"me.name" changed, which Change does not control']);
  assert.deepEqual(changing([], { before: { me: null, boards: null }, after: { me: { name: 'b' }, boards: [] } }), []);
});

test('derived, an operation controls what its postconditions read after the call: said by what an item is known by, of what it is given', () => {
  const [a, b] = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }];
  const derived = { DomPost: [{ 'it has the name given': 'board(input.id).name == input.name' }] };
  assert.deepEqual(changing(undefined, { before: { boards: [a, b] }, after: { boards: [{ ...a, name: 'b' }, b] } }, derived), []);
  assert.deepEqual(changing(undefined, { before: { boards: [a, b] }, after: { boards: [{ ...a, name: 'b' }, { ...b, name: 'z' }] } }, derived), ['"board(2).name" changed, which Change does not control']);
  // A key that gives nothing names no item.
  assert.deepEqual(changing(['board(input.nothing)'], { before: { boards: [a] }, after: { boards: [] } }), ['"board(1)" changed, which Change does not control']);
});

test('many changes an operation does not control are told as far as a reader reads: eight, and how many more', () => {
  const boards = (name: string) => Array.from({ length: 12 }, (_one, at) => ({ id: at + 1, name }));
  const told = changing([], { before: { boards: boards('a') }, after: { boards: boards('b') } });
  assert.deepEqual([told.length, told[0], told.at(-1)], [9, '"board(1).name" changed, which Change does not control', 'and 4 more changed, which Change does not control']);
});

test('the input of an example is of the type its operation says, and so is that of a counterexample for a precondition', () => {
  assert.deepEqual(inputMisfit(operation, example, { name: 'x' }, meaning), []);
  assert.match(inputMisfit(operation, example, { name: 3 }, meaning)[0] ?? '', /the input is not a BoardGiven/);
  assert.deepEqual(inputMisfit(operation, counterexample, { name: ' ' }, meaning), []);
  assert.deepEqual(inputMisfit(operation, counterexample, { name: 3 }, meaning), ['the input is not a BoardGiven: the case violates more than what it is for, unless it says "for: BoardGiven": .name: expected String, got number']);
});

test('a counterexample for the type of the input sends what is not one, on purpose: one that is one does not violate what it is for', () => {
  const typed = { ...counterexample, for: 'BoardGiven' };
  assert.deepEqual(inputMisfit(operation, typed, { name: 3 }, meaning), []);
  assert.deepEqual(inputMisfit(operation, typed, {}, meaning), []);
  assert.deepEqual(inputMisfit(operation, typed, { name: 'x' }, meaning), ['the input is a BoardGiven: the case does not violate what it is for']);
});

test('a finding says what does not hold in the suite\'s own words, apart from what was seen of the system', () => {
  const answered = { ...made, status: 500, body: { error: 'It broke: s3cret.' } };
  assert.deepEqual(found(operation, example, answered, meaning, refusal, model.state), [{ says: 'answered 500 where 201 is said', saw: '{"error":"It broke: s3cret."}' }]);
  assert.deepEqual(found(operation, example, { ...made, body: { id: 1, name: 's3cret', more: true } }, meaning, refusal, model.state).at(0), { says: 'what is answered is not a Board', saw: '.more: unexpected attribute — {"id":1,"name":"s3cret","more":true}' });
  assert.deepEqual(found(operation, counterexample, { ...refused, body: { error: 'no', code: 's3cret', params: {} } }, meaning, refusal, model.state), [{ says: 'it is not refused as boards.nameRequired', saw: 'refused as "s3cret"' }]);
  assert.deepEqual(found(operation, example, { ...made, after: made.before }, meaning, refusal, model.state), [{ says: 'DomPost "the member has one more board" does not hold after the call' }]);
  assert.deepEqual(inputFound(operation, example, { name: 3 }, meaning), [{ says: 'the input is not a BoardGiven', saw: '.name: expected String, got number' }]);
});
