// What a case reads of the state: the state variables the formaldefs of its clauses read, as
// narrowly as they say, before the call and after it. Derived from the clauses alone: nothing else
// is said of what an operation reads or changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelOf } from '../src/modelling.ts';
import { mustOnly } from '../src/planning.ts';
import { readByCase, readsOf } from '../src/reach.ts';
import { operationOf } from '../src/reading.ts';
import type { Case, Operation } from '../src/suite.ts';
import { shown } from '../src/variables.ts';
import { SAID, state, word } from './said.ts';

const { model, problems } = modelOf({
  ...SAID,
  system: { modules: [{ name: 'expenses', description: 'The expenses.' }] },
  words: [{
    module: 'expenses',
    state: [state('expenses', 'GET /api/expenses', { item: 'expense(id)' }), { ...state('balances', 'GET /api/balances', { item: 'balance(who)' }), db: { table: 'balances', attributes: ['balance'] } }, state('me', 'GET /api/me')],
    functions: [word('owed(who)', 'balance(who).balance'), word('caller', 'world.requester.name'), word('ids(things)', 'map(things, thing ~> thing.id)'), word('withId(things, id)', 'find(things, thing ~> thing.id == id)'), word('twice(n)', 'n * 2')],
    predicates: [word('balanced', 'sum(map(balances, b ~> b.balance)) == 0'), word('inTheGroup(who)', 'balance(who) != null')],
    // What reads no database, and is kept for the complete run all the same: a condition, which a clause says with (+).
    conditions: [{ description: 'the balances sum to zero, still', formaldef: 'balanced' }],
  }],
});

/** What an expression reads, each as it is said: the moment, whose eyes when they are not the requester's, and the variable. */
const read = (text: string, at: 'before' | 'after' = 'after'): string[] => readsOf(text, at, model).reads.map((one) => `${one.when} ${one.by ? `seenBy.${one.by}.` : ''}${one.via === 'db' ? 'db.' : ''}${shown(one.ref, model)}`);

test('the state of the test reads', () => assert.deepEqual(problems, []));

test('a variable is read as narrowly as the expression says: a collection, one item by its key, one attribute of it, an attribute of every item', () => {
  const cases: [string, 'before' | 'after', string[]][] = [
    // The collection: which items there are, and nothing of them.
    ['count(expenses) > 0', 'before', ['before expenses']],
    ['expenses != null', 'before', ['before expenses']],
    ["count(expenses | []) == 0", 'before', ['before expenses']],
    // One item, by a key that is said of what the operation is given: whole, or one attribute of it.
    ['expense(input.id) != null', 'before', ['before expense(input.id)']],
    ['expense(input.id).amount > 0', 'before', ['before expense(input.id).amount']],
    ["expense(twice(input.id) + 1).label == 'x'", 'before', ['before expense((twice(input.id) + 1)).label']],
    // Every item: one attribute of each, or each whole.
    ['all(expenses, e ~> e.amount > 0)', 'before', ['before expenses(*).amount']],
    ["count(filter(expenses, e ~> e.paidBy == 'ann')) == 1", 'before', ['before expenses(*).paidBy', 'before expenses']],
    ['find(balances, b ~> b.balance > 0).who', 'before', ['before balances(*).balance', 'before balances(*).who']],
    ['any(expenses, e ~> e == input)', 'before', ['before expenses(*)']],
    // All of it: the collection and every item.
    ['expenses == input.expenses', 'before', ['before expenses', 'before expenses(*)']],
    ['first(expenses).id == 1', 'before', ['before expenses', 'before expenses(*)']],
    // A variable that is no collection: whole, or one attribute.
    ['me != null', 'before', ['before me']],
    ["me.name == 'ann'", 'before', ['before me.name']],
  ];
  for (const [text, at, found] of cases) assert.deepEqual(read(text, at), found, text);
});

test('a variable is read at the moment of the expression, before the call through old, and through whatever eyes: somebody else\'s, the database\'s', () => {
  const cases: [string, string[]][] = [
    ['count(expenses) == count(old.expenses) + 1', ['after expenses', 'before expenses']],
    ['expense(input.id).amount == old.expense(input.id).amount', ['after expense(input.id).amount', 'before expense(input.id).amount']],
    ["seenBy.cy.expense(output.id).paidBy == 'bob'", ['after seenBy.cy.expense(output.id).paidBy']],
    ['old.seenBy.cy.balances == null', ['before seenBy.cy.balances']],
    ['_.before.expenses == _.after.expenses', ['before expenses', 'before expenses(*)', 'after expenses', 'after expenses(*)']],
    ['db.balance(input.to).balance == 0', ['after db.balance(input.to).balance']],
    ['count(db.balances) == count(old.db.balances)', ['after db.balances', 'before db.balances']],
    ['_.before.db.balances == null', ['before db.balances']],
  ];
  for (const [text, found] of cases) assert.deepEqual(read(text), found, text);
});

test('a predicate or a function reads what its formaldef reads, of what it is given and at the moment of what names it', () => {
  const cases: [string, string[]][] = [
    // What reads no state is a key, said by its name.
    ['owed(caller) == old.owed(caller) + input.amount', ['after balance(caller).balance', 'before balance(caller).balance']],
    ['seenBy.cy.owed(input.to) == 0', ['after seenBy.cy.balance(input.to).balance']],
    ['balanced', ['after balances(*).balance']],
    // Given a collection, it reads of it what it does with it.
    ['ids(expenses) == ids(old.expenses)', ['after expenses(*).id', 'before expenses(*).id']],
    ["withId(expenses, input.id).label == 'x'", ['after expense(input.id).label']],
    // A `let` names what it is given: the item is read by what is then read of it.
    ['let e = old.expense(input.id), n = count(e.sharedBy) in all(e.sharedBy, w ~> owed(w) * n > e.amount)', ['before expense(input.id).sharedBy', 'after balances(*).balance', 'before expense(input.id).amount']],
  ];
  for (const [text, found] of cases) assert.deepEqual(read(text), found, text);
});

test('an item is known by its key where the key reads no state, and is known when the item is read: otherwise it is any of them', () => {
  const cases: [string, string[]][] = [
    // A key the state gives is one no link can say.
    ['owed(me.name) < 0', ['after me.name', 'after balances(*).balance']],
    ['expense(first(expenses).id) != null', ['after expenses', 'after expenses(*)']],
    // What the answer names is not known before the call.
    ['expense(output.id) != null && old.expense(output.id) == null', ['after expense(output.id)', 'before expenses(*)']],
    // A lambda that says the key and nothing else says the item; any other says each of them.
    ['find(expenses, e ~> e.id == input.id).amount', ['after expense(input.id).amount']],
    ['find(expenses, e ~> input.id == e.id) != null', ['after expense(input.id)']],
    ['find(db.balances, b ~> b.who == input.to).balance', ['after db.balance(input.to).balance']],
    ['find(expenses, e ~> e.id == input.id && e.amount > 0).label', ['after expenses(*).id', 'after expenses(*).amount', 'after expenses(*).label']],
    ['find(expenses, e ~> e.id == e.amount) != null', ['after expenses(*).id', 'after expenses(*).amount', 'after expenses(*)']],
  ];
  for (const [text, found] of cases) assert.deepEqual(read(text), found, text);
});

test('a key that is each of a list the operation is given names each of those items: what a lambda over that list reads by it', () => {
  const cases: [string, string[]][] = [
    ['all(input.sharedBy, w ~> inTheGroup(w))', ['after balance(input.sharedBy)']],
    ['all(input.sharedBy, w ~> w == caller || owed(w) < old.owed(w))', ['after balance(input.sharedBy).balance', 'before balance(input.sharedBy).balance']],
    ['any(input.ids, id ~> expense(id).amount > 0) && count(filter(output.made, id ~> old.expense(id) != null)) == 0', ['after expense(input.ids).amount', 'before expenses(*)']],
    // Each of a list the state gives, or something made of each, is no key: the item is any of them.
    ['all(old.expense(input.id).sharedBy, w ~> owed(w) < 0)', ['before expense(input.id).sharedBy', 'after balances(*).balance']],
    ['all(input.shares, s ~> owed(s.who) < 0)', ['after balances(*).balance']],
    ['all(input.sharedBy, w ~> owed(upper(w)) < 0)', ['after balances(*).balance']],
  ];
  for (const [text, found] of cases) assert.deepEqual(read(text), found, text);
});

test('what only looks like a state is none: a member, a name a lambda or a let binds, a text', () => {
  for (const text of ['input.expenses == 1', 'all(input.ids, expenses ~> expenses > 0)', 'let balances = 1 in balances', "'expenses' == input.label", 'db.nothing != null', 'all(input.ids, expense ~> expense(1) > 0)']) assert.deepEqual(read(text), [], text);
  // What Elo cannot read reads nothing: the suite is told it elsewhere.
  assert.deepEqual(read('count(expenses'), []);
});

test('what was observed whole is read where no variable says it: nothingChanged, and `_`, `old` or `db` handed on', () => {
  for (const whole of ['nothingChanged', "fetch(_, 'after') != null", "fetch(old, 'db') == null", 'count(keys(db)) > 0']) assert.equal(readsOf(whole, 'after', model).whole, true, whole);
  for (const named of ['_.after.expenses == _.before.expenses', 'old.balances != null', 'db.balances != null', '_.input.id == 1']) assert.equal(readsOf(named, 'after', model).whole, false, named);
});

const operation = (more: Record<string, unknown>, observes = false) =>
  operationOf('expenses/operations/X.yml', { name: 'X', description: 'x', agent: 'Member', entry: 'POST /x', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }], ...more }, model, observes);
const names = (refs: { variable: string }[]): string[] => refs.map((ref) => shown(ref as never, model));
/** What a case reads of the state, each as it is said, before and after the call. */
const readsOfCase = (one: Operation, kase: Case): string[] => readByCase(one, kase, model).reads.map((each) => `${each.when} ${shown(each.ref, model)}`);

test('what a case reads is derived from its clauses alone: the operation says nothing of what it reads, and nothing of what it changes', () => {
  const settle = { ReqPre: [{ description: 'it owes', formaldef: 'owed(caller) < 0' }], DomPost: [{ description: 'it owes less', formaldef: 'owed(caller) > old.owed(caller)' }], ReqPost: [{ description: 'it is no expense', formaldef: 'expenses == old.expenses' }] };
  const { operation: one, problems } = operation(settle);
  assert.deepEqual(problems, []);
  assert.deepEqual(readsOfCase(one, one.cases[0]!), ['after balance(caller).balance', 'before balance(caller).balance', 'before balance(caller).balance', 'after expenses', 'after expenses(*)', 'before expenses', 'before expenses(*)']);
  // An observation reads what it tells, and says nothing it may change: there is nothing to say.
  const { operation: looked } = operation({ ReqPost: [{ description: 'it tells them', formaldef: 'output == balances' }] }, true);
  assert.deepEqual(readsOfCase(looked, looked.cases[0]!), ['after balances', 'after balances(*)']);
});

test('what an operation says of what it reads is not read: a file that says `monitors`, `controls`, or a list of them, is told as removed, and the rest of it is read', () => {
  for (const key of ['monitors', 'controls']) {
    const { operation: one, problems } = operation({ ReqPost: [{ description: 'it is kept', formaldef: 'expense(input.id).amount > 0' }], [key]: ['balances'] });
    assert.deepEqual(problems, [`expenses/operations/X.yml: the operation: "${key}" is removed: what the clauses read is derived from them, and nothing says what the operation changes`]);
    assert.equal(one.name, 'X');
  }
});

test('a postcondition may read a state it does not change: it is read after the call, and nothing is said of it', () => {
  const { operation: one } = operation({ ReqPost: [{ description: 'the balance moved', formaldef: 'owed(caller) == 0' }, { description: 'they still sum to zero', formaldef: 'balanced' }, { description: 'it is kept', formaldef: 'expense(output.id).amount == input.amount && expense(output.id) != null' }] });
  assert.deepEqual(readsOfCase(one, one.cases[0]!), ['after balance(caller).balance', 'after balances(*).balance', 'after expense(output.id).amount', 'after expense(output.id)']);
});

test('what a case alone says is its own: its input the state gives, and what it also shows, are read by that case and by no other', () => {
  const written = { DomPost: [{ description: 'it is made', formaldef: 'expense(output.id) != null' }], examples: [{ when: 'x', given: 'test/base, as member', input: '{ id: first(expenses).id }', then: 200, and: [{ description: 'Ann is square', formaldef: "owed('ann') == 0" }] }] };
  const { operation: one } = operation(written);
  assert.deepEqual(readsOfCase(one, one.cases[0]!), ['after expense(output.id)', "after balance('ann').balance", 'before expenses', 'before expenses(*)']);
});

test('what triggers an operation is not read by its cases: no case checks it, and what it reads is that of the rest', () => {
  const written = { ReqTrig: [{ description: 'an expense has no amount', formaldef: 'expense(input.id).amount == null' }, 'on the clock'], DomPost: [{ description: 'it has one', formaldef: 'expense(input.id).amount != null' }] };
  const { operation: one, problems } = operation(written);
  assert.deepEqual(problems, []);
  assert.deepEqual(readsOfCase(one, one.cases[0]!), ['after expense(input.id).amount']);
});

test('a (+) clause is read by a complete run only: a fast run is given the operation without it, and what it reads is not observed', () => {
  const { operation: one } = operation({ ReqPost: [{ description: 'it is kept', formaldef: 'expense(input.id).amount > 0' }, '(+) the balances sum to zero, still'] });
  assert.deepEqual(readsOfCase(one, one.cases[0]!), ['after expense(input.id).amount', 'after balances(*).balance']);
  assert.deepEqual(readsOfCase(mustOnly(one), one.cases[0]!), ['after expense(input.id).amount']);
});
