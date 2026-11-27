// The served explorer, over HTTP, where no system is needed: what it sends with every answer, whom
// it answers, and what it answers when its document cannot be written. A suite on disk, a server
// of this process, and requests whose headers say what a browser would not let a page say.
import assert from 'node:assert/strict';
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
