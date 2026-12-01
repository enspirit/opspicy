// What a call and a run are made of, held outside a browser: the parts of the page's script that
// decide it are pure, and read here as the page reads them. A call is addressed as the runner
// addresses it (notation.ts), and what is copied holds nothing secret.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addressed, queryOf } from '../src/notation.ts';

const part = (name: string): string => readFileSync(new URL(`../src/explorer/script/${name}.js`, import.meta.url), 'utf8');

interface Request {
  method: string;
  path: string;
  body?: unknown;
  missing: string[];
  refused: string[];
}
interface Calling {
  addressedBy(path: string, input: unknown): { path: string; rest: unknown; missing: string[]; refused: string[] };
  queryOf(rest: unknown): string;
  requestOf(call: { method: string; path: string }, input: unknown): Request;
  variableOf(name: string): string;
  masked(value: unknown, mark: string): unknown;
  /** As the tests read it: with `<NAME>` where a variable stands for a text, and `<NAME bare>` where it stands for a number, a yes or a no. */
  hidden(value: unknown): unknown;
  curlOf(call: { method: string; path: string }, input: unknown, connection: { target: string; token: boolean; headers: string[] }): string;
  headersOf(text: string): { headers: Record<string, string>; problems: string[] };
  headersKept(value: unknown): Record<string, string>;
  isLocal(host: string): boolean;
  asksTwice(method: string, target: string): boolean;
  whyNotSent(request: { missing: string[]; refused: string[] }, target: string): string;
  whyNoCall(request: { refused: string[] }): string;
  whyNoTarget(text: string): string;
  carriedTo(target: string, kept: { target: unknown; token: unknown; headers: unknown }): { token: string; headers: Record<string, string>; withheld: boolean };
}

const loaded: Calling = new Function(`${part('base')}\n${part('calling')}\n${part('copying')}\nreturn { addressedBy, queryOf, requestOf, variableOf, masked, curlOf, headersOf, headersKept, isLocal, asksTwice, whyNotSent, whyNoCall, whyNoTarget, carriedTo };`)();

const calling: Calling = { ...loaded, hidden: (value) => JSON.parse(JSON.stringify(loaded.masked(value, '<')).replace(/<bare\.(\w+)\./g, '<$1 bare>').replace(/<(\w+)\./g, '<$1>')) };

test('the page addresses a call as the runner does: the route filled from the input, the rest the query of a GET or the body', () => {
  const inputs: [string, unknown][] = [['/api/boards/:id', { id: 7, name: 'a b' }], ['/api/boards', { q: 'a&b', page: 2, none: null }], ['/api/a/:x/b/:y', { x: 'é/1', y: 2 }], ['/api/boards', null], ['/api/boards', {}]];
  for (const [path, input] of inputs) {
    const theirs = addressed(path, input);
    const ours = calling.addressedBy(path, input);
    assert.deepEqual([ours.path, ours.rest, ours.missing, ours.refused], [theirs.path, theirs.rest, [], []]);
    assert.equal(calling.queryOf(ours.rest), queryOf(theirs.rest));
  }
  assert.deepEqual(calling.requestOf({ method: 'GET', path: '/api/boards/:id/emails' }, { id: 7, q: 'late', page: 2 }), { method: 'GET', path: '/api/boards/7/emails?q=late&page=2', missing: [], refused: [] });
  assert.deepEqual(calling.requestOf({ method: 'PUT', path: '/api/boards/:id' }, { id: 7, name: 'x' }), { method: 'PUT', path: '/api/boards/7', body: { name: 'x' }, missing: [], refused: [] });
  assert.deepEqual(calling.requestOf({ method: 'POST', path: '/api/logout' }, null), { method: 'POST', path: '/api/logout', body: {}, missing: [], refused: [] });
});

test('a part of the route the input does not give stays as written, and is told: the runner would refuse to call', () => {
  assert.throws(() => addressed('/api/boards/:id', { name: 'x' }));
  assert.deepEqual(calling.requestOf({ method: 'DELETE', path: '/api/boards/:id' }, { name: 'x' }), { method: 'DELETE', path: '/api/boards/:id', body: { name: 'x' }, missing: ['id'], refused: [] });
});

test('an input that is no record fills no part of the route and is sent whole: the body of a call, and nothing of a GET', () => {
  for (const input of [[1, 2], 'text', 5, 0, false, '']) {
    assert.deepEqual(calling.requestOf({ method: 'POST', path: '/api/boards' }, input), { method: 'POST', path: '/api/boards', body: input, missing: [], refused: [] });
    assert.deepEqual(calling.requestOf({ method: 'GET', path: '/api/boards' }, input), { method: 'GET', path: '/api/boards', missing: [], refused: [] });
    assert.deepEqual(calling.requestOf({ method: 'PUT', path: '/api/boards/:length' }, input).missing, ['length']);
  }
  assert.equal(calling.curlOf({ method: 'POST', path: '/api/flags' }, false, { target: 'http://t', token: false, headers: [] }), "curl -X POST 'http://t/api/flags' \\\n  -H 'Accept: application/json' \\\n  -H 'Content-Type: application/json' \\\n  -d 'false'");
});

test('a part of the route is one the input itself gives: a name every record has by birth is not given', () => {
  for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) assert.deepEqual(calling.addressedBy(`/api/:${name}`, { other: 1 }).missing, [name], name);
  assert.deepEqual(calling.addressedBy('/api/:constructor', { constructor: 'mine' }), { path: '/api/mine', rest: {}, missing: [], refused: [] });
});

test('a part of the route given as "." or ".." is refused: the call would go elsewhere, and neither Send nor the command to copy makes it', () => {
  for (const id of ['.', '..']) {
    const request = calling.requestOf({ method: 'GET', path: '/api/nothing/:id/boards' }, { id, q: 1 });
    assert.deepEqual([request.path, request.refused, request.missing], ['/api/nothing/:id/boards?id=' + encodeURIComponent(id) + '&q=1', ['id'], []]);
    assert.equal(calling.whyNotSent(request, 'http://localhost:1'), 'The route cannot take "." or ".." for id: the call would go elsewhere.');
    assert.equal(calling.whyNoCall(request), calling.whyNotSent(request, 'http://localhost:1'));
  }
  for (const id of ['...', '.a', 'a..b', '%2e%2e', 0]) assert.deepEqual(calling.requestOf({ method: 'GET', path: '/api/:id' }, { id }).refused, [], String(id));
  assert.equal(calling.whyNoCall(calling.requestOf({ method: 'GET', path: '/api/:id' }, { id: 7 })), '');
});

// The page and the runner follow one rule, said twice: in `addressed` of src/notation.ts and in
// calling.js. The three tests below hold the runner's side to it: an input that is no record is
// sent whole, a part is read with `Object.hasOwn`, "." and ".." are refused.

test('the runner sends an input that is no record as the page does: whole, and nothing of it in a route or a query', () => {
  for (const input of [[1, 2], 'text', 5]) {
    const theirs = addressed('/api/boards', input);
    const ours = calling.addressedBy('/api/boards', input);
    assert.deepEqual([ours.path, ours.rest], [theirs.path, theirs.rest]);
    assert.equal(calling.queryOf(ours.rest), queryOf(theirs.rest));
    assert.throws(() => addressed('/api/boards/:length', input));
  }
});

test('the runner refuses a part of the route that the input does not give itself, as the page does', () => {
  assert.throws(() => addressed('/api/:constructor', { other: 1 }));
  assert.deepEqual(addressed('/api/:constructor', { constructor: 'mine' }), { path: '/api/mine', rest: {} });
});

test('the runner refuses a part of the route given as "." or "..", as the page does', () => {
  for (const id of ['.', '..']) assert.throws(() => addressed('/api/nothing/:id/boards', { id }));
  assert.equal(addressed('/api/:id', { id: '...' }).path, '/api/...');
});

test('a command that is copied holds nothing secret: a variable stands for the token, for each header and for each secret of the input', () => {
  const input = { email: "o'neil@x.example", password: 'a-password', profile: { clientSecret: 's3', age: 3 }, tokens: [{ passwd: 'p' }] };
  assert.deepEqual(calling.hidden(input), { email: "o'neil@x.example", password: '<PASSWORD>', profile: { clientSecret: '<CLIENTSECRET>', age: 3 }, tokens: [{ passwd: '<PASSWD>' }] });
  const curl = calling.curlOf({ method: 'POST', path: '/api/auth/login' }, input, { target: 'https://saras.example', token: true, headers: ['X-Api-Key'] });
  assert.equal(
    curl,
    [
      "curl -X POST 'https://saras.example/api/auth/login' \\",
      "  -H 'Accept: application/json' \\",
      `  -H 'Authorization: Bearer '"$TOKEN" \\`,
      `  -H 'X-Api-Key: '"$X_API_KEY" \\`,
      "  -H 'Content-Type: application/json' \\",
      `  -d '{"email":"o'\\''neil@x.example","password":"'"$PASSWORD"'","profile":{"clientSecret":"'"$CLIENTSECRET"'","age":3},"tokens":[{"passwd":"'"$PASSWD"'"}]}'`,
    ].join('\n'),
  );
  assert.doesNotMatch(curl, /a-password|s3"/);
  assert.equal(calling.curlOf({ method: 'GET', path: '/api/reset/:secret' }, { secret: 'abc', q: 1 }, { target: '', token: false, headers: [] }), `curl -X GET "$TARGET"'/api/reset/'"$SECRET"'?q=1' \\\n  -H 'Accept: application/json'`);
});

test('under a name a secret goes by, everything is secret: a text, a number, a yes or a no, and each of them down a list or a record', () => {
  assert.deepEqual(calling.hidden({ secretPin: 1234, PassWord: '', passwdOk: false, none: 0 }), { secretPin: '<SECRETPIN bare>', PassWord: '<PASSWORD>', passwdOk: '<PASSWDOK bare>', none: 0 });
  assert.deepEqual(calling.hidden({ apiSecrets: ['s1', 2, null], name: 'a' }), { apiSecrets: ['<APISECRETS_0>', '<APISECRETS_1 bare>', null], name: 'a' });
  assert.deepEqual(calling.hidden({ password: { current: 'a', next: 'b', tries: [3] } }), { password: { current: '<PASSWORD_CURRENT>', next: '<PASSWORD_NEXT>', tries: ['<PASSWORD_TRIES_0 bare>'] } });
  assert.deepEqual(calling.hidden([{ a: { secret: { deep: [{ er: true }] } } }, 'password']), [{ a: { secret: { deep: [{ er: '<SECRET_DEEP_0_ER bare>' }] } } }, 'password']);
  assert.deepEqual([calling.hidden('secret'), calling.hidden(5), calling.hidden(null)], ['secret', 5, null]);
});

test('a variable is named after what it stands for, as a shell reads a name: a letter or "_" first, then letters, digits and "_"', () => {
  const names = ['password', 'X-Api-Key', 'clientSecret', '_secret', '9-lives', '2secret', 'pass word!', '$FOO', '--', ''];
  assert.deepEqual(names.map(calling.variableOf), ['PASSWORD', 'X_API_KEY', 'CLIENTSECRET', '_SECRET', '_9_LIVES', '_2SECRET', 'PASS_WORD_', '_FOO', 'VALUE', 'VALUE']);
  for (const name of names) assert.match(calling.variableOf(name), /^[A-Z_][A-Z0-9_]*$/);
});

test('the headers of a connection are a line each, and a line that is none is told', () => {
  assert.deepEqual(calling.headersOf('X-Api-Key: abc\n\n  Cookie:  a=b; c=d \nnot a header\n'), { headers: { 'X-Api-Key': 'abc', Cookie: 'a=b; c=d' }, problems: ['not a header'] });
  assert.deepEqual(calling.headersOf(''), { headers: {}, problems: [] });
});

test('the headers the browser gives back are a text by its name, whatever else was kept there', () => {
  assert.deepEqual(calling.headersKept({ 'X-Api-Key': 'abc', count: 3, nested: { a: 'b' }, none: null }), { 'X-Api-Key': 'abc' });
  assert.deepEqual([null, 'text', 5, ['a: b'], undefined].map(calling.headersKept), [{}, {}, {}, {}, {}]);
});

test('a call carries the token and the headers to the target they were saved for, and nothing of them to another', () => {
  const kept = { target: 'http://localhost:7230', token: 'tok-123', headers: { 'X-Api-Key': 'key-456' } };
  assert.deepEqual(calling.carriedTo('http://localhost:7230', kept), { token: 'tok-123', headers: { 'X-Api-Key': 'key-456' }, withheld: false });
  for (const target of ['https://evil.example', 'http://localhost:7231', 'http://localhost:7230/api', '']) assert.deepEqual(calling.carriedTo(target, kept), { token: '', headers: {}, withheld: true }, target);
  assert.deepEqual(calling.carriedTo('http://localhost:7230', { ...kept, target: null }), { token: '', headers: {}, withheld: true });
  assert.deepEqual(calling.carriedTo('https://boards.example', { target: 'http://localhost:7230', token: '', headers: {} }), { token: '', headers: {}, withheld: false });
  assert.deepEqual(calling.carriedTo('http://x', { target: 'http://x', token: 5, headers: ['a'] }), { token: '', headers: {}, withheld: false });
});

test('a host is this machine, or it is asked twice before data is changed on it', () => {
  assert.deepEqual(['localhost', '127.0.0.1', '[::1]', 'saras.localhost', 'saras.example', 'localhost.example', '10.0.0.1'].map(calling.isLocal), [true, true, true, true, false, false, false]);
});

test('a call asks twice when it changes data on another machine, and says what keeps it from going', () => {
  assert.deepEqual(
    [['POST', 'http://localhost:7230'], ['GET', 'https://saras.example'], ['DELETE', 'https://saras.example'], ['PUT', 'not an address']].map(([method, target]) => calling.asksTwice(method!, target!)),
    [false, false, true, false],
  );
  assert.equal(calling.whyNotSent({ missing: ['id'], refused: [] }, 'http://x'), 'The route takes id from the input: give it.');
  assert.equal(calling.whyNotSent({ missing: [], refused: [] }, ''), 'Say where calls go first: Connection.');
  assert.equal(calling.whyNotSent({ missing: [], refused: [] }, 'nowhere'), 'The target is not an address.');
  assert.equal(calling.whyNotSent({ missing: [], refused: [] }, 'http://localhost:7230'), '');
});

test('a target is an address a page can call: one that begins with http:// or https://', () => {
  assert.deepEqual(['http://localhost:7230', 'https://boards.example/api', 'HTTP://LOCALHOST'].map(calling.whyNoTarget), ['', '', '']);
  for (const text of ['localhost:3000', 'localhost:3000/api', 'file:///etc/hosts', 'javascript:alert(1)', 'ftp://boards.example', 'data:text/plain,x']) assert.equal(calling.whyNoTarget(text), 'A target begins with http:// or https://.', text);
  for (const text of ['nowhere', '//boards.example', 'http://']) assert.equal(calling.whyNoTarget(text), 'The target is not an address.', text);
  assert.equal(calling.whyNotSent({ missing: [], refused: [] }, 'localhost:3000'), 'A target begins with http:// or https://.');
});

interface Running {
  runCommand(entry: { ctx: string; n: string; w: string }, runner: string, lastMode?: string | null): string;
  whyNotServed(protocol: string): string;
  verdictOf(result: string): { glyph: string; word: string; cls: string };
  secondsText(seconds: unknown): string;
  bodyText(body: unknown): string;
  modeOfRun(health: { modes?: string[]; mode: string }, asked: string): string;
  healthOf(answer: { status: number; data: unknown } | null, name: string): unknown;
  runsCommand(module: string, runner: string, lastMode: string | null | undefined): string;
  runsStart(): RunsTold;
  runsTold(told: RunsTold, message: unknown): RunsTold;
  runsLines(kept: string, piece: string): { messages: unknown[]; kept: string };
  runsWords(told: RunsTold): string;
  runsVerdict(told: RunsTold): { glyph: string; words: string; cls: string };
  runsScope(ref: string): Record<string, string>;
  runsQueued(message: unknown): string[];
  caseStanding(state: string): { glyph: string; word: string; cls: string };
  rowStanding(states: string[]): { total: number; passed: number; bad: number; ran: number; busy: boolean; passedShare: string; badShare: string; words: string };
  failedOf(text: string | undefined): { ref?: string; says: string }[];
  timeText(ms: unknown): string;
}
interface RunsTold {
  mode: string;
  total: number;
  done: number;
  passed: number;
  failed: number;
  errors: number;
  now: string;
  failures: { ref: string; result: string; failed: unknown[] }[];
  ended: Record<string, unknown> | null;
  broken: string;
}

const running: Running = new Function(`${part('base')}\n${part('calling')}\n${part('copying')}\n${part('running')}\nreturn { runCommand, whyNotServed, verdictOf, secondsText, bodyText, modeOfRun, healthOf, runsCommand, runsStart, runsTold, runsLines, runsWords, runsVerdict, runsScope, runsQueued, caseStanding, rowStanding, failedOf, timeText };`)();

test('the command that runs one case narrows the runner to its operation, its when and its kind', () => {
  const runner = 'emb run test:operations';
  const example = { ctx: 'CreateBoard', n: 'a member makes one', w: 'example 1' };
  assert.equal(running.runCommand(example, runner, 'fast'), "O='CreateBoard' CASE='a member makes one' ROBUST=no FAST=yes emb run test:operations");
  assert.equal(running.runCommand(example, runner, null), "O='CreateBoard' CASE='a member makes one' ROBUST=no FAST=yes emb run test:operations");
  assert.equal(running.runCommand(example, runner, 'complete'), "O='CreateBoard' CASE='a member makes one' ROBUST=no emb run test:operations");
  assert.equal(running.runCommand({ ctx: 'EditBoard', n: "it's $HOME", w: 'counterexample 2' }, runner, 'complete'), "O='EditBoard' CASE='it'\\''s $HOME' ROBUST=only emb run test:operations");
  assert.equal(running.runCommand({ ctx: 'CreateBoard', n: 'called as visitor', w: 'counterexample, from a condition' }, 'opspicy suite', 'fast'), "O='CreateBoard' CASE='called as visitor' ROBUST=generated FAST=yes opspicy suite");
});

test('a run is told in a glyph and a word, a time as it reads, a body indented', () => {
  assert.deepEqual(['passed', 'failed', 'error'].map((result) => running.verdictOf(result)), [
    { glyph: '✓', word: 'passed', cls: 'ok' },
    { glyph: '✗', word: 'failed', cls: 'ko' },
    { glyph: '✗', word: 'could not be run', cls: 'ko' },
  ]);
  assert.deepEqual([0.04, 1.234, 38.4, 'x'].map(running.secondsText), ['0.04 s', '1.2 s', '38 s', '']);
  assert.equal(running.bodyText({ id: 1 }), '{\n  "id": 1\n}');
  assert.equal(running.bodyText('{"id":1}'), '{\n  "id": 1\n}');
  assert.deepEqual([running.bodyText('plain'), running.bodyText(null), running.bodyText('')], ['plain', '', '']);
  assert.match(running.whyNotServed('file:'), /opened as a file/);
  assert.match(running.whyNotServed('http:'), /not served/);
  assert.equal(running.modeOfRun({ modes: ['fast', 'complete'], mode: 'fast' }, 'complete'), 'complete');
  assert.equal(running.modeOfRun({ modes: ['fast'], mode: 'fast' }, 'complete'), 'fast');
});

test('a page is served by the explorer when /api/health says what the explorer says: this specification, a system, the runs it makes', () => {
  const health = { name: 'boards', target: 'http://127.0.0.1:4000', protected: false, modes: ['fast', 'complete'], mode: 'fast' };
  assert.equal(running.healthOf({ status: 200, data: health }, 'boards'), health);
  const others: [number, unknown][] = [[200, { status: 'ok' }], [200, { ...health, name: 'another' }], [200, { ...health, target: undefined }], [200, { ...health, modes: 'fast' }], [200, { ...health, modes: [1] }], [200, [health]], [200, 'ok'], [200, null], [503, health]];
  for (const [status, data] of others) assert.equal(running.healthOf({ status, data }, 'boards'), null, JSON.stringify(data));
  assert.equal(running.healthOf(null, 'boards'), null);
});

test('the command that runs every case is the runner, narrowed to the directory of a module when one is asked, in the fast run when it was the last or there was none', () => {
  const runner = 'emb run test:operations';
  assert.equal(running.runsCommand('', runner, 'complete'), 'emb run test:operations');
  assert.equal(running.runsCommand('', runner, null), 'FAST=yes emb run test:operations');
  assert.equal(running.runsCommand('boards', runner, 'fast'), "O='boards/' FAST=yes emb run test:operations");
  assert.equal(running.runsCommand("it's", runner, 'complete'), "O='it'\\''s/' emb run test:operations");
});

test('what a run of many cases told so far is what each message adds: what is to be run, the case that is, each that was with what did not hold, and the end', () => {
  const messages: unknown[] = [
    { is: 'started', mode: 'fast', cases: 3, operations: [] },
    { is: 'running', ref: 'case-A-examples-1' },
    { is: 'ran', ref: 'case-A-examples-1', operation: 'A', result: 'passed', seconds: 0.1, failed: [] },
    { is: 'running', ref: 'case-A-examples-2' },
    { is: 'ran', ref: 'case-A-examples-2', operation: 'A', result: 'failed', seconds: 0.1, failed: [{ ref: 'clause-A-ReqPost-1', says: 'ReqPost "it holds" does not hold after the call' }] },
    { is: 'running', ref: 'case-B-examples-1' },
    { is: 'ran', ref: 'case-B-examples-1', operation: 'B', result: 'error', seconds: 0, failed: [{ says: 'the case could not be run' }] },
    { is: 'ended', passed: 1, failed: 1, errors: 1, seconds: 0.2, stopped: false, report: null },
  ];
  const told = messages.reduce<RunsTold[]>((all, message) => [...all, running.runsTold(all.at(-1) ?? running.runsStart(), message)], []);
  assert.deepEqual(told.map((one) => `${running.runsWords(one)}${one.now ? ` · now ${one.now}` : ''}`), [
    '0 of 3 run · 0 passed · 0 failed',
    '0 of 3 run · 0 passed · 0 failed · now case-A-examples-1',
    '1 of 3 run · 1 passed · 0 failed',
    '1 of 3 run · 1 passed · 0 failed · now case-A-examples-2',
    '2 of 3 run · 1 passed · 1 failed',
    '2 of 3 run · 1 passed · 1 failed · now case-B-examples-1',
    '3 of 3 run · 1 passed · 1 failed · 1 could not be run',
    '3 of 3 run · 1 passed · 1 failed · 1 could not be run',
  ]);
  const last = told.at(-1)!;
  assert.deepEqual([last.mode, last.ended, last.failures.map((one) => [one.ref, one.result, one.failed.length])], ['fast', messages.at(-1), [['case-A-examples-2', 'failed', 1], ['case-B-examples-1', 'error', 1]]]);
  assert.deepEqual(running.runsVerdict(last), { glyph: '✗', words: '1 failed, 1 could not be run, 1 passed', cls: 'ko' });
  assert.deepEqual(running.runsVerdict(told[2]!), { glyph: '✓', words: '1 passed', cls: 'ok' });
  // What is no message of a run changes nothing, but a server that says it failed: the run is broken, in its words.
  assert.deepEqual([running.runsTold(last, 'ran'), running.runsTold(last, { is: 'unheard of' }), running.runsTold(last, null)], [last, last, last]);
  assert.equal(running.runsTold(told[3]!, { refused: 'The server failed: see its log.' }).broken, 'The server failed: see its log.');
});

test('the messages of a run come a line of JSON each, in pieces that end anywhere: a line is read when it is whole, and what is no JSON is no message', () => {
  const pieces = ['{"is":"started","ca', 'ses":2}\n{"is":"running","ref":"a"}\n', 'not json\n\n{"is":"ran"', ',"ref":"a"}\n{"refused":"it failed"}'];
  const read: unknown[][] = [];
  let kept = '';
  for (const piece of pieces) {
    const lines = running.runsLines(kept, piece);
    read.push(lines.messages);
    kept = lines.kept;
  }
  assert.deepEqual(read, [[], [{ is: 'started', cases: 2 }, { is: 'running', ref: 'a' }], [], [{ is: 'ran', ref: 'a' }]]);
  // What the last piece leaves with no line to end it is read at the end, as a line.
  assert.deepEqual([kept, running.runsLines(kept, '\n')], ['{"refused":"it failed"}', { messages: [{ refused: 'it failed' }], kept: '' }]);
});

test('a row asks the server to run what it names, by its anchor: a module, an operation, a case, and the whole suite by none', () => {
  assert.deepEqual(['module-boards', 'op-CreateBoard', 'case-CreateBoard-examples-1', '', 'test-CreateBoard'].map(running.runsScope), [{ module: 'module-boards' }, { operation: 'op-CreateBoard' }, { case: 'case-CreateBoard-examples-1' }, {}, {}]);
});

test('the cases that wait for a run are those its first message names, and none when it names none', () => {
  assert.deepEqual(running.runsQueued({ is: 'started', operations: [{ ref: 'op-A', cases: ['case-A-examples-1', 'case-A-examples-2'] }, { ref: 'op-B', cases: ['case-B-examples-1'] }, 'no operation', { ref: 'op-C' }] }), ['case-A-examples-1', 'case-A-examples-2', 'case-B-examples-1']);
  assert.deepEqual([running.runsQueued({ is: 'started' }), running.runsQueued(null), running.runsQueued({ operations: 'none' })], [[], [], []]);
});

test('a case says how it stands in a glyph and a word: where a run is with it, or what the last one decided', () => {
  assert.deepEqual(['queued', 'running', 'passed', 'failed', 'error', 'notrun', ''].map((state) => `${running.caseStanding(state).glyph} ${running.caseStanding(state).word}`), ['· queued', '◌ running…', '✓ passed', '✗ failed', '✗ could not be run', '○ not run', '○ not run']);
  assert.deepEqual(['queued', 'running', 'passed', 'failed'].map((state) => running.caseStanding(state).cls), ['nr', 'on', 'ok', 'ko']);
});

test('a row that holds cases counts them: what did not pass first, then how many were run of how many, and a case that waits or is being run is not run yet', () => {
  const standing = (...states: string[]): string => {
    const of = running.rowStanding(states);
    return `${of.words} | ${of.passedShare} ${of.badShare}${of.busy ? ' busy' : ''}`;
  };
  assert.equal(standing('notrun', 'notrun', 'notrun'), '0 / 3 | 0% 0%');
  assert.equal(standing('passed', 'passed', 'passed', 'passed'), '4 / 4 | 100% 0%');
  assert.equal(standing('passed', 'failed', 'passed', 'passed', 'passed', 'passed'), '1 failed · 6 / 6 | 83.3% 16.7%');
  assert.equal(standing('passed', 'failed', 'error', 'notrun'), '1 failed · 1 could not be run · 3 / 4 | 25% 50%');
  assert.equal(standing('passed', 'running', 'queued', 'queued'), '1 / 4 | 25% 0% busy');
  assert.equal(standing(), '0 / 0 | 0% 0%');
  assert.deepEqual([running.rowStanding(['failed', 'error', 'passed']).bad, running.rowStanding(['failed', 'queued']).ran], [2, 1]);
});

test('what did not hold is read from a row as a run tells it, or as the document keeps it; what is neither is nothing', () => {
  assert.deepEqual(running.failedOf('["it is not listed"]'), [{ says: 'it is not listed' }]);
  assert.deepEqual(running.failedOf('[{"ref":"clause-A-ReqPost-1","says":"it does not hold"},{"says":"nor this"},{"ref":"x"},7]'), [{ ref: 'clause-A-ReqPost-1', says: 'it does not hold' }, { says: 'nor this' }]);
  assert.deepEqual([running.failedOf(undefined), running.failedOf(''), running.failedOf('{"says":"alone"}'), running.failedOf('not JSON')], [[], [], [], []]);
});

test('a time reads in milliseconds under a second, and in seconds from there', () => {
  assert.deepEqual([4, 55.4, 999, 1000, 1240, 38_400, 'x'].map(running.timeText), ['4 ms', '55 ms', '999 ms', '1 s', '1.2 s', '38 s', '']);
});
