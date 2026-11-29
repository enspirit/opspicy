// The schemes a browser signs in with: its cookies, those a call gets and those it is given, and
// any header it holds, sent with every call.
// A real server answers, so what is sent is what the system receives.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { IncomingHttpHeaders, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { Configuration } from '../src/configuration.ts';
import type { Called } from '../src/world.ts';
import { browser } from '../src/world.ts';

let server: Server;
let api = '';
const received: IncomingHttpHeaders[] = [];

before(async () => {
  server = createServer((request, response) => {
    received.push(request.headers);
    response.setHeader('set-cookie', 'sid=s1; Path=/');
    response.setHeader('content-type', 'application/json');
    response.end('{"ok":true}');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => new Promise<void>((resolve) => server.close(() => resolve())));

const configuration = (): Configuration => ({ api, mayEmptyTheDatabase: false, background: async () => {}, signIn: async () => {}, refusal: { type: 'Refusal', code: () => null } }) as Configuration;

test('a header a browser holds is sent with every call, and a call of another browser does not carry it', async () => {
  received.length = 0;
  const bearer = browser(configuration(), 'origin-a');
  const other = browser(configuration(), 'origin-b');
  bearer.header('Authorization', 'Bearer the-token');
  await bearer.call('GET', '/api/one');
  await bearer.call('POST', '/api/two', {});
  await other.call('GET', '/api/three');
  assert.equal(received[0]?.authorization, 'Bearer the-token');
  assert.equal(received[1]?.authorization, 'Bearer the-token');
  assert.equal(received[2]?.authorization, undefined);
});

test('a header replaces the one held under the same name, whatever its case', async () => {
  received.length = 0;
  const held = browser(configuration(), 'origin');
  held.header('x-token', 'first');
  held.header('X-Token', 'second');
  await held.call('GET', '/api/one');
  assert.equal(received[0]?.['x-token'], 'second');
});

test('the cookies are kept as they were: a header is sent beside them, and neither replaces the other', async () => {
  received.length = 0;
  const both = browser(configuration(), 'origin');
  both.header('authorization', 'Bearer the-token');
  await both.call('GET', '/api/one');
  await both.call('GET', '/api/two');
  assert.equal(received[0]?.cookie, '');
  assert.equal(received[1]?.cookie, 'sid=s1');
  assert.equal(received[1]?.authorization, 'Bearer the-token');
});

test('a cookie a browser is given is sent with every call, as one a call got: somebody a seed holds a session of is signed in without a call', async () => {
  received.length = 0;
  const signed = browser(configuration(), 'origin');
  signed.cookie('token', 'planted');
  signed.cookie('sid', 'the-session-of-ann');
  await signed.call('GET', '/api/one');
  await signed.call('GET', '/api/two');
  // What the first call was answered replaces the cookie of that name, and leaves the other.
  assert.deepEqual([received[0]?.cookie, received[1]?.cookie], ['token=planted; sid=the-session-of-ann', 'token=planted; sid=s1']);
  const other = browser(configuration(), 'origin');
  await other.call('GET', '/api/three');
  assert.equal(received[2]?.cookie, '');
});

test('the origin is still told by the proxy header, whatever the browser holds', async () => {
  received.length = 0;
  const from = browser({ ...configuration(), originHeader: 'x-forwarded-for' }, '10.1.2.3');
  from.header('authorization', 'Bearer the-token');
  await from.call('GET', '/api/one');
  assert.equal(received[0]?.['x-forwarded-for'], '10.1.2.3');
});

test('what a run is told of a call never carries what the call was signed with', async () => {
  const heard: Called[] = [];
  const signed = browser(configuration(), 'origin', (called) => void heard.push(called));
  signed.header('authorization', 'Bearer the-token');
  await signed.call('POST', '/api/one', { name: 'x' });
  assert.equal(heard.length, 1);
  assert.equal(JSON.stringify(heard).includes('the-token'), false);
  assert.deepEqual(Object.keys(heard[0] ?? {}).sort(), ['body', 'method', 'ms', 'path', 'sent', 'status'].sort());
});
