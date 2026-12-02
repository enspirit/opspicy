// A specification file as it was written becomes an operation; what cannot be read is told.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from 'yaml';
import { linesOf } from '../src/lines.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { SAID, state } from './said.ts';

const { model } = modelOf({
  ...SAID,
  words: [{
    module: 'shared',
    state: [state('me', 'GET /api/me')],
    conditions: [{ description: 'the requester is signed in', formaldef: '_.before.me != null', violated: 'as visitor -> 401 auth.signedOut' }, { description: 'the row is kept', formaldef: 'db.boards != null' }],
  }],
});

const WRITTEN = {
  name: 'CreateBoard',
  description: 'A member makes a board.',
  agent: 'Member',
  entry: 'POST /api/boards',
  ReqPre: ['The requester is  signed in', { description: 'it has a name', formaldef: '!isBlank(_.input.name)' }],
  ReqPost: ['the filter is kept reduced to the attributes we know'],
  examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { name: 'x' }, then: 201 }],
  counterexamples: [{ when: 'no name', for: 'it has a name', given: 'test/base, as member', input: {}, then: '400 boards.nameRequired' }],
};

test('a clause takes its formaldef from where it is written, from a condition several operations share, or from nowhere', () => {
  const { operation, problems } = operationOf('boards/operations/CreateBoard.yml', WRITTEN, model);
  assert.deepEqual(problems, []);
  assert.deepEqual([operation.name, operation.description, operation.module, operation.agent], ['CreateBoard', 'A member makes a board.', 'boards', 'Member']);
  assert.deepEqual(operation.clauses.map((clause) => [clause.kind, clause.from, clause.formaldef]), [
    ['ReqPre', 'shared', '_.before.me != null'],
    ['ReqPre', 'here', '!isBlank(_.input.name)'],
    ['ReqPost', 'nowhere', undefined],
  ]);
  assert.deepEqual(operation.cases.map((kase) => [kase.kind, kase.description, kase.given.actor, kase.then.status]), [['example', 'a member makes one', 'member', 201], ['counterexample', 'no name', 'member', 400]]);
});

test('a sentence is named after where it stands, unless its long form names it', () => {
  const written = { ...WRITTEN, ReqPost: [{ name: 'reduced', description: 'the filter is kept reduced' }], examples: [{ ...WRITTEN.examples[0], and: [{ description: 'it is answered', formaldef: 'true' }] }] };
  const { operation, problems } = operationOf('f.yml', written, model);
  assert.deepEqual(problems, []);
  assert.deepEqual(operation.clauses.map((clause) => clause.name), ['CreateBoard/ReqPre/1', 'CreateBoard/ReqPre/2', 'reduced']);
  assert.deepEqual(operation.cases.map((kase) => kase.name), ['CreateBoard/examples/1', 'CreateBoard/counterexamples/1']);
  assert.deepEqual(operation.cases[0]?.and.map((clause) => [clause.kind, clause.name]), [['and', 'CreateBoard/examples/1/and/1']]);
});

const problemsOf = (change: Record<string, unknown>): string[] => operationOf('f.yml', { ...WRITTEN, ...change }, model).problems;

test('a counterexample may be for the type of the input, by its name: its input is not one, on purpose', () => {
  const typed = { counterexamples: [{ when: 'the name is a number', for: 'BoardGiven', given: 'test/base, as member', input: { name: 3 }, then: '400 boards.nameRequired' }] };
  assert.deepEqual(problemsOf({ input: 'BoardGiven', ...typed }), []);
  // An operation that says no type of its input has none to be for.
  assert.match(problemsOf(typed).join('\n'), /it is for "BoardGiven", which is not a precondition of the operation$/m);
});

test('what a specification says wrong is told, with its file', () => {
  const cases: [Record<string, unknown>, RegExp][] = [
    [{ entry: 'boards' }, /f\.yml: entry: expected a method and a path/],
    [{ agent: '' }, /says its "agent"/],
    [{ description: '' }, /the operation says its "description"/],
    [{ agent: 'Membre' }, /"Membre" is not an agent of agents\.yml/],
    [{ operation: 'CreateBoard' }, /"operation" is not something a specification says/],
    [{ preconditions: [] }, /"preconditions" is not something a specification says/],
    [{ ReqPre: [{ description: 'the requester is signed in', formaldef: 'true' }] }, /has a formaldef here and another as a condition/],
    [{ ReqPost: ['(x) the filter is kept reduced'] }, /ReqPost "the filter is kept reduced" is marked \(x\), and no condition gives it a formaldef: one of its own is said in its long form, which says no mark/],
    [{ ReqPre: ['( ) the requester is signed in', { description: 'it has a name', formaldef: 'true' }] }, /is marked \( \), and a condition gives it a formaldef/],
    [{ ReqPost: ['(+) the filter is kept reduced'] }, /ReqPost "the filter is kept reduced" is marked \(\+\), and no condition gives it a formaldef/],
    [{ ReqPost: ['(x) the row is kept'] }, /ReqPost "the row is kept" reads the database, behind the front door: .* says so with \(\+\)/],
    [{ ReqPost: ['the row is kept'] }, /ReqPost "the row is kept" reads the database, behind the front door: .* says so with \(\+\)/],
    [{ examples: [{ ...WRITTEN.examples[0], and: ['the row is kept'] }] }, /example "a member makes one": and "the row is kept" reads the database/],
    [{ examples: [{ when: 'x', given: 'test/base, as nobody', then: 201 }] }, /nobody is called "nobody"/],
    [{ examples: [{ when: 'x', given: 'test/bse, as member', then: 201 }] }, /example "x": "test\/bse" is not a Background of backgrounds\.yml/],
    [{ agent: 'Administrator' }, /example "a member makes one": it is called by "member", who is a Member: the operation is performed by an Administrator/],
    [{ examples: [WRITTEN.examples[0], { ...WRITTEN.examples[0], when: 'A member  makes one' }] }, /example "A member  makes one": another example says the same "when"/],
    [{ examples: [{ given: 'test/base, as member', then: 201 }] }, /a case says "when"/],
    [{ counterexamples: [{ when: 'x', given: 'test/base, as member', then: 400 }] }, /says which precondition it is "for"/],
    [{ counterexamples: [{ when: 'x', for: 'something else', given: 'test/base, as member', then: 400 }] }, /is not a precondition of the operation/],
    [{ input: 'BoardGiven', counterexamples: [{ when: 'x', for: 'Board', given: 'test/base, as member', then: 400 }] }, /it is for "Board", which is not a precondition of the operation, nor the type of its input, BoardGiven/],
    [{ entry: 'PUT /api/boards/:id' }, /takes id from the input/],
    [{ ReqTrig: ['(x) on the clock'] }, /ReqTrig "on the clock" is marked \(x\): what triggers an operation is told, with a formaldef or without, since one call shows nothing of it/],
    [{ ReqTrig: ['(+) the row is kept'] }, /ReqTrig "the row is kept" is marked \(\+\): what triggers an operation is told/],
    [{ ReqPost: [{ description: 'x', means: 'true' }] }, /ReqPost: "means" is not something it says in its long form/],
    // A formaldef is said in the long form, and nowhere else: after its sentence, it is the form of an earlier opspicy.
    [{ ReqPre: [{ '(x) it has a name': 'true' }] }, /f\.yml: ReqPre: "\(x\) it has a name" says its formaldef in its long form, as "description" and "formaldef", no longer as "sentence: formaldef": the form of opspicy 0\.7, which `opspicy upgrade` rewrites/],
    [{ examples: [{ ...WRITTEN.examples[0], and: [{ 'it is kept': 'true' }] }] }, /example "a member makes one": and: "it is kept" says its formaldef in its long form/],
    // And the long form says no mark: one kept as the start of the sentence would make another sentence of it.
    [{ ReqPre: [{ description: '(x) it has a name', formaldef: 'true' }] }, /f\.yml: ReqPre: its long form says no mark, and "\(x\) it has a name" starts with one: a mark is said before a sentence alone, its short form/],
    [{ ReqPre: [{ description: '( ) the requester is signed in' }] }, /ReqPre: its long form says no mark, and "\( \) the requester is signed in" starts with one/],
  ];
  for (const [change, told] of cases) assert.match(problemsOf(change).join('\n'), told);
});

test('a list that is none, a mark that is none and a refusal that is none are told, and the file is not read', () => {
  const cases: [Record<string, unknown>, RegExp][] = [
    [{ counterexamples: [{ ...WRITTEN.counterexamples[0], then: 400 }] }, /f\.yml: counterexample "no name": "then": what is answered is a refusal: a status of 400 or more, and its code, as in "400 boards\.nameRequired"/],
    [{ counterexamples: [{ ...WRITTEN.counterexamples[0], then: '200 boards.nameRequired' }] }, /counterexample "no name": "then": what is answered is a refusal/],
    [{ ReqPre: ['(X) the requester is signed in'] }, /f\.yml: "\(X\) the requester is signed in": a sentence is marked \(x\), \(\+\) or \( \), then a space/],
    [{ ReqPost: ['[x] it is kept'] }, /f\.yml: "\[x\] it is kept": a sentence is marked/],
    [{ ReqPost: [{ description: '[x] it is kept', formaldef: 'true' }] }, /f\.yml: ReqPost: its long form says no mark, and "\[x\] it is kept" starts with one/],
    [{ counterexamples: [{ ...WRITTEN.counterexamples[0], for: '(x)it has a name' }] }, /f\.yml: counterexample "no name": "\(x\)it has a name": a sentence is marked/],
    [{ ReqPre: { '(x) it has a name': 'true' } }, /f\.yml: "ReqPre" says a list, got \{"\(x\) it has a name":"true"\}/],
    [{ DomPost: 'the member has one more board' }, /f\.yml: "DomPost" says a list, got "the member has one more board"/],
    [{ examples: WRITTEN.examples[0] }, /f\.yml: "examples" says a list, got \{"when":"a member makes one"/],
    [{ counterexamples: 'none' }, /f\.yml: "counterexamples" says a list, got "none"/],
    [{ examples: [{ ...WRITTEN.examples[0], and: { 'it is kept': 'true' } }] }, /f\.yml: example "a member makes one": "and" says a list, got \{"it is kept":"true"\}/],
  ];
  for (const [change, told] of cases) assert.match(problemsOf(change).join('\n'), told);
});

test('an example says the status it is answered with, whatever it is, and a counterexample that cannot say "then" is told once', () => {
  assert.deepEqual(operationOf('f.yml', { ...WRITTEN, examples: [{ ...WRITTEN.examples[0], then: 404 }] }, model).problems, []);
  assert.deepEqual(operationOf('f.yml', { ...WRITTEN, counterexamples: [{ ...WRITTEN.counterexamples[0], then: 'refused' }] }, model).problems, ['f.yml: counterexample "no name": then: expected a status, and the code of a refusal, as in "400 boards.nameRequired", got "refused"']);
});

test('a key that says nothing is an empty list, and so is one that is absent', () => {
  const { operation, problems } = operationOf('f.yml', { ...WRITTEN, ReqPre: null, DomPost: [], ReqTrig: undefined, counterexamples: null, examples: [{ ...WRITTEN.examples[0], and: null }] }, model);
  assert.deepEqual([problems, operation.clauses.filter((clause) => clause.kind !== 'ReqPost').length, operation.cases.length], [[], 0, 1]);
});

test('an example is called by somebody who is the agent of the operation, or one who is that too', () => {
  const asAdmin = { examples: [{ ...WRITTEN.examples[0], given: 'test/base, as admin' }] };
  assert.deepEqual(problemsOf(asAdmin), []);
  assert.deepEqual(problemsOf({ agent: 'Visitor' }), []);
  assert.match(problemsOf({ ...asAdmin, examples: [{ ...WRITTEN.examples[0], given: 'test/base, as visitor' }] }).join('\n'), /who is a Visitor: the operation is performed by a Member/);
  assert.deepEqual(problemsOf({ counterexamples: [{ ...WRITTEN.counterexamples[0], given: 'test/base, as visitor' }] }), []);
});

test('a sentence marked as what it is reads as the same sentence, and a counterexample may be for it either way', () => {
  const written = { ...WRITTEN, ReqPre: ['(x) the requester is signed in', { description: 'it has a name', formaldef: '!isBlank(_.input.name)' }], ReqPost: ['( ) the filter is kept reduced to the attributes we know'], counterexamples: [{ ...WRITTEN.counterexamples[0], for: '(x) it has a name' }] };
  const { operation, problems } = operationOf('f.yml', written, model);
  assert.deepEqual(problems, []);
  assert.deepEqual(operation.clauses.map((clause) => [clause.description, clause.mark, clause.from]), [['the requester is signed in', 'checked', 'shared'], ['it has a name', 'checked', 'here'], ['the filter is kept reduced to the attributes we know', 'told', 'nowhere']]);
  assert.equal(operation.cases[1]?.for, 'it has a name');
});

test('a clause that reads the database says it is checked in the complete run only', () => {
  const written = { ...WRITTEN, ReqPost: ['(+) the row is kept'], examples: [{ ...WRITTEN.examples[0], and: ['(+) the row is kept'] }] };
  const { operation, problems } = operationOf('f.yml', written, model);
  assert.deepEqual(problems, []);
  assert.deepEqual([operation.clauses.at(-1)?.mark, operation.cases[0]?.and[0]?.mark], ['complete', 'complete']);
});

test('a clause may say (+) of a condition that reads no database: it is kept for the complete run', () => {
  const { operation, problems } = operationOf('f.yml', { ...WRITTEN, ReqPre: ['(+) the requester is signed in'], counterexamples: [] }, model);
  assert.deepEqual(problems, []);
  assert.deepEqual(operation.clauses.map((clause) => [clause.description, clause.from, clause.mark]), [['the requester is signed in', 'shared', 'complete'], ['the filter is kept reduced to the attributes we know', 'nowhere', undefined]]);
});

test('a long form says no mark: it is what the sentence is', () => {
  const written = {
    ...WRITTEN,
    ReqPre: [{ description: 'the requester is signed in' }, { description: 'it has a name', formaldef: 'true' }],
    // Read behind the front door however it comes to it, it is checked in the complete run only.
    ReqPost: [{ description: 'nobody else has one more', formaldef: 'count(db.boards) == 1' }, { description: 'nor less', formaldef: "fetch(db, 'boards') == fetch(old.db, 'boards')" }, { description: 'the row is kept' }, { description: 'the filter is kept reduced' }],
    examples: [{ ...WRITTEN.examples[0], and: [{ description: 'it is kept', formaldef: '_.after.db.boards != null' }, { description: 'it is answered', formaldef: 'true' }] }],
  };
  const { operation, problems } = operationOf('f.yml', written, model);
  assert.deepEqual(problems, []);
  assert.deepEqual(operation.clauses.map((clause) => [clause.from, clause.mark]), [['shared', 'checked'], ['here', 'checked'], ['here', 'complete'], ['here', 'complete'], ['shared', 'complete'], ['nowhere', 'told']]);
  assert.deepEqual(operation.cases[0]?.and.map((clause) => [clause.from, clause.mark]), [['here', 'complete'], ['here', 'checked']]);
});

test('what triggers an operation is read, and told: nothing checks it', () => {
  // It may say what it means, of the state before the operation is performed, in the database too: it is told all the same.
  const said = ['( ) on the clock, for every mailbox', 'when a member asks', { description: 'a board has no name yet', formaldef: 'board(input.id).name == null' }, { description: 'a board is kept unnamed', formaldef: 'any(db.boards, b ~> b.name == null)' }, { description: 'the boards are many', formaldef: 'count(boards) > 9' }];
  const { operation, problems } = operationOf('f.yml', { ...WRITTEN, ReqTrig: said }, model);
  assert.deepEqual(problems, []);
  assert.deepEqual(operation.clauses.filter((clause) => clause.kind === 'ReqTrig').map((clause) => [clause.name, clause.description, clause.formaldef, clause.mark, clause.from]), [
    ['CreateBoard/ReqTrig/1', 'on the clock, for every mailbox', undefined, 'told', 'nowhere'],
    ['CreateBoard/ReqTrig/2', 'when a member asks', undefined, 'told', 'nowhere'],
    ['CreateBoard/ReqTrig/3', 'a board has no name yet', 'board(input.id).name == null', 'told', 'here'],
    ['CreateBoard/ReqTrig/4', 'a board is kept unnamed', 'any(db.boards, b ~> b.name == null)', 'told', 'here'],
    ['CreateBoard/ReqTrig/5', 'the boards are many', 'count(boards) > 9', 'told', 'here'],
  ]);
});

const FILE = [
  'name: CreateBoard', // 1
  'description: A member makes a board.', // 2
  'agent: Member', // 3
  'entry: POST /api/boards', // 4
  'ReqPre:', // 5
  '  - The requester is signed in', // 6
  '  - description: it has a name', // 7
  '    formaldef: "!isBlank(_.input.name)"', // 8
  'ReqPost:', // 9
  '  - name: reduced', // 10
  '    description: the filter is kept reduced', // 11
  'examples:', // 12
  '  - when: a member makes one', // 13
  '    given: test/base, as member', // 14
  '    input: { name: x }', // 15
  '    then: 201', // 16
  '    and:', // 17
  '      - it is answered', // 18
  '      - description: it is kept', // 19
  '        formaldef: "true"', // 20
  '', // 21
  'counterexamples:', // 22
  '  - when: no name', // 23
  '    for: it has a name', // 24
  '    given: test/base, as member', // 25
  '    input: {}', // 26
  '    then: 400 boards.nameRequired', // 27
].join('\n');

test('each citizen of an operation knows where it is written: its file and its line', () => {
  const file = 'boards/operations/CreateBoard.yml';
  const { operation, problems } = operationOf(file, parse(FILE), model, false, linesOf(FILE));
  assert.deepEqual(problems, []);
  const at = (line: number): string => `${file}:${line}`;
  assert.equal(operation.source, at(1));
  assert.deepEqual(operation.clauses.map((clause) => [clause.name, clause.source]), [['CreateBoard/ReqPre/1', at(6)], ['CreateBoard/ReqPre/2', at(7)], ['reduced', at(10)]]);
  assert.deepEqual(operation.cases.map((kase) => [kase.name, kase.source]), [['CreateBoard/examples/1', at(13)], ['CreateBoard/counterexamples/1', at(23)]]);
  assert.deepEqual(operation.cases[0]?.and.map((clause) => [clause.name, clause.source]), [['CreateBoard/examples/1/and/1', at(18)], ['CreateBoard/examples/1/and/2', at(19)]]);
});

test('read as plain data, each citizen of an operation is in its file, and no line is made up', () => {
  const file = 'boards/operations/CreateBoard.yml';
  const { operation } = operationOf(file, { ...WRITTEN, examples: [{ ...WRITTEN.examples[0], and: ['it is answered'] }] }, model);
  assert.deepEqual([operation.source, ...operation.clauses.map((one) => one.source), ...operation.cases.map((one) => one.source), operation.cases[0]?.and[0]?.source], Array(7).fill(file));
});
