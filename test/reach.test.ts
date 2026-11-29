// What an operation monitors and controls: the state variables the formaldefs of its clauses
// read, as narrowly as they say, and when; derived when its file says nothing of them, and checked
// when it says them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelOf } from '../src/modelling.ts';
import { reachOf, reachProblems, readByCase, readsOf } from '../src/reach.ts';
import { operationOf } from '../src/reading.ts';
import { shown } from '../src/variables.ts';
import { SAID, state, word } from './said.ts';

const { model, problems } = modelOf({
  ...SAID,
  areas: { areas: [{ name: 'expenses', description: 'The expenses.' }] },
  state: { state: [state('expenses', 'GET /api/expenses', { item: 'expense(id)' }), { ...state('balances', 'GET /api/balances', { item: 'balance(who)' }), db: { table: 'balances', attributes: ['balance'] } }, state('me', 'GET /api/me')] },
  words: [{
    area: 'expenses',
    functions: [word('owed(who)', 'balance(who).balance'), word('caller', 'world.requester.name'), word('ids(things)', 'map(things, thing ~> thing.id)'), word('withId(things, id)', 'find(things, thing ~> thing.id == id)'), word('twice(n)', 'n * 2')],
    predicates: [word('balanced', 'sum(map(balances, b ~> b.balance)) == 0'), word('inTheGroup(who)', 'balance(who) != null')],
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
const reach = (more: Record<string, unknown>, observes = false): [string[], string[]] => {
  const { operation: one } = operation(more, observes);
  return [names(one.reach.monitors), names(one.reach.controls)];
};

test('derived, an operation controls what a postcondition reads after the call, and monitors what it reads before, and after without controlling it', () => {
  const settle = { ReqPre: [{ 'it owes': 'owed(caller) < 0' }], DomPost: [{ 'it owes less': 'owed(caller) > old.owed(caller)' }], ReqPost: [{ 'it is no expense': 'expenses == old.expenses' }] };
  // A postcondition that says a state is unchanged reads it after the call too: derived, controls is what it may change.
  assert.deepEqual(reach(settle), [['expenses', 'expenses(*)', 'balance(caller).balance'], ['expenses', 'expenses(*)', 'balance(caller).balance']]);
  assert.deepEqual(operation(settle).operation.reach.said, { monitors: false, controls: false });
  // An observation controls nothing, and monitors what it reads.
  assert.deepEqual(reach({ ReqPost: [{ 'it tells them': 'output == balances' }] }, true), [['balances', 'balances(*)'], []]);
  // Each variable is named once, by the widest that is read, in the order of the state.
  assert.deepEqual(reach({ ReqPost: [{ 'the balance moved': 'owed(caller) == 0' }, { 'they still sum to zero': 'balanced' }, { 'it is kept': 'expense(output.id).amount == input.amount && expense(output.id) != null' }] }), [[], ['expense(output.id)', 'balances(*).balance']]);
});

test('what a case alone says is its own: neither what it also shows nor an input the state gives says what its operation monitors and controls', () => {
  const written = { DomPost: [{ 'it is made': 'expense(output.id) != null' }], examples: [{ when: 'x', given: 'test/base, as member', input: '{ id: first(expenses).id }', then: 200, and: [{ 'Ann is square': "owed('ann') == 0" }] }] };
  const { operation: one } = operation(written);
  assert.deepEqual([names(one.reach.monitors), names(one.reach.controls)], [[], ['expense(output.id)']]);
  // The case reads them, and so looks at them.
  const seen = readByCase(one, one.cases[0]!, model).reads.map((each) => `${each.when} ${shown(each.ref, model)}`);
  assert.deepEqual(seen, ['after expense(output.id)', "after balance('ann').balance", 'before expenses', 'before expenses(*)']);
});

test('said, its lists are its own: what it reads after the call and does not control, it monitors', () => {
  const clauses = { ReqPre: [{ 'it owes': 'owed(caller) < 0' }], ReqPost: [{ 'it is no expense': 'expenses == old.expenses' }, { 'it is square': 'owed(caller) == 0' }] };
  const controlled = operation({ ...clauses, controls: ['balance(caller).balance'] });
  assert.deepEqual([controlled.problems, names(controlled.operation.reach.monitors), names(controlled.operation.reach.controls), controlled.operation.reach.said], [[], ['expenses', 'expenses(*)', 'balance(caller).balance'], ['balance(caller).balance'], { monitors: false, controls: true }]);
  const both = operation({ ...clauses, monitors: ['balances(*)', 'expenses', 'expenses(*)'], controls: ['balance(caller).balance'] });
  assert.deepEqual([both.problems, both.operation.reach.said], [[], { monitors: true, controls: true }]);
});

test('what an operation says of its reach and cannot be is told, and the file is not read', () => {
  const told = (more: Record<string, unknown>, observes = false): string => operation(more, observes).problems.join('\n');
  assert.match(told({ controls: ['wallets'] }), /X\.yml: "controls": "wallets": "wallets" is not a state variable of state\.yml, nor the item of one/);
  assert.match(told({ monitors: 'balances' }), /X\.yml: "monitors" says a list of state variables, as in \[boards, board\(input\.id\)\.name\], got "balances"/);
  assert.match(told({ controls: ['balances'] }, true), /X\.yml: an observation changes nothing: it controls no state/);
  const reading = { ReqPost: [{ 'it is kept': 'expense(input.id).amount > 0' }], controls: [] };
  assert.match(told({ ...reading, monitors: ['balances'] }), /X\.yml: it reads "expense\(input\.id\)\.amount", which it says it neither monitors nor controls/);
  // What it monitors covers what it reads: the attribute, the item, an attribute of every item, every item.
  for (const wide of ['expense(input.id).amount', 'expense(input.id)', 'expenses(*).amount', 'expenses(*)']) assert.equal(told({ ...reading, monitors: [wide] }), '', wide);
  // Not the collection, which says nothing of what an item is; nor another attribute, nor an item said by another key.
  for (const other of ['expenses', 'expense(input.id).label', 'expense(input.number)', 'expenses(*).label']) assert.match(told({ ...reading, monitors: [other] }), /it reads "expense\(input\.id\)\.amount"/, other);
  // Said, controls need not cover what a postcondition reads: it may read a state it does not change, and monitor it.
  assert.deepEqual(reachProblems({ observes: false, clauses: [] }, model, reachOf({ observes: false, clauses: [] }, model, { controls: [] })), []);
});

test('what triggers an operation is read of the state before it is performed, and is what it monitors: no case looks at it, which no case checks', () => {
  const written = { ReqTrig: [{ 'an expense has no amount': 'expense(input.id).amount == null' }, 'on the clock'], DomPost: [{ 'it has one': 'expense(input.id).amount != null' }] };
  const { operation: one, problems: told } = operation(written);
  assert.deepEqual(told, []);
  // Read before the call, it is monitored, and no part of what the operation controls for that.
  assert.deepEqual([names(one.reach.monitors), names(one.reach.controls)], [['expense(input.id).amount'], ['expense(input.id).amount']]);
  assert.deepEqual(reach({ ReqTrig: [{ 'somebody owes': 'any(balances, b ~> b.balance < 0)' }], DomPost: written.DomPost }), [['balances(*).balance'], ['expense(input.id).amount']]);
  assert.deepEqual(readByCase(one, one.cases[0]!, model).reads.map((each) => `${each.when} ${shown(each.ref, model)}`), ['after expense(input.id).amount']);
});
