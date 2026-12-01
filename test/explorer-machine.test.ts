// This machine, as a request or an option names it: what the API of a served explorer is offered
// on, and whose requests it answers. Pure: tables of what is said, and what it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { urlOf, isLoopback, ownPage } from '../src/explorer/machine.ts';

test('a host is this machine by its name or its address, whatever its port, its case and the dot that ends it', () => {
  const here = ['127.0.0.1', '127.0.0.1:8080', '127.0.0.2', '127.255.255.254:80', '127.0.0.1.', 'localhost', 'localhost:8080', 'LOCALHOST', 'LocalHost:8080', 'localhost.', 'localhost.:8080', '::1', '[::1]', '[::1]:8080'];
  assert.deepEqual(here.filter((host) => !isLoopback(host)), []);
});

test('what is not plainly this machine is not: every interface, another machine, a name that holds its name, a short or a wrapped form of its address', () => {
  const elsewhere = [
    ...['', '0.0.0.0', '0.0.0.0:8080', '::', '[::]', '[::]:8080', '192.168.1.10', '128.0.0.1', 'evil.example', 'evil.example:8080'],
    ...['127.0.0.1.evil.example', 'localhost.evil.example', 'evil.localhost', 'localhost:8080@evil.example', '1127.0.0.1', 'xlocalhost'],
    ...['127.1', '127.0.0.256', '127.000.000.001', '::1:8080', '::ffff:127.0.0.1', '0:0:0:0:0:0:0:1', '[localhost]', '[127.0.0.1]', '[::1', '::1]', 'localhost:', 'localhost:x', 'localhost..'],
  ];
  assert.deepEqual(elsewhere.filter(isLoopback), []);
});

test('a request is the page\'s own when it names this machine and comes from the same place, or says no origin at all', () => {
  const cases: [string | undefined, string | undefined, boolean][] = [
    ['127.0.0.1:8080', undefined, true],
    ['127.0.0.1:8080', 'http://127.0.0.1:8080', true],
    ['localhost:8080', 'http://localhost:8080', true],
    ['LocalHost:8080', 'http://localhost:8080', true],
    ['[::1]:8080', 'http://[::1]:8080', true],
    ['localhost', 'http://localhost', true],
    ['127.0.0.1:8080', 'null', false],
    ['127.0.0.1:8080', '', false],
    ['127.0.0.1:8080', 'http://127.0.0.1:8081', false],
    ['127.0.0.1:8080', 'http://127.0.0.1', false],
    ['127.0.0.1:8080', 'https://127.0.0.1:8080', false],
    ['127.0.0.1:8080', 'http://127.0.0.1:8080/', false],
    ['127.0.0.1:8080', 'http://localhost:8080', false],
    ['localhost:8080', 'http://evil.example', false],
    ['localhost:8080', 'http://localhost:8080.evil.example', false],
    ['evil.example:8080', undefined, false],
    ['evil.example:8080', 'http://evil.example:8080', false],
    ['0.0.0.0:8080', 'http://0.0.0.0:8080', false],
    [undefined, undefined, false],
  ];
  for (const [host, origin, own] of cases) assert.equal(ownPage(host, origin), own, `${host} from ${origin}`);
});

test('with --allow-api-on-any-host, a request is the page\'s own when it names an address, or this machine, and comes from that very host; a name of another site is never its own', () => {
  const cases: [string | undefined, string | undefined, boolean][] = [
    ['127.0.0.1:8080', 'http://127.0.0.1:8080', true],
    ['0.0.0.0:8080', undefined, true],
    ['0.0.0.0:8080', 'http://0.0.0.0:8080', true],
    ['192.168.1.10:7280', 'http://192.168.1.10:7280', true],
    ['[::]:7280', 'http://[::]:7280', true],
    ['[2001:db8::1]:7280', 'http://[2001:db8::1]:7280', true],
    ['192.168.1.10:7280', 'http://evil.example', false],
    ['192.168.1.10:7280', 'http://192.168.1.10:8080', false],
    ['192.168.1.10:7280', 'null', false],
    ['evil.example:7280', undefined, false],
    ['evil.example:7280', 'http://evil.example:7280', false],
    ['saras.internal:7280', 'http://saras.internal:7280', false],
    ['127.0.0.1.evil.example:7280', 'http://127.0.0.1.evil.example:7280', false],
    ['localhost:7280', 'http://localhost:7280', true],
    [undefined, undefined, false],
  ];
  for (const [host, origin, own] of cases) assert.equal(ownPage(host, origin, true), own, `${host} from ${origin}`);
  assert.equal(ownPage('0.0.0.0:8080', undefined), false, 'without the flag, no address but this machine');
});

test('where a server is, is said as a reader types it', () => {
  assert.deepEqual([urlOf('127.0.0.1', 8080), urlOf('localhost', 80), urlOf('::1', 7280)], ['http://127.0.0.1:8080/', 'http://localhost:80/', 'http://[::1]:7280/']);
});
