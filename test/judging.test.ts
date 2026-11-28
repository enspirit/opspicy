// What a case shows, from what was observed around one call: no server, no mock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { whole } from '../src/finding.ts';
import { changed, inputMisfit as inputFound, judge as found } from '../src/judging.ts';
import type { Observed } from '../src/judging.ts';
import { meaningOf } from '../src/meaning.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { SAID, state } from './said.ts';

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
  assert.deepEqual(judge(operation, example, made, meaning, refusal), []);
});

test('what does not hold around an example is told', () => {
  const cases: [Partial<Observed>, RegExp][] = [
    [{ before: { me: null, boards: [] } }, /ReqPre "the requester is signed in" does not hold before the call/],
    [{ status: 200 }, /answered 200 where 201 is said/],
    [{ body: { id: 1 } }, /what is answered is not a Board/],
    [{ body: { id: '1', name: 'x' } }, /what is answered is not a Board: \.id: expected a number, got the text "1"/],
    [{ after: { me, boards: [] } }, /DomPost "the member has one more board" does not hold after the call/],
  ];
  for (const [change, told] of cases) assert.match(judge(operation, example, { ...made, ...change }, meaning, refusal).join('\n'), told);
});

test('a counterexample passes when it violates what it is for and nothing else, is refused as said, and changes nothing', () => {
  assert.deepEqual(judge(operation, counterexample, refused, meaning, refusal), []);
});

test('what a counterexample does not show is told', () => {
  const cases: [Partial<Observed>, RegExp][] = [
    [{ input: { name: 'x' } }, /"it has a name" holds before the call: the case does not violate what it is for/],
    [{ before: { me: null, boards: [] }, after: { me: null, boards: [] } }, /violates more than what it is for/],
    [{ body: { error: 'no', code: 'boards.other', params: {} } }, /it is not refused as boards\.nameRequired: refused as "boards\.other"/],
    [{ body: { error: 'no' } }, /what is answered is not a Refusal/],
    [{ after: { me, boards: [{ id: 1 }] } }, /the call was refused, yet this is not as it was: boards/],
  ];
  for (const [change, told] of cases) assert.match(judge(operation, counterexample, { ...refused, ...change }, meaning, refusal).join('\n'), told);
});

test('a counterexample from a condition answers only for the condition it violates', () => {
  const generated = { ...counterexample, generated: true, for: 'the requester is signed in' };
  const observed = { ...refused, before: { me: null, boards: [] }, after: { me: null, boards: [] }, body: { error: 'no', code: 'boards.nameRequired', params: {} } };
  assert.deepEqual(judge(operation, generated, observed, meaning, refusal), []);
});

test('a formaldef that cannot be decided, or gives something else than true or false, is told', () => {
  const { operation: odd } = operationOf('f.yml', { name: 'X', description: 'x', agent: 'Member', entry: 'POST /x', ReqPost: [{ 'a number': 'count(_.after.boards)' }, { unreadable: 'upper(1)' }], examples: [{ when: 'x', given: 'test/base, as member', then: 201 }] }, model);
  const told = judge(odd, odd.cases[0]!, made, meaning, refusal).join('\n');
  assert.match(told, /ReqPost "a number" is neither true nor false: it gives 1/);
  assert.match(told, /"unreadable" could not be decided/);
});

test('a route that reads changes nothing', () => {
  const { operation: reading } = operationOf('f.yml', { name: 'ListBoards', description: 'x', agent: 'Member', entry: 'GET /api/boards', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }] }, model);
  assert.match(judge(reading, reading.cases[0]!, { ...made, status: 200 }, meaning, refusal).join('\n'), /a route that reads changes nothing, yet this is not as it was: boards/);
});

test('an observation changes nothing, whatever the method it is entered by', () => {
  const written = { name: 'TryFilter', description: 'x', agent: 'Member', entry: 'POST /api/boards/try', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }] };
  const { operation: trying } = operationOf('boards/observations/TryFilter.yml', written, model, true);
  assert.match(judge(trying, trying.cases[0]!, { ...made, status: 200 }, meaning, refusal).join('\n'), /an observation changes nothing, yet this is not as it was: boards/);
  assert.deepEqual(judge(trying, trying.cases[0]!, { ...made, after: made.before, status: 200 }, meaning, refusal), []);
  // An operation may change what it controls, and nothing else: saying nothing of the boards, it does not control them.
  const { operation: changing } = operationOf('boards/operations/TryFilter.yml', written, model);
  assert.deepEqual(judge(changing, changing.cases[0]!, { ...made, status: 200 }, meaning, refusal), ['"boards" changed, which TryFilter does not control']);
  const { operation: controlling } = operationOf('boards/operations/TryFilter.yml', { ...written, controls: ['boards'] }, model);
  assert.deepEqual(judge(controlling, controlling.cases[0]!, { ...made, status: 200 }, meaning, refusal), []);
});

test('what changed is named: of the state, of the relations, of what others see', () => {
  assert.deepEqual(changed({ boards: [1], db: { users: [1], boards: [] }, seenBy: { admin: { boards: [] } } }, { boards: [1], db: { users: [2], boards: [] }, seenBy: { admin: { boards: [1] } } }), ['db.users', 'seenBy.admin.boards']);
  assert.deepEqual(changed({ a: 1 }, { a: 1 }), []);
  // A state that is a record is named whole, whoever sees it: what an operation controls is a state.
  assert.deepEqual(changed({ me: { name: 'a', role: 'user' }, seenBy: { admin: { me: { name: 'a', organization: { name: 'o' } } } } }, { me: { name: 'b', role: 'user' }, seenBy: { admin: { me: { name: 'b', organization: { name: 'p' } } } } }), ['me', 'seenBy.admin.me']);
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
  assert.deepEqual(found(operation, example, answered, meaning, refusal), [{ says: 'answered 500 where 201 is said', saw: '{"error":"It broke: s3cret."}' }]);
  assert.deepEqual(found(operation, example, { ...made, body: { id: 1, name: 's3cret', more: true } }, meaning, refusal).at(0), { says: 'what is answered is not a Board', saw: '.more: unexpected attribute — {"id":1,"name":"s3cret","more":true}' });
  assert.deepEqual(found(operation, counterexample, { ...refused, body: { error: 'no', code: 's3cret', params: {} } }, meaning, refusal), [{ says: 'it is not refused as boards.nameRequired', saw: 'refused as "s3cret"' }]);
  assert.deepEqual(found(operation, example, { ...made, after: made.before }, meaning, refusal), [{ says: 'DomPost "the member has one more board" does not hold after the call' }]);
  assert.deepEqual(inputFound(operation, example, { name: 3 }, meaning), [{ says: 'the input is not a BoardGiven', saw: '.name: expected String, got number' }]);
});
