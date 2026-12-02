// What a run is told as, and how much of it: lines of text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { operationLines, summaryLines, wireLines } from '../src/report.ts';
import type { Ran } from '../src/report.ts';
import type { Exchange, Heard, Outcome } from '../src/running.ts';
import { modelOf } from '../src/modelling.ts';
import { operationOf } from '../src/reading.ts';
import { SAID } from './said.ts';

const { operation } = operationOf('boards/operations/CreateBoard.yml', {
  name: 'CreateBoard',
  description: 'A member makes a board.',
  agent: 'Member',
  entry: 'POST /api/boards',
  ReqPost: [{ description: 'it is listed', formaldef: 'true' }],
  examples: [{ when: 'a member makes one', given: 'test/base, as member', input: { name: 'x' }, then: 201 }, { when: 'a member makes another', given: 'test/base, as member', input: { name: 'y' }, then: 201 }],
}, modelOf(SAID).model);

const wire: Exchange[] = [
  { who: 'member', doing: 'signs in', method: 'POST', path: '/api/auth/login', sent: { email: 'm@x.example', password: 'a-secret' }, status: 200, body: { token: 'another-secret' } },
  { who: 'member', doing: 'observes, before', method: 'GET', path: '/api/boards', status: 200, body: [] },
  { who: 'member', doing: 'calls', method: 'POST', path: '/api/boards', sent: { name: 'x' }, status: 201, body: { id: 5001, name: 'x' } },
  { who: 'admin', doing: 'observes, after', method: 'GET', path: '/api/boards', status: 403, body: null },
];
const outcome = (at: number, findings: string[]): Outcome => ({ kase: operation.cases[at]!, findings, kept: findings, ms: 12, wire });
const ran = (findings: string[]): Ran => ({ operation, outcomes: [outcome(0, []), outcome(1, findings)], gaps: ['no counterexample violates "x"'] });

test('a counterexample for the type of the input is told as being for its type', () => {
  const typed = { ...operation, input: 'BoardGiven' };
  const kase = { ...operation.cases[0]!, kind: 'counterexample' as const, description: 'the name is a number', for: 'BoardGiven', then: { status: 400, code: 'boards.nameRequired' } };
  const lines = operationLines({ operation: { ...typed, cases: [kase] }, outcomes: [{ kase, findings: [], kept: [], ms: 12, wire: [] }], gaps: [] }).join('\n');
  assert.match(lines, /✓ counterexample: the name is a number {2}— for its type, BoardGiven$/m);
});

test('a run tells each operation with its clauses, its cases and its gaps, and nothing of the wire', () => {
  const lines = operationLines(ran(['it is not listed'])).join('\n');
  for (const told of [/CreateBoard — Member · POST \/api\/boards/, /ReqPost ✓ it is listed/, /✓ example: a member makes one/, /✗ example: a member makes another\n +it is not listed/, /no counterexample violates "x"/]) assert.match(lines, told);
  assert.doesNotMatch(lines, /→|←/);
});

test('asked for what fails only, an operation that passes is not told, and of another only the cases that fail', () => {
  assert.deepEqual(operationLines(ran([]), 'warn'), []);
  const lines = operationLines(ran(['it is not listed']), 'warn').join('\n');
  assert.match(lines, /CreateBoard — .*\n +✗ example: a member makes another\n +it is not listed$/);
  assert.doesNotMatch(lines, /a member makes one|ReqPost|no counterexample/);
});

test('each line of what a case did begins with how long that step took: the Background it was set in and its call, and with everything else the waits for the server', () => {
  const heard: Heard[] = [{ doing: 'waits for the server', ms: 40 }, { doing: 'sets the Background', seed: 'test/base', ms: 1840 }, { ...wire[0]!, ms: 12 }, { ...wire[1]!, ms: 3 }, { ...wire[2]!, ms: 7 }, { doing: 'waits for the server', ms: 25 }, wire[3]!];
  assert.deepEqual(wireLines(heard, 'info'), []);
  assert.deepEqual(wireLines(heard, 'debug').slice(0, 3), ['    1.8 s  · the Background test/base is set', '     7 ms  → POST /api/boards  as member', '               {']);
  assert.doesNotMatch(wireLines(heard, 'debug').join('\n'), /at rest|signs in|observes/);
  assert.deepEqual(wireLines(heard, 'trace').filter((line) => /^ +(\S+ m?s  )?[·→←]/.test(line)), [
    '    40 ms  · the server is at rest',
    '    1.8 s  · the Background test/base is set',
    '    12 ms  · member signs in: POST /api/auth/login ← 200',
    '     3 ms  · member observes, before: GET /api/boards ← 200 []',
    '     7 ms  → POST /api/boards  as member',
    '           ← 201',
    '    25 ms  · the server is at rest',
    '           · admin observes, after: GET /api/boards ← 403 null',
  ]);
  const told = operationLines({ operation, outcomes: [{ kase: operation.cases[0]!, findings: [], kept: [], ms: 12, wire: heard }], gaps: [] }, 'debug').join('\n');
  assert.match(told, /✓ example: a member makes one\n {4}1\.8 s {2}· the Background test\/base is set\n {5}7 ms {2}→ POST \/api\/boards/);
});

test('the wire of a case is its own call, laid out, when asked; and every call around it when asked for all', () => {
  assert.deepEqual(wireLines(wire, 'info'), []);
  assert.deepEqual(wireLines(wire, 'debug'), ['           → POST /api/boards  as member', '               {', '                 "name": "x"', '               }', '           ← 201', '               {', '                 "id": 5001,', '                 "name": "x"', '               }']);
  const all = wireLines(wire, 'trace');
  assert.deepEqual([all[0], all[1], all.at(-1)], ['           · member signs in: POST /api/auth/login ← 200', '           · member observes, before: GET /api/boards ← 200 []', '           · admin observes, after: GET /api/boards ← 403 null']);
  assert.doesNotMatch(all.join('\n'), /secret/);
  assert.match(operationLines(ran([]), 'debug').join('\n'), /✓ example: a member makes one\n +→ POST \/api\/boards {2}as member/);
});

test('an operation that has no case is told with its clauses and its gap, and counted: nothing shows it', () => {
  const unshown: Ran = { operation: { ...operation, cases: [] }, outcomes: [], gaps: ['no example shows it succeed'] };
  assert.deepEqual(operationLines(unshown), ['', 'CreateBoard — Member · POST /api/boards · boards/operations/CreateBoard.yml', '  ReqPost ✓ it is listed', '  · no example shows it succeed']);
  assert.deepEqual(operationLines(unshown, 'warn'), []);
  const [, cases, clauses, gaps] = summaryLines([ran([]), unshown]);
  assert.deepEqual([cases?.replace(/, in \d+ s$/, ''), clauses, gaps], ['2 operations, 0 observations, 2 cases: 2 pass', '2 clauses: 2 checked, 0 told and not checked', '2 gaps: an operation that does not say its transition, a ReqPre no counterexample violates, an operation no example shows']);
});
