// What is run for an operation, and what its specification leaves unsaid.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { casesOf, gapsOf, mustOnly, witnessesOf } from '../src/planning.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { SAID } from './said.ts';

const { model } = modelOf({
  ...SAID,
  words: [{
    module: 'shared',
    conditions: [
      { description: 'the requester is signed in', formaldef: '_.before.me != null', violated: 'as visitor -> 401 auth.signedOut' },
      { description: 'the requester is an administrator', formaldef: "_.before.me.role == 'admin'", violated: 'as member -> 403 auth.adminOnly' },
      // What reads no database, and is kept for the complete run all the same: a condition, which a clause says with (+).
      { description: 'others see it', formaldef: 'seenBy.member.me != null' },
      { description: 'and the other administrator', formaldef: 'seenBy.admin.me != null' },
    ],
  }],
});

const operation = (more: Record<string, unknown> = {}) =>
  operationOf('f.yml', { name: 'X', description: 'Makes an x.', agent: 'Member', entry: 'POST /api/x', ReqPre: ['the requester is signed in', 'the requester is an administrator', { description: 'it has a name', formaldef: 'true' }], examples: [{ when: 'made', given: 'test/base, as admin', input: { name: 'x' }, then: 201 }], ...more }, model).operation;

test('a condition that says how it is violated gives a counterexample to every operation that says it', () => {
  const generated = casesOf(operation(), model).filter((kase) => kase.generated);
  assert.deepEqual(generated.map((kase) => [kase.for, kase.given, kase.input, kase.then]), [
    ['the requester is signed in', { seed: 'test/base', actor: 'visitor' }, { name: 'x' }, { status: 401, code: 'auth.signedOut' }],
    ['the requester is an administrator', { seed: 'test/base', actor: 'member' }, { name: 'x' }, { status: 403, code: 'auth.adminOnly' }],
  ]);
  assert.deepEqual(generated.map((kase) => [kase.name, kase.description]), [['X/ReqPre/1/violated', 'called as visitor'], ['X/ReqPre/2/violated', 'called as member']]);
});

test('a generated counterexample is written where the condition that gives it is', () => {
  const generated = casesOf(operation(), model).filter((kase) => kase.generated);
  assert.deepEqual(generated.map((kase) => kase.source), model.conditions.filter((condition) => condition.violated).map((condition) => condition.source));
  assert.deepEqual(generated.map((kase) => kase.source), ['shared/conditions.yml', 'shared/conditions.yml']);
});

test('none is made without an example to start from, or when the example is already called by who violates it', () => {
  assert.deepEqual(casesOf(operation({ examples: [] }), model), []);
  const asMember = operation({ examples: [{ when: 'made', given: 'test/base, as member', then: 201 }] });
  assert.deepEqual(casesOf(asMember, model).filter((kase) => kase.generated).map((kase) => kase.given.actor), ['visitor']);
});

test('who a formaldef looks through the eyes of is signed in too', () => {
  const looking = operation({ ReqPost: [{ description: 'others see it', formaldef: 'any(_.after.seenBy.member.boards, b ~> true) && _.after.seenBy.admin.me != null' }] });
  assert.deepEqual(witnessesOf(looking, looking.cases[0]!), ['member', 'admin']);
  assert.deepEqual(witnessesOf(operation(), operation().cases[0]!), []);
  // What triggers the operation is told: who it names looks on for no case.
  const triggered = operation({ ReqTrig: [{ description: 'somebody else has none', formaldef: 'count(seenBy.admin.boards) == 0' }] });
  assert.deepEqual(witnessesOf(triggered, triggered.cases[0]!), []);
});

test('the fast run tells what is checked in the complete run only, and looks through nobody\'s eyes for it', () => {
  const written = operation({
    ReqPost: [{ description: 'it is listed', formaldef: 'true' }, '(+) others see it'],
    examples: [{ when: 'made', given: 'test/base, as admin', input: { name: 'x' }, then: 201, and: ['(+) and the other administrator', { description: 'it is answered', formaldef: 'true' }] }],
  });
  const fast = mustOnly(written);
  assert.deepEqual(fast.clauses.filter((clause) => clause.kind === 'ReqPost').map((clause) => [clause.description, clause.mark, clause.formaldef]), [['it is listed', 'checked', 'true'], ['others see it', 'complete', undefined]]);
  assert.deepEqual(fast.cases[0]!.and.map((clause) => clause.formaldef), [undefined, 'true']);
  assert.deepEqual(witnessesOf(written, written.cases[0]!), ['member', 'admin']);
  assert.deepEqual(witnessesOf(fast, fast.cases[0]!), []);
});

test('what nothing checks is told as a gap: a rule, a ReqPre, that no counterexample violates; a DomPre need not be', () => {
  const one = operation({ DomPre: [{ description: 'it is not made yet', formaldef: 'true' }], DomPost: [{ description: 'it is made', formaldef: 'true' }] });
  assert.deepEqual(gapsOf(one, casesOf(one, model)), ['no counterexample violates "it has a name"']);
  assert.deepEqual(gapsOf(operation({ DomPre: ['it is not made yet'], DomPost: ['it is made'], examples: [] }), []), ['no example shows it succeed', 'no counterexample violates "the requester is signed in"', 'no counterexample violates "the requester is an administrator"', 'no counterexample violates "it has a name"']);
});

test('the clauses are what the operation is, then what the rules demand of it, whatever order the file says them in', () => {
  const one = operation({ ReqPost: [{ description: 'it is listed', formaldef: 'true' }], DomPost: [{ description: 'it is made', formaldef: 'true' }], DomPre: ['it is not made yet'] });
  assert.deepEqual(one.clauses.map((clause) => clause.kind), ['DomPre', 'DomPost', 'ReqPre', 'ReqPre', 'ReqPre', 'ReqPost']);
});

test('an operation that does not say its transition, every rule aside, is told as a gap: its DomPre and its DomPost; an observation makes none, and is asked none', () => {
  const said = (more: Record<string, unknown>, observes = false) => {
    const one = operationOf('f.yml', { name: 'X', description: 'Does an x.', agent: 'Member', entry: 'POST /api/x', examples: [{ when: 'done', given: 'test/base, as member', then: 200 }], ...more }, model, observes).operation;
    return gapsOf(one, casesOf(one, model));
  };
  assert.deepEqual(said({}), ['no DomPre says the state it starts from', 'no DomPost says the state it makes']);
  assert.deepEqual(said({ DomPost: ['it is done'] }), ['no DomPre says the state it starts from']);
  // Told, it is said: the transition need not be checked to be written down, nor shown refused.
  assert.deepEqual(said({ DomPre: ['( ) it is not done yet'], DomPost: ['( ) it is done'] }), []);
  assert.deepEqual(said({}, true), []);
});
