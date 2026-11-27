// What a run leaves behind as a file: what it decided, and nothing that went over the wire.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseReport, reportOf } from '../src/report-file.ts';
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
const ran: Ran[] = [{ operation, outcomes: [{ kase: operation.cases[0]!, findings: ['it is not listed'], ms: 42, wire } as Outcome], gaps: [] }];
const facts = { when: '2026-11-27T07:30:00.000Z', narrowed: ['O=CreateBoard'], fast: true, stopped: false };

test('a report keeps what each case decided, its time, and what the run was asked', () => {
  const report = reportOf(ran, facts);
  assert.deepEqual(report, {
    format: 'opspicy-report/1',
    ...facts,
    operations: [{ file: 'boards/operations/CreateBoard.yml', name: 'CreateBoard', cases: [{ kind: 'example', when: 'a member makes one', generated: false, findings: ['it is not listed'], ms: 42 }], gaps: [] }],
  });
});

test('a report holds nothing of the wire: a sign-in is sent with a password, and an answer is not kept', () => {
  const text = JSON.stringify(reportOf(ran, facts));
  for (const secret of ['a-password', 'a-token', 'm@x.example', '5001']) assert.doesNotMatch(text, new RegExp(secret));
});

test('an operation that has no case is kept all the same, with what nothing shows of it', () => {
  const unshown: Ran = { operation: { ...operation, cases: [] }, outcomes: [], gaps: ['no example shows it succeed'] };
  assert.deepEqual(reportOf([unshown], facts).operations, [{ file: 'boards/operations/CreateBoard.yml', name: 'CreateBoard', cases: [], gaps: ['no example shows it succeed'] }]);
});

test('a report reads back as the report it was, and anything else is not one', () => {
  assert.deepEqual(parseReport(JSON.stringify(reportOf(ran, facts))), reportOf(ran, facts));
  assert.equal(parseReport(JSON.stringify({ format: 'opspicy-report/1' })), null);
  assert.equal(parseReport('null'), null);
});
