// A system to try opspicy on: a splitter of shared expenses, for a group of three, over HTTP. Who
// pays for the group is owed by those who shared it, a share each; who owes pays back. It is a
// real server, small, with a front door, a way to sign in and a way to be put back in a seed:
// what runs a case against it goes over the wire as it does against any other.
//
//   node example/splitter.ts [port]     listens on 4000, or on the port given
//
// At its front door it gives a page to use it by (ui/): the app a member has in hand and, beside
// it, the operations it is made of, each decided on the state as the page is used. The page asks
// what is beside it, so the splitter may be served under a path of a larger site: training.ts
// does, with the explorer of its suite beside it.
//
// Amounts are in cents. An amount that does not split evenly leaves cents over: the first of those
// who share it owe one more each, so that what is owed is what was paid.
//
//   SPLITTER_FAULT=yes node example/splitter.ts     the same, with one fault, on purpose
//
// Asked to, the splitter forgets those cents. Its answer is right, every share is right to the
// cent, and the balances no longer sum to zero: the suite beside it (suite/) says they do, so a run
// of it finds the fault, and only on an amount that does not split evenly. It is what shows what a
// run finds. Without it the splitter does what its suite says, which is what shows what such a
// system is.
//
// It lets any page call it, as a system that is called from an explorer opened as a file must.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import type { AddressInfo } from 'node:net';

interface Expense {
  id: number;
  label: string;
  amount: number;
  paidBy: string;
  sharedBy: string[];
}

const GROUP = ['ann', 'bob', 'cy'];
const PASSWORDS: Record<string, string> = { ann: 'ann-s3cret', bob: 'bob-s3cret', cy: 'cy-s3cret' };
/** The page, the one that explains it, and the two scripts they ask for: read when asked, so that one changed is the one given. */
const PAGE: Record<string, [file: string, type: string]> = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/about': ['about.html', 'text/html; charset=utf-8'],
  '/ui/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/ui/operations.js': ['operations.js', 'text/javascript; charset=utf-8'],
};
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

type Answer = [number, unknown, Record<string, string>?];

async function sentTo(request: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const chunk of request) text += chunk;
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

const isAmount = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

/**
 * The splitter: started on the port given, or on one of its own, it tells its origin and how many
 * times it was put back in a seed. It does what its suite says, unless it is started `faulty`: it
 * then has its one fault. Told where its `specification` is read, an address its page leads to,
 * it tells its page, which leads there: training.ts serves both, and says so.
 */
export async function splitter(port = 0, { faulty = false, specification }: { faulty?: boolean; specification?: string } = {}): Promise<{ origin: string; seeded(): number; close(): Promise<void> }> {
  let expenses: Expense[] = [];
  let balances: Record<string, number> = {};
  let seeds = 0;

  /**
   * What an expense moves: the payer is owed the amount, and each who shares it owes their share.
   * The cents an uneven split leaves over are owed by the first of those who share it, one each.
   * The fault is to forget them: they are then owed by nobody.
   */
  const spend = ({ amount, paidBy, sharedBy }: Expense, sign: 1 | -1): void => {
    const share = Math.floor(amount / sharedBy.length);
    const over = faulty ? 0 : amount % sharedBy.length;
    balances[paidBy]! += sign * amount;
    sharedBy.forEach((who, nth) => (balances[who]! -= sign * (share + (nth < over ? 1 : 0))));
  };
  const kept = (expense: Omit<Expense, 'id'>): Expense => {
    const one = { id: expenses.reduce((last, e) => Math.max(last, e.id), 0) + 1, ...expense };
    expenses.push(one);
    spend(one, 1);
    return one;
  };
  /** The group as it is made: nothing spent, and everybody square, which is a balance of zero and not the lack of one. */
  const empty = (): void => {
    expenses = [];
    balances = Object.fromEntries(GROUP.map((who) => [who, 0]));
  };
  /** The seeds, by the name of their Background: the group as the splitter starts with it, and once it spent together. */
  const SEEDS: Record<string, () => void> = {
    'test/empty': empty,
    'test/base': () => {
      empty();
      kept({ label: 'Groceries', amount: 9000, paidBy: 'ann', sharedBy: ['ann', 'bob', 'cy'] });
      kept({ label: 'Taxi', amount: 1200, paidBy: 'bob', sharedBy: ['ann', 'bob'] });
    },
  };
  // It starts in a state, as it is put back in one: a group nobody asked anything of yet is a group all the same.
  empty();

  const answer = async (request: IncomingMessage): Promise<Answer> => {
    const { pathname, searchParams } = new URL(request.url ?? '/', 'http://x');
    if (request.method === 'OPTIONS') return [204, null];
    const sent = request.method === 'GET' ? {} : await sentTo(request);
    if (pathname === '/seed') {
      // The seed named, or the one of the example when none is.
      const seed = SEEDS[searchParams.get('id') ?? 'test/base'];
      return seed ? [200, { installed: (seed(), ++seeds) }] : [404, { code: 'seed.unknown' }];
    }
    if (pathname === '/login') {
      // What is no name and a password is refused before anything is compared: nobody's password is none.
      if (typeof sent.name !== 'string' || typeof sent.password !== 'string') return [400, { code: 'auth.notCredentials' }];
      return sent.password === PASSWORDS[sent.name] ? [200, { name: sent.name }, { 'set-cookie': `who=${sent.name}; Path=/` }] : [401, { code: 'auth.wrong' }];
    }
    const who = /who=(\w+)/.exec(request.headers.cookie ?? '')?.[1];
    if (!who || !GROUP.includes(who)) return [401, { code: 'auth.signedOut' }];

    if (pathname === '/logout' && request.method === 'POST') return [204, null, { 'set-cookie': 'who=; Path=/; Max-Age=0' }];
    if (pathname === '/api/me' && request.method === 'GET') return [200, { name: who }];
    if (pathname === '/api/balances' && request.method === 'GET') return [200, GROUP.map((one) => ({ who: one, balance: balances[one] }))];
    if (pathname === '/api/expenses' && request.method === 'GET') return [200, expenses];
    if (pathname === '/api/expenses' && request.method === 'POST') {
      const sharedBy = Array.isArray(sent.sharedBy) ? sent.sharedBy.map(String) : [];
      if (!isAmount(sent.amount)) return [400, { code: 'expenses.amountNotPositive' }];
      if (!sharedBy.length || sharedBy.some((one) => !GROUP.includes(one))) return [400, { code: 'expenses.notInTheGroup' }];
      return [201, kept({ label: String(sent.label ?? ''), amount: sent.amount, paidBy: who, sharedBy })];
    }
    const id = Number(/^\/api\/expenses\/(\d+)$/.exec(pathname)?.[1]);
    if (id && request.method === 'GET') return expenses.some((one) => one.id === id) ? [200, expenses.find((one) => one.id === id)] : [404, { code: 'expenses.unknown' }];
    if (id && request.method === 'DELETE') {
      const expense = expenses.find((one) => one.id === id);
      if (!expense) return [404, { code: 'expenses.unknown' }];
      if (expense.paidBy !== who) return [403, { code: 'expenses.notTheirs' }];
      expenses = expenses.filter((one) => one !== expense);
      spend(expense, -1);
      return [204, null];
    }
    if (pathname === '/api/settlements' && request.method === 'POST') {
      const to = String(sent.to);
      if (!isAmount(sent.amount)) return [400, { code: 'settlements.amountNotPositive' }];
      if (!GROUP.includes(to) || to === who) return [400, { code: 'settlements.notInTheGroup' }];
      if (balances[who]! + sent.amount > 0) return [400, { code: 'settlements.moreThanOwed' }];
      if (balances[to]! < sent.amount) return [400, { code: 'settlements.notOwed' }];
      balances[who]! += sent.amount;
      balances[to]! -= sent.amount;
      return [201, { from: who, to, amount: sent.amount }];
    }
    return [404, { code: 'unknown' }];
  };

  const server: Server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://x');
    // What the page leads to beside itself: the specification, where something serves it; nothing otherwise.
    if (request.method === 'GET' && pathname === '/ui/links.json') return void response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ specification: specification ?? null }));
    const page = request.method === 'GET' ? PAGE[pathname] : undefined;
    if (page) return void response.writeHead(200, { 'content-type': page[1], 'cache-control': 'no-store' }).end(readFileSync(new URL(`ui/${page[0]}`, import.meta.url)));
    answer(request).then(([status, body, headers]) => response.writeHead(status, { ...CORS, 'content-type': 'application/json', ...headers }).end(body === null ? undefined : JSON.stringify(body)));
  });
  await new Promise<void>((listening) => server.listen(port, '127.0.0.1', listening));
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seeded: () => seeds, close: () => new Promise((closed) => server.close(() => closed())) };
}

if (import.meta.main) {
  const faulty = process.env.SPLITTER_FAULT === 'yes';
  const running = await splitter(Number(process.argv[2] ?? 4000), { faulty });
  console.log(`The splitter is at ${running.origin}, and so is its page${faulty ? '. It has its fault: the cents an uneven split leaves over are owed by nobody' : ''}`);
}
