// What a run leaves behind as a file: what it decided, and nothing that went over the wire.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Unrunnable, unrun } from '../src/finding.ts';
import { judge } from '../src/judging.ts';
import { meaningOf } from '../src/meaning.ts';
import { parseReport, reportOf } from '../src/report-file.ts';
import { outcomeOf } from '../src/running.ts';
import type { Exchange, Outcome } from '../src/running.ts';
import type { Ran } from '../src/report.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { SAID } from './said.ts';

const model = modelOf(SAID).model;
const { operation } = operationOf(
  'boards/operations/CreateBoard.yml',
  {
    name: 'CreateBoard',
    description: 'A member makes a board.',
    agent: 'Member',
    entry: 'POST /api/boards',
    examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { name: 'x' }, then: 201 }],
  },
  model,
);

const wire: Exchange[] = [
  { who: 'member', doing: 'signs in', method: 'POST', path: '/api/auth/login', sent: { email: 'm@x.example', password: 'a-password' }, status: 200, body: { token: 'a-token' } },
  { who: 'member', doing: 'calls', method: 'POST', path: '/api/boards', sent: { name: 'x' }, status: 201, body: { id: 5001 } },
];
const ran: Ran[] = [{ operation, outcomes: [{ kase: operation.cases[0]!, findings: ['it is not listed'], kept: ['it is not listed'], ms: 42, wire }], gaps: [] }];
const facts = { when: '2026-11-27T07:30:00.000Z', narrowed: ['O=CreateBoard'], fast: true, stopped: false };

test('a report keeps what each case decided, its time, and what the run was asked', () => {
  const report = reportOf(ran, facts);
  assert.deepEqual(report, {
    format: 'opspicy-report/1',
    ...facts,
    scenarios: [],
    operations: [{ file: 'boards/operations/CreateBoard.yml', name: 'CreateBoard', cases: [{ kind: 'example', when: 'a member makes one', generated: false, findings: ['it is not listed'], ms: 42 }], gaps: [] }],
  });
});

test('a report holds nothing of the wire: neither what was sent, nor what was answered, nor what a finding saw of it', () => {
  const text = JSON.stringify(reportOf(ran, facts));
  for (const secret of ['a-password', 'a-token', 'm@x.example', '5001']) assert.doesNotMatch(text, new RegExp(secret));
});

// The real path: what a case is judged to show, and what could not be run, as the runner makes an outcome of them.
const meaning = meaningOf('Refusal = { code: String }\nBoard = { id: Int, name: String }');
const refusal = { type: 'Refusal', code: (body: unknown) => (body as { code?: unknown } | null)?.code };
const { operation: typed } = operationOf('boards/operations/CreateBoard.yml', { name: 'CreateBoard', description: 'A member makes a board.', agent: 'Member', entry: 'POST /api/boards', output: 'Board', ReqPost: [{ description: 'it is a number', formaldef: 'output.token' }], examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { name: 'x' }, then: 201 }] }, model);
const state = { boards: [], seenBy: {}, db: {} };
const observed = (status: number, body: unknown) => ({ input: { name: 'x' }, world: {}, before: state, after: state, status, body });

test('what a case is found to show is kept in the suite\'s own words, and what was seen of the system is told to who runs it only', () => {
  const answers = [observed(500, { error: 'It broke at s3cret-of-the-wire.' }), observed(201, { id: 1, name: 'x', token: 's3cret-of-the-wire' })];
  const failed = new Error('the seed was not installed: 500 s3cret-of-the-wire');
  const outcomes = [...answers.map((answer) => outcomeOf(typed.cases[0]!, judge(typed, typed.cases[0]!, answer, meaning, refusal), 42)), outcomeOf(typed.cases[0]!, [unrun(failed)], 42), outcomeOf(typed.cases[0]!, [unrun(new Unrunnable('nobody is called "ghost" in the world'))], 42)];
  assert.equal(outcomes.filter((outcome) => outcome.findings.join('\n').includes('s3cret-of-the-wire')).length, 3);
  const report = reportOf([{ operation: typed, outcomes, gaps: [] }], facts);
  assert.doesNotMatch(JSON.stringify(report), /s3cret-of-the-wire/);
  assert.deepEqual(report.operations[0]?.cases.map((kase) => kase.findings), [
    ['answered 500 where 201 is said'],
    ['what is answered is not a Board', 'ReqPost "it is a number" is neither true nor false'],
    ['the case could not be run'],
    ['the case could not be run: nobody is called "ghost" in the world'],
  ]);
});

test('an operation that has no case is kept all the same, with what nothing shows of it', () => {
  const unshown: Ran = { operation: { ...operation, cases: [] }, outcomes: [], gaps: ['no example shows it succeed'] };
  assert.deepEqual(reportOf([unshown], facts).operations, [{ file: 'boards/operations/CreateBoard.yml', name: 'CreateBoard', cases: [], gaps: ['no example shows it succeed'] }]);
});

test('a report reads back as the report it was, and anything else is not one', () => {
  assert.deepEqual(parseReport(JSON.stringify(reportOf(ran, facts))), reportOf(ran, facts));
  assert.equal(parseReport(JSON.stringify({ format: 'opspicy-report/1' })), null);
  assert.equal(parseReport('null'), null);
  assert.equal(parseReport('{'), null);
});

test('a report that lacks a field, or has one of another shape, is not a report: nobody reads it further', () => {
  const written = JSON.parse(JSON.stringify(reportOf(ran, facts))) as Record<string, any>;
  const kase = written.operations[0].cases[0];
  const one = (change: Record<string, unknown>) => ({ ...written, operations: [{ ...written.operations[0], ...change }] });
  const wrong: unknown[] = [
    { ...written, format: 'opspicy-report/0' }, { ...written, narrowed: undefined }, { ...written, narrowed: 'O=boards' }, { ...written, when: 1 }, { ...written, fast: 'yes' }, { ...written, stopped: undefined },
    { ...written, operations: {} }, { ...written, operations: [null] }, { ...written, operations: ['CreateBoard'] },
    one({ cases: undefined }), one({ cases: {} }), one({ file: undefined }), one({ name: 3 }), one({ gaps: 'none' }), one({ cases: [null] }),
    one({ cases: [{ ...kase, findings: undefined }] }), one({ cases: [{ ...kase, findings: [1] }] }), one({ cases: [{ ...kase, kind: 'case' }] }), one({ cases: [{ ...kase, when: undefined }] }), one({ cases: [{ ...kase, ms: '42' }] }), one({ cases: [{ ...kase, for: 1 }] }), one({ cases: [{ ...kase, generated: undefined }] }),
    [written],
  ];
  for (const value of wrong) assert.equal(parseReport(JSON.stringify(value)), null, JSON.stringify(value).slice(0, 200));
  assert.deepEqual(parseReport(JSON.stringify(one({ gaps: undefined })))?.operations[0]?.gaps, []);
});
