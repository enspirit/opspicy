// How the runner reaches the database: one that goes away, which is a real socket of this machine.
// What it observes of the state is in observing.test.ts.
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import type { AddressInfo, Socket } from 'node:net';
import { test } from 'node:test';
import { reader } from '../src/world.ts';

/**
 * What speaks enough of PostgreSQL's protocol to be connected to: whoever comes is let in and
 * told it is ready. It keeps what each said to start with, and can hang up on all of them.
 */
async function database(): Promise<{ url: string; startups: string[]; hangUp(): void; close(): void }> {
  const [sockets, startups]: [Socket[], string[]] = [[], []];
  const READY = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0, 0x5a, 0, 0, 0, 5, 0x49]);
  const server = createServer((socket) => {
    sockets.push(socket);
    socket.on('error', () => {});
    socket.once('data', (startup) => (startups.push(startup.toString('latin1')), socket.write(READY)));
  });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  const url = `postgres://reader:secret@127.0.0.1:${(server.address() as AddressInfo).port}/boards`;
  return { url, startups, hangUp: () => sockets.forEach((socket) => socket.destroy()), close: () => server.close() };
}

test('the database is opened to read, and one that goes away is what the next thing asked of it tells', async () => {
  const there = await database();
  const client = await reader(there.url);
  assert.match(there.startups[0] ?? '', /options\0-c default_transaction_read_only=on\0/);
  there.hangUp();
  // Long enough for the client to hear that it was hung up on: unheard, that stops the run where it stands.
  await new Promise((heard) => setTimeout(heard, 50));
  await assert.rejects(client.query('SELECT 1'));
  await client.end().catch(() => {});
  there.close();
});
