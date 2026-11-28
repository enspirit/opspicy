// What an operation monitors and controls: the states its formaldefs read, and when; derived when
// its file says nothing of them, and checked when it says them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelOf } from '../src/modelling.ts';
import { observedIn, reachOf, reachProblems, statesRead } from '../src/reach.ts';
import { operationOf } from '../src/reading.ts';
import { SAID, state, word } from './said.ts';

const { model } = modelOf({
  ...SAID,
  state: { state: [state('expenses', 'GET /api/expenses'), state('balances', 'GET /api/balances'), state('me', 'GET /api/me')] },
  words: [{ area: 'expenses', functions: [word('owed(who)', 'find(balances, b ~> b.who == who).balance'), word('expense(id)', 'find(expenses, e ~> e.id == id)')], predicates: [word('balanced', 'sum(map(balances, b ~> b.balance)) == 0')] }],
});
const read = (text: string, at: 'before' | 'after' = 'after'): [string[], string[]] => {
  const found = statesRead(text, at, model);
  return [[...found.before], [...found.after]];
};

test('a state is read at the moment of the expression, before the call through old, through the words it names, and through anybody\'s eyes', () => {
  const cases: [string, 'before' | 'after', [string[], string[]]][] = [
    ['count(expenses) > 0', 'before', [['expenses'], []]],
    ['count(expenses) == count(old.expenses) + 1', 'after', [['expenses'], ['expenses']]],
    // A word reads what its formaldef reads, at the moment of what names it.
    // What `old.` names is read before the call; what it is given is read where it is written.
    ['owed(me) == old.owed(me) + 1', 'after', [['balances'], ['balances', 'me']]],
    ['balanced', 'after', [[], ['balances']]],
    ['seenBy.cy.expense(output.id) != null', 'after', [[], ['expenses']]],
    ['old.seenBy.cy.balances == null', 'after', [['balances'], []]],
    ['_.before.expenses == _.after.expenses', 'after', [['expenses'], ['expenses']]],
    ['let e = old.expense(input.id) in e.amount > 0', 'after', [['expenses'], []]],
  ];
  for (const [text, at, found] of cases) assert.deepEqual(read(text, at), found, text);
});

test('what only looks like a state is none: a member, a name a lambda or a let binds, a text', () => {
  for (const text of ['input.expenses == 1', 'all(input.ids, expenses ~> expenses > 0)', 'let balances = 1 in balances', "'expenses' == input.label", 'db.expenses != null']) assert.deepEqual(read(text), [[], []], text);
  // What Elo cannot read reads nothing: the suite is told it elsewhere.
  assert.deepEqual(read('count(expenses'), [[], []]);
});

const operation = (more: Record<string, unknown>, observes = false) =>
  operationOf('expenses/operations/X.yml', { name: 'X', description: 'x', agent: 'Member', entry: 'POST /x', examples: [{ when: 'x', given: 'test/base, as member', then: 200 }], ...more }, model, observes);

test('derived, an operation controls what a postcondition reads after the call, and monitors what it reads before, and after without controlling it', () => {
  const settle = operation({ ReqPre: [{ 'it owes': 'owed(me) < 0' }], DomPost: [{ 'it owes less': 'owed(me) > old.owed(me)' }], ReqPost: [{ 'it is no expense': 'expenses == old.expenses' }] });
  // A postcondition that says a state is unchanged reads it after the call too: derived, controls is what it may change.
  assert.deepEqual(settle.operation.reach, { monitors: ['expenses', 'balances', 'me'], controls: ['expenses', 'balances', 'me'], said: { monitors: false, controls: false } });
  // An observation controls nothing, and monitors what it reads.
  const listed = operation({ ReqPost: [{ 'it tells them': 'output == balances' }] }, true);
  assert.deepEqual(listed.operation.reach, { monitors: ['balances'], controls: [], said: { monitors: false, controls: false } });
  // What a case is given, computed from the state, is read before the call.
  const given = operation({ examples: [{ when: 'x', given: 'test/base, as member', input: '{ id: first(expenses).id }', then: 200 }] });
  assert.deepEqual(given.operation.reach.monitors, ['expenses']);
});

test('said, its lists are its own: what it reads after the call and does not control, it monitors', () => {
  const clauses = { ReqPre: [{ 'it owes': 'owed(me) < 0' }], ReqPost: [{ 'it is no expense': 'expenses == old.expenses' }] };
  const controlled = operation({ ...clauses, controls: ['balances'] });
  assert.deepEqual([controlled.problems, controlled.operation.reach], [[], { monitors: ['expenses', 'balances', 'me'], controls: ['balances'], said: { monitors: false, controls: true } }]);
  const both = operation({ ...clauses, monitors: ['balances', 'expenses', 'me'], controls: ['balances'] });
  assert.deepEqual([both.problems, both.operation.reach.said], [[], { monitors: true, controls: true }]);
});

test('what an operation says of its reach and cannot be is told, and the file is not read', () => {
  const told = (more: Record<string, unknown>, observes = false): string => operation(more, observes).problems.join('\n');
  assert.match(told({ controls: ['wallets'] }), /X\.yml: "wallets" is not a state of state\.yml: an operation monitors and controls states/);
  assert.match(told({ monitors: 'balances' }), /X\.yml: "monitors" says a list of states, by their names, got "balances"/);
  assert.match(told({ controls: ['balances'] }, true), /X\.yml: an observation changes nothing: it controls no state/);
  assert.match(told({ ReqPost: [{ 'it is kept': 'count(expenses) > 0' }], monitors: ['balances'], controls: [] }), /X\.yml: it reads "expenses", which it says it neither monitors nor controls/);
  // Said, controls need not cover what a postcondition reads: it may read a state it does not change, and monitor it.
  assert.deepEqual(reachProblems({ observes: false, clauses: [], cases: [] }, model, reachOf({ observes: false, clauses: [], cases: [] }, model, { controls: [] })), []);
});

test('the fast run observes what an operation monitors and controls, and every state where a formaldef reads what was observed whole', () => {
  const all = ['expenses', 'balances', 'me'];
  const listed = operation({ ReqPost: [{ 'it tells them': 'output == balances' }] }, true).operation;
  assert.deepEqual(observedIn(listed.reach, all), ['balances']);
  for (const whole of ['nothingChanged', "fetch(_, 'after') != null"]) {
    const reading = operation({ ReqPost: [{ 'it is read whole': whole }] }).operation;
    assert.deepEqual([reading.reach.whole, observedIn(reading.reach, all)], [true, all], whole);
  }
  // `_.before.<state>` and `_.after.<state>` name their state: nothing is read whole.
  assert.equal(operation({ ReqPost: [{ 'it is kept': '_.after.expenses == _.before.expenses' }] }).operation.reach.whole, undefined);
});
