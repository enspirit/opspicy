// What is told of a run, without what the world keeps to itself: tables of what is said, and how
// it is told. Pure: a world is given, and data, a path, what a case did.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hidden, masked, maskedPath, maskedWire, secretsOf } from '../src/explorer/masking.ts';
import { outcomeOf } from '../src/running.ts';
import type { Heard } from '../src/running.ts';
import { NOTHING_SAID } from '../src/suite.ts';
import type { Model } from '../src/suite.ts';
import { ranOf } from '../src/explorer/telling.ts';

const actor = (name: string, held: Record<string, unknown> | null) => ({ name, description: name, is: 'Member', with: held });
const model: Model = {
  ...NOTHING_SAID,
  actors: [actor('member', { email: 'milo@x.example', password: 'a-long-password', pin: 1234 }), actor('admin', { email: 'ada@x.example', password: 'a-long-password' }), actor('visitor', null)],
  world: { invitation: { token: 'tok/en+of 24 characters!', language: 'fr' }, codes: ['first-recovery-code', ''], retention: 30, open: true, nothing: null },
};
const secrets = secretsOf(model);

test('what is not told is every text the world holds, at whatever depth: what an actor signs in with, and what else it says', () => {
  assert.deepEqual([...secrets.all].sort(), ['a-long-password', 'ada@x.example', 'first-recovery-code', 'fr', 'milo@x.example', 'tok/en+of 24 characters!']);
  assert.deepEqual(secrets.long, ['tok/en+of 24 characters!', 'first-recovery-code', 'a-long-password', 'milo@x.example', 'ada@x.example']);
  assert.deepEqual(secretsOf(NOTHING_SAID), { all: new Set(), long: [] });
});

test('a text that is one of them is hidden, and the part of a longer text that is a long one; a short one is left inside a sentence', () => {
  const cases: [string, string][] = [
    ['a-long-password', '•••'],
    ['fr', '•••'],
    ['Bearer tok/en+of 24 characters!', 'Bearer •••'],
    ['member cannot sign in with a-long-password, nor ada@x.example', 'member cannot sign in with •••, nor •••'],
    ['a-long-password a-long-password', '••• •••'],
    ['from france', 'from france'],
    ['FR', 'FR'],
    ['A-long-password', 'A-long-password'],
    ['', ''],
    ['1234', '1234'],
  ];
  for (const [text, told] of cases) assert.equal(hidden(text, secrets), told, text);
});

test('data is told with each text of it hidden, at whatever depth; its keys, its numbers and what is no text are left', () => {
  const sent = { email: 'milo@x.example', password: 'a-long-password', language: 'fr', fr: 'french', pin: 1234, keep: true, none: null, codes: ['first-recovery-code', 'another'], nested: { header: 'Bearer tok/en+of 24 characters!' } };
  assert.deepEqual(masked(sent, secrets), { email: '•••', password: '•••', language: '•••', fr: 'french', pin: 1234, keep: true, none: null, codes: ['•••', 'another'], nested: { header: 'Bearer •••' } });
  assert.deepEqual([masked('a-long-password', secrets), masked(undefined, secrets), masked(null, secrets), masked(7, secrets), masked([], secrets)], ['•••', undefined, null, 7, []]);
  assert.deepEqual(sent.password, 'a-long-password');
});

test('a path is told with each part of its route and each value of its query hidden, as they were before they were made safe for a path', () => {
  const cases: [string, string][] = [
    ['/api/boards', '/api/boards'],
    ['/api/boards/12?shared=true', '/api/boards/12?shared=true'],
    [`/api/invitations/${encodeURIComponent('tok/en+of 24 characters!')}`, '/api/invitations/•••'],
    [`/api/invitations/${encodeURIComponent('tok/en+of 24 characters!')}/accept?language=fr&as=ada%40x.example&q=fr%20ance`, '/api/invitations/•••/accept?language=•••&as=•••&q=fr%20ance'],
    [`/api/find/${encodeURIComponent('of a-long-password & co')}`, '/api/find/of%20•••%20%26%20co'],
    ['/api/fr/x?fr=1&flag', '/api/•••/x?fr=1&flag'],
    ['/api/%E0%A4%A/x', '/api/%E0%A4%A/x'],
    ['/a?b=c?d=fr', '/a?b=c?d=fr'],
  ];
  for (const [path, told] of cases) assert.equal(maskedPath(path, secrets), told, path);
});

const wire: Heard[] = [
  { doing: 'sets the Background', seed: 'test/base', ms: 3 },
  { who: 'member', doing: 'signs in', method: 'POST', path: '/login', sent: { email: 'milo@x.example', password: 'a-long-password' }, status: 200, body: { email: 'milo@x.example' }, ms: 1 },
  { who: 'member', doing: 'observes, before', method: 'GET', path: '/api/me', status: 200, body: { email: 'milo@x.example', language: 'en' }, ms: 1 },
  { who: 'member', doing: 'calls', method: 'POST', path: '/api/accounts/milo%40x.example/close', sent: { password: 'a-long-password', why: 'done' }, status: 200, body: 'closed for milo@x.example', ms: 2 },
];

test('what a case did is told with nothing of the world in it: where each call went, what it sent, what it was answered', () => {
  assert.deepEqual(maskedWire(wire, secrets), [
    wire[0],
    { ...wire[1], sent: { email: '•••', password: '•••' }, body: { email: '•••' } },
    { ...wire[2], body: { email: '•••', language: 'en' } },
    { ...wire[3], path: '/api/accounts/•••/close', sent: { password: '•••', why: 'done' }, body: 'closed for •••' },
  ]);
  assert.equal('sent' in (maskedWire(wire, secrets)[2] as object), false);
});

test('a run is told its page without it too: the call, the answer, what did not hold in the suite\'s own words, and every line of the log, where what was seen is', () => {
  const kase = { kind: 'example' as const, name: 'CloseAccount/examples/1', description: 'a member closes their account', given: { seed: 'test/base', actor: 'member' }, input: null, then: { status: 200 }, and: [], generated: false };
  const operation = { name: 'CloseAccount', description: 'Closes.', file: 'access/operations/CloseAccount.yml', module: 'access', agent: 'Member', observes: false, reach: { monitors: [], controls: [], said: { monitors: false, controls: false } }, entry: { method: 'POST' as const, path: '/api/accounts/:email/close' }, clauses: [], cases: [kase] };
  const found = [{ says: 'answered 200 where 204 is said', saw: '"closed for milo@x.example"' }, { says: 'it is not refused as fr' }];
  const ran = ranOf(operation, outcomeOf(kase, found, 1500, wire), 'fast', secrets);
  assert.deepEqual({ ...ran, log: [] }, {
    result: 'failed', mode: 'fast', seconds: 1.5, background: 'test/base', log: [],
    request: { actor: 'member', method: 'POST', path: '/api/accounts/•••/close', sent: { password: '•••', why: 'done' } },
    answer: { status: 200, body: 'closed for •••' },
    failed: [{ says: 'answered 200 where 204 is said' }, { says: 'it is not refused as fr' }],
  });
  assert.deepEqual(ran.log.filter((line) => /where 204 is said|not refused/.test(line)), ['      answered 200 where 204 is said: "closed for •••"', '      it is not refused as fr']);
  assert.deepEqual(ran.log.filter((line) => /milo@x\.example|a-long-password/.test(line)), []);
  assert.ok(ran.log.some((line) => /member signs in: POST \/login ← 200$/.test(line)) && ran.log.some((line) => /"password": "•••"/.test(line)) && ran.log.length > 8);
});
