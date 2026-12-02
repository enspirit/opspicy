// The system opspicy's own tests run a suite against: a keeper of boards,
// over HTTP, with a front door, a way to sign in and a way to be put back in a seed. It is a real
// server, small: what runs a case against it goes over the wire as it does against any other.
//
//   node test/boards/keeper.ts [port]     listens on 4000, or on the port given
//
// What it counts of its boards, its tally, it brings up to date a moment after a board is made, and
// not in the answer that makes it: what a scenario waits for.
//
// It has one fault, on purpose: renaming a board answers as if it had, and renames nothing. The
// suite beside it (suite/) says what renaming is, so a run of it finds the fault. And it lets any
// page call it, as a system that is called from an explorer opened as a file must.
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import type { AddressInfo } from 'node:net';

interface Board {
  id: number;
  name: string;
}

const PASSWORDS: Record<string, string> = { member: 's3cret-of-member' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

async function sentTo(request: IncomingMessage): Promise<unknown> {
  let text = '';
  for await (const chunk of request) text += chunk;
  return text ? (JSON.parse(text) as unknown) : {};
}

/** Whether what is sent is what a route takes: a record of texts, under these names and no other, each of the first there. What is not is refused before anything else is asked of it. */
const isOf = (sent: unknown, required: string[], optional: string[] = []): sent is Record<string, string> =>
  typeof sent === 'object' && sent !== null && !Array.isArray(sent) && required.every((name) => name in sent) && Object.entries(sent).every(([name, value]) => [...required, ...optional].includes(name) && typeof value === 'string');

const NOT_OF_ITS_TYPE: [number, unknown] = [400, { code: 'request.invalid' }];

/** The keeper of boards: started on the port given, or on one of its own, it tells its origin and how many times it was put back in a seed. */
export async function boardKeeper(port = 0): Promise<{ origin: string; seeded(): number; close(): Promise<void> }> {
  let boards: Board[] = [];
  let tally = 0;
  let seeds = 0;
  // A tally that is brought up to date belongs to the seed it was started in: one of a seed since put back is dropped.
  const tallied = (seed: number): void => void setTimeout(() => (seed === seeds ? (tally = boards.length) : undefined), 60);
  const answer = async (request: IncomingMessage): Promise<[number, unknown, Record<string, string>?]> => {
    const { pathname } = new URL(request.url ?? '/', 'http://x');
    if (request.method === 'OPTIONS') return [204, null];
    const who = /who=(\w+)/.exec(request.headers.cookie ?? '')?.[1];
    const sent = request.method === 'GET' ? {} : await sentTo(request);
    const named = /^\/api\/boards\/([^/]+)$/.exec(pathname)?.[1];
    if (pathname === '/seed') return [200, { installed: ((boards = [{ id: 1, name: 'Invoices' }]), (tally = 1), ++seeds) }];
    if (pathname === '/login') {
      // It takes a name and a password, which a suite's configuration may call `pass`.
      if (!isOf(sent, ['name'], ['pass', 'password']) || (sent.pass ?? sent.password) === undefined) return NOT_OF_ITS_TYPE;
      return (sent.pass ?? sent.password) === PASSWORDS[sent.name!] ? [200, { name: sent.name }, { 'set-cookie': `who=${sent.name}; Path=/` }] : [401, { code: 'auth.wrong' }];
    }
    if (!who) return [401, { code: 'auth.signedOut' }];
    if (pathname === '/api/boards' && request.method === 'GET') return [200, boards];
    if (pathname === '/api/tally' && request.method === 'GET') return [200, { boards: tally }];
    if (pathname === '/api/boards') {
      if (!isOf(sent, [], ['name'])) return NOT_OF_ITS_TYPE;
      if ((sent.name ?? '').trim() === '') return [400, { code: 'boards.nameRequired' }];
      tallied(seeds);
      return [201, boards[boards.push({ id: boards.length + 1, name: sent.name! }) - 1]];
    }
    // A board is renamed by its number, to a name: what says another thing is refused, whether the board is known or not.
    if (named !== undefined && request.method === 'PUT' && (!/^\d+$/.test(named) || !isOf(sent, ['name']))) return NOT_OF_ITS_TYPE;
    const board = boards.find((one) => one.id === Number(named));
    return board ? [200, board] : [404, { code: 'boards.unknown' }];
  };
  const server: Server = createServer((request, response) => {
    answer(request).then(([status, body, headers]) => response.writeHead(status, { ...CORS, 'content-type': 'application/json', ...headers }).end(body === null ? undefined : JSON.stringify(body)));
  });
  await new Promise<void>((listening) => server.listen(port, '127.0.0.1', listening));
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seeded: () => seeds, close: () => new Promise((closed) => server.close(() => closed())) };
}

if (import.meta.main) {
  const keeper = await boardKeeper(Number(process.argv[2] ?? 4000));
  console.log(`The keeper of boards is at ${keeper.origin}`);
}
