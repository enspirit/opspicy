// The served explorer, over HTTP, where no system is needed: what it sends with every answer, whom
// it answers, and what it answers when its document cannot be written. A suite on disk, a server
// of this process, and requests whose headers say what a browser would not let a page say.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Server } from 'node:http';
import type { Bench } from '../src/explorer/api.ts';
import { serverOf } from '../src/explorer/server.ts';
import { optionsOf } from '../src/explorer/site.ts';
import { boardsSuite } from './system.ts';
import { listening, over } from './wire.ts';

const root = boardsSuite();
/** A configuration that reaches nothing: what is asked here is answered before any system is called. */
const config: Bench['config'] = { api: 'http://127.0.0.1:1', mayEmptyTheDatabase: false, background: async () => {}, signIn: async () => {}, refusal: { type: 'Refusal', code: () => undefined } };
const bench: Bench = { root, config, name: 'boards', lastMode: () => null };

let served: Server;
let reading: Server;
let port = 0;
let readingPort = 0;

before(async () => {
  served = serverOf(optionsOf([root, '--api']), bench);
  reading = serverOf(optionsOf([root]), null);
  [port, readingPort] = [await listening(served), await listening(reading)];
});
after(() => {
  served.close();
  reading.close();
});

test('nothing it serves can be framed by another page, and every answer says so: the page, the API, and what it refuses', async () => {
  const answers = await Promise.all([over(port, 'GET', '/'), over(port, 'GET', '/api/health'), over(port, 'GET', '/api/nothing'), over(port, 'GET', '/nothing'), over(port, 'GET', '/favicon.ico'), over(readingPort, 'POST', '/'), over(readingPort, 'GET', '/api/health')]);
  assert.deepEqual(answers.map((one) => one.status), [200, 200, 404, 404, 204, 405, 404]);
  for (const { headers } of answers) {
    assert.match(String(headers['content-security-policy']), /(^|; )frame-ancestors 'none'(;|$)/);
    assert.equal(headers['x-frame-options'], 'DENY');
    assert.deepEqual([headers['x-content-type-options'], headers['referrer-policy'], headers['cache-control']], ['nosniff', 'no-referrer', 'no-store']);
  }
});

test('a document that cannot be written is answered as a failure, in a sentence, and never as a page: a report that is none, or not of the shape of one', async () => {
  const report = join(root, 'last.json');
  const withReport = serverOf(optionsOf([root, `--report=${report}`]), null);
  const at = await listening(withReport);
  try {
    for (const written of ['not JSON', '{"format":"another"}', '{"format":"opspicy-report/1","operations":[null]}', '{"format":"opspicy-report/1","operations":[{"file":"boards/operations/CreateBoard.yml","cases":7}]}']) {
      writeFileSync(report, written);
      for (const method of ['GET', 'HEAD']) {
        const answer = await over(at, method, '/');
        assert.deepEqual([answer.status, answer.headers['content-type']], [500, 'text/plain; charset=utf-8'], `${method} with ${written}`);
        assert.deepEqual(answer.body, { text: method === 'GET' ? 'The explorer could not be written: see the log of its server.\n' : '' }, written);
      }
    }
    writeFileSync(report, JSON.stringify({ format: 'opspicy-report/1', when: '2026-11-27T07:30:00.000Z', narrowed: [], fast: true, stopped: false, operations: [] }));
    assert.deepEqual(await over(at, 'GET', '/').then((one) => [one.status, one.headers['content-type']]), [200, 'text/html; charset=utf-8']);
  } finally {
    withReport.close();
  }
});

test('offered on this machine, the page is read by a name of this machine and by no other; offered everywhere, by any', async () => {
  const everywhere = serverOf(optionsOf([root, '--host=0.0.0.0']), null);
  const open = await listening(everywhere);
  try {
    for (const at of [port, readingPort]) {
      for (const host of ['evil.example', `evil.example:${at}`, '127.0.0.1.evil.example', '0.0.0.0', '192.168.1.10:80']) {
        const refused = await over(at, 'GET', '/', { host });
        assert.deepEqual([refused.status, refused.headers['content-type']], [403, 'text/plain; charset=utf-8'], host);
        assert.doesNotMatch(refused.body.text, /<section|op-CreateBoard/);
        assert.equal((await over(at, 'HEAD', '/index.html', { host })).status, 403, host);
      }
      for (const host of [`127.0.0.1:${at}`, `localhost:${at}`, `LOCALHOST:${at}`, `[::1]:${at}`, 'localhost']) assert.equal((await over(at, 'GET', '/', { host })).status, 200, host);
    }
    assert.deepEqual(await Promise.all(['evil.example', 'boards.example:8080', `127.0.0.1:${open}`].map((host) => over(open, 'GET', '/', { host }).then((one) => one.status))), [200, 200, 200]);
  } finally {
    everywhere.close();
  }
});

test('what is asked is limited in bytes, not in characters: a megabyte, and what is over is refused and not written', async () => {
  const review = join(root, 'review.md');
  const HEAD = '# Specification review\n';
  rmSync(review, { force: true });
  const over3 = await over(port, 'PUT', '/api/review', {}, HEAD + '€'.repeat(400_000));
  assert.deepEqual([over3.status, over3.body, existsSync(review)], [413, { refused: 'What is asked is more than the API takes: 1 MB.' }, false]);
  assert.equal((await over(port, 'PUT', '/api/review', {}, HEAD + 'a'.repeat(1_000_001 - HEAD.length))).status, 413);
  assert.equal((await over(port, 'PUT', '/api/review', {}, HEAD + '€'.repeat(333_000))).status, 200);
  assert.deepEqual([statSync(review).size, readFileSync(review, 'utf8').endsWith('€€')], [HEAD.length + 999_000, true]);
  const asked = await over(port, 'POST', '/api/run', { 'content-type': 'application/json' }, JSON.stringify({ case: 'x'.repeat(1_000_000) }));
  assert.deepEqual([asked.status, asked.body], [413, { refused: 'What is asked is more than the API takes: 1 MB.' }]);
  rmSync(review);
});

test('the page is the same until a file of the suite changes, and shows what changed at the next request: nothing is written twice for nothing', async () => {
  const suite = boardsSuite();
  const server = serverOf(optionsOf([suite]), null);
  const at = await listening(server);
  const read = async (): Promise<string> => (await over(at, 'GET', '/')).body.text;
  try {
    const first = await read();
    assert.deepEqual([await read(), await read()], [first, first]);
    const file = join(suite, 'specification/boards/operations/CreateBoard.yml');
    writeFileSync(file, readFileSync(file, 'utf8').replace('A member makes a board.', 'A member makes a board, and names it.'));
    const second = await read();
    assert.deepEqual([first.includes('and names it'), second.includes('A member makes a board, and names it.'), await read()], [false, true, second]);
  } finally {
    server.close();
  }
});

const OWN = 'The API answers the page this server gave, on this machine, and nobody else.';
const JSON_SAID = { 'content-type': 'application/json' };
/** What a request to the API is answered, in a word: refused as not the page's own, or let through to what it asks. */
const through = async (method: string, path: string, headers: Record<string, string>, body?: string): Promise<'own' | 'refused'> => ((await over(port, method, path, headers, body)).body.refused === OWN ? 'refused' : 'own');

test('the API answers a request that names this machine and comes from the same place, or says no origin: every other is refused before it is read', async () => {
  const here = `127.0.0.1:${port}`;
  const cases: [Record<string, string>, 'own' | 'refused'][] = [
    [{}, 'own'],
    [{ origin: `http://${here}` }, 'own'],
    [{ host: `localhost:${port}`, origin: `http://localhost:${port}` }, 'own'],
    [{ host: `LOCALHOST:${port}`, origin: `http://localhost:${port}` }, 'own'],
    [{ host: `[::1]:${port}`, origin: `http://[::1]:${port}` }, 'own'],
    [{ origin: 'null' }, 'refused'],
    [{ origin: `http://127.0.0.1:${port + 1}` }, 'refused'],
    [{ origin: `https://${here}` }, 'refused'],
    [{ origin: `http://${here}/` }, 'refused'],
    [{ origin: `http://localhost:${port}` }, 'refused'],
    [{ origin: 'http://evil.example' }, 'refused'],
    [{ origin: `http://${here}.evil.example` }, 'refused'],
    [{ host: 'evil.example' }, 'refused'],
    [{ host: `evil.example:${port}`, origin: `http://evil.example:${port}` }, 'refused'],
    [{ host: '0.0.0.0', origin: 'http://0.0.0.0' }, 'refused'],
  ];
  for (const [headers, expected] of cases) {
    assert.equal(await through('GET', '/api/health', headers), expected, JSON.stringify(headers));
    assert.equal(await through('POST', '/api/run', { ...JSON_SAID, ...headers }, '{"case":"case-Nothing"}'), expected, JSON.stringify(headers));
    assert.equal(await through('POST', '/api/call', { ...JSON_SAID, ...headers }, '{"operation":"op-Nothing"}'), expected, JSON.stringify(headers));
  }
});

test('a page of another site writes no review and gets no leave to ask: what it is refused says nothing of who may', async () => {
  const review = join(root, 'review.md');
  rmSync(review, { force: true });
  const foreign = { origin: 'http://evil.example' };
  const written = await over(port, 'PUT', '/api/review', foreign, '# Specification review\n\nfrom elsewhere\n');
  assert.deepEqual([written.status, written.body, existsSync(review)], [403, { refused: OWN }, false]);
  const asking = await over(port, 'OPTIONS', '/api/run', { ...foreign, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' });
  assert.deepEqual([asking.status, asking.body], [403, { refused: OWN }]);
  for (const { headers } of [written, asking, await over(port, 'GET', '/api/health', foreign), await over(port, 'GET', '/api/health'), await over(port, 'GET', '/')]) {
    assert.deepEqual(Object.keys(headers).filter((name) => name.startsWith('access-control-')), []);
  }
});

test('what is asked of a run or a call is JSON said as such: a body a form of another site could send is not read as one', async () => {
  const asked = '{"case":"case-Nothing"}';
  const NOT_JSON = { refused: 'What is asked is JSON, said as application/json.' };
  for (const type of ['text/plain', 'text/plain;charset=UTF-8', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'APPLICATION/JSON', undefined]) {
    const answer = await over(port, 'POST', '/api/run', type ? { 'content-type': type } : {}, asked);
    assert.deepEqual([answer.status, answer.body], [400, NOT_JSON], String(type));
    assert.deepEqual((await over(port, 'POST', '/api/call', type ? { 'content-type': type } : {}, '{"operation":"op-ListBoards"}')).body, NOT_JSON, String(type));
  }
  for (const type of ['application/json', 'application/json; charset=utf-8']) assert.deepEqual((await over(port, 'POST', '/api/run', { 'content-type': type }, asked)).body, { refused: 'The specification has no case at "case-Nothing".' }, type);
  for (const body of ['', '{', 'not JSON']) assert.deepEqual((await over(port, 'POST', '/api/run', JSON_SAID, body)).body, NOT_JSON, body);
  assert.deepEqual(await over(port, 'DELETE', '/api/run').then((one) => [one.status, one.body]), [404, { refused: 'The API has no DELETE /api/run.' }]);
});
