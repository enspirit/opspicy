// The counterexamples a type gives: each way an input can miss the type of its operation, in one
// change. Pure: Elo reads the types, and nothing is called.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fuzzedOf, mutated, mutationsOf } from '../src/fuzzing.ts';
import { meaningOf } from '../src/meaning.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import type { Entry } from '../src/suite.ts';
import { SAID } from './said.ts';

const TYPES = `
Who = String
Whos = [Who]
Cents = Int(c | c > 0)
Label = String(s | 'expenses.labelRequired': length(trim(s)) > 0, length(s) <= 50)
ExpenseGiven = { label: Label, amount: Cents, shared: Bool, when :? Date, sharedBy: Whos(l | count(unique(l)) == count(l), 'expenses.sharedByNobody': count(l) > 0), filter: { box :? String, ... } }
ExpenseId = { id: Int }
Listing = { box :? String, page :? Int(p | p >= 1) }
Names = [String]
`;
const POST: Entry = { method: 'POST', path: '/api/expenses' };
const lunch = { label: 'Lunch', amount: 1200, shared: true, sharedBy: ['ann', 'bob'], filter: {} };
const meaning = meaningOf(TYPES);
const said = (type: string, entry: Entry, value?: unknown): string[] => mutationsOf(TYPES, type, entry, value === undefined ? { known: false } : { known: true, value }).map((one) => one.says);

test('an input said as data is changed where it has something: an attribute left out, one the type does not name, a value of another kind, each constraint broken alone', () => {
  assert.deepEqual(said('ExpenseGiven', POST, lunch), [
    '.: a text for an ExpenseGiven',
    '.label: left out',
    '.label: a list for a Label',
    '.label: an empty text (expenses.labelRequired)',
    '.label: a text of 51 characters',
    '.amount: left out',
    '.amount: a text for a Cents',
    '.amount: 0',
    '.shared: left out',
    '.shared: a text for a Bool',
    // What may be absent, and is, is still of its type where it is said.
    '.when: a list for a Date',
    '.sharedBy: left out',
    '.sharedBy: a text for a Whos',
    '.sharedBy: a list that repeats itself',
    '.sharedBy: an empty list (expenses.sharedByNobody)',
    '.sharedBy.0: a list for a Who',
    '.filter: left out',
    '.filter: a text for a record',
    '.filter.box: a list for a String',
    // The input is closed, and its filter is not: only the first is given an attribute it does not name.
    '.extra: an attribute the type does not name',
  ]);
});

test('each change makes of an input of the type one that is not, and the constraint it breaks is the one it says: its label is the code it is refused with', () => {
  assert.equal(meaning.misfit('ExpenseGiven', lunch), null);
  const all = mutationsOf(TYPES, 'ExpenseGiven', POST, { known: true, value: lunch });
  for (const one of all) assert.notEqual(meaning.misfit('ExpenseGiven', mutated(lunch, one)), null, one.says);
  assert.deepEqual(all.filter((one) => one.label).map((one) => [one.says, one.label, meaning.misfit('ExpenseGiven', mutated(lunch, one))]), [
    ['.label: an empty text (expenses.labelRequired)', 'expenses.labelRequired', ".label: constraint 'expenses.labelRequired' failed"],
    ['.sharedBy: an empty list (expenses.sharedByNobody)', 'expenses.sharedByNobody', ".sharedBy: constraint 'expenses.sharedByNobody' failed"],
  ]);
  // The input it is made from is left as it was.
  assert.deepEqual(lunch, { label: 'Lunch', amount: 1200, shared: true, sharedBy: ['ann', 'bob'], filter: {} });
  assert.deepEqual(mutated(lunch, all.find((one) => one.says === '.sharedBy: a list that repeats itself')!), { ...lunch, sharedBy: ['ann', 'bob', 'ann', 'bob'] });
  assert.deepEqual(mutated(lunch, all.find((one) => one.says === '.amount: left out')!), { label: 'Lunch', shared: true, sharedBy: ['ann', 'bob'], filter: {} });
});

test('an input the state gives is changed where the type says something must be: nothing of a list, whose items are not known, and no list that repeats itself', () => {
  const unknown = said('ExpenseGiven', POST);
  assert.deepEqual(said('ExpenseGiven', POST, lunch).filter((one) => !unknown.includes(one)), ['.sharedBy: a list that repeats itself', '.sharedBy.0: a list for a Who']);
  assert.deepEqual(unknown.filter((one) => !said('ExpenseGiven', POST, lunch).includes(one)), []);
});

test('what the entry takes in its route, or as the query of a GET, is a text there: it is not left out of a route, and is of another kind only where a text is not one', () => {
  assert.deepEqual(said('ExpenseId', { method: 'DELETE', path: '/api/expenses/:id' }, { id: 3 }), ['.id: a text for an Int', '.extra: an attribute the type does not name']);
  assert.deepEqual(mutated({ id: 3 }, mutationsOf(TYPES, 'ExpenseId', { method: 'DELETE', path: '/api/expenses/:id' }, { known: true, value: { id: 3 } })[0]!), { id: 'x' });
  // A query says no list and no number that is not its digits: a text is a text, whatever is given for it.
  assert.deepEqual(said('Listing', { method: 'GET', path: '/api/emails' }, { page: 2 }), ['.page: a text for an Int', '.page: 0', '.extra: an attribute the type does not name']);
  // As a body, the same is of any kind.
  assert.deepEqual(said('Listing', POST, { page: 2 }), ['.: a text for a Listing', '.box: a list for a String', '.page: a text for an Int', '.page: 0', '.extra: an attribute the type does not name']);
  assert.deepEqual(said('Names', POST, ['ann']), ['.: a text for a Names', '.0: a list for a String']);
  assert.deepEqual(said('Unknown', POST, {}), []);
});

test('an input that has nothing where a change is made keeps the case from running, and says so', () => {
  const [inFilter] = mutationsOf(TYPES, 'ExpenseGiven', POST, { known: false }).filter((one) => one.says.startsWith('.filter.box'));
  assert.throws(() => mutated({ label: 'x' }, inFilter!), /the input has nothing at \.filter to change: \.filter\.box: a list for a String/);
  assert.throws(() => mutated(null, inFilter!), /the input has nothing at \.filter to change/);
});

const { model } = modelOf({ ...SAID, words: [{ module: 'shared', types: TYPES, conditions: [{ description: 'the requester is signed in', formaldef: 'true', violated: 'as visitor -> 401 auth.signedOut' }] }] });
const operation = (more: Record<string, unknown> = {}) =>
  operationOf('expenses/operations/AddExpense.yml', { name: 'AddExpense', description: 'Adds one.', agent: 'Member', entry: 'POST /api/expenses', input: 'ExpenseGiven', ReqPre: ['the requester is signed in'], examples: [{ when: 'the state gives it', given: 'test/base, as member', input: '{ label: world.label }', then: 201 }, { when: 'a lunch', given: 'test/base, as admin', input: lunch, then: 201 }], ...more }, model).operation;
const REFUSED = { status: 400, code: 'request.invalid' };

test('the type of its input gives an operation counterexamples: its first example that says its input as data, changed, for the type, refused as the suite says or by the label of what is broken', () => {
  const cases = fuzzedOf(operation(), TYPES, REFUSED);
  assert.equal(cases.length, 20);
  assert.deepEqual(cases.slice(0, 4).map((kase) => [kase.name, kase.kind, kase.description, kase.for, kase.given, kase.input, kase.then, kase.generated]), [
    ['AddExpense/fuzzed/1', 'counterexample', '.: a text for an ExpenseGiven', 'ExpenseGiven', { seed: 'test/base', actor: 'admin' }, lunch, REFUSED, true],
    ['AddExpense/fuzzed/2', 'counterexample', '.label: left out', 'ExpenseGiven', { seed: 'test/base', actor: 'admin' }, lunch, REFUSED, true],
    ['AddExpense/fuzzed/3', 'counterexample', '.label: a list for a Label', 'ExpenseGiven', { seed: 'test/base', actor: 'admin' }, lunch, REFUSED, true],
    ['AddExpense/fuzzed/4', 'counterexample', '.label: an empty text (expenses.labelRequired)', 'ExpenseGiven', { seed: 'test/base', actor: 'admin' }, lunch, { status: 400, code: 'expenses.labelRequired' }, true],
  ]);
  assert.ok(cases.every((kase) => kase.mutation?.says === kase.description));
});

test('with no example that says its input as data, the first is changed once the state gave it; and no example, or no type, gives nothing', () => {
  const [first] = operation().cases;
  const cases = fuzzedOf(operation({ examples: [{ when: 'the state gives it', given: 'test/base, as member', input: '{ label: world.label }', then: 201 }] }), TYPES, REFUSED);
  assert.deepEqual([cases.length, cases[0]!.input, cases[0]!.given], [18, first!.input, { seed: 'test/base', actor: 'member' }]);
  assert.deepEqual(fuzzedOf(operation({ examples: [] }), TYPES, REFUSED), []);
  assert.deepEqual(fuzzedOf(operation({ input: undefined }), TYPES, REFUSED), []);
});
