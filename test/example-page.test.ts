// The page of the example, held outside a browser: what it says of the splitter's operations is what
// the suite beside it says, and what it decides of a call is what a run of that suite decides.
// Its operations are read as the page reads them, the same file; every case of the suite is then made
// over the wire against the splitter, in this process, and judged by the page's own functions.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { splitter } from '../example/splitter.ts';
import { readSuite } from '../src/files.ts';
import { credentialsOf, isForType } from '../src/suite.ts';
import type { Case, Operation } from '../src/suite.ts';

interface State {
  session: { name: string } | null;
  expenses: unknown[] | null;
  balances: { who: string; balance: number }[] | null;
}
interface Decided {
  kind: string;
  says: string;
  formaldef?: string;
  verdict: 'holds' | 'fails' | 'told' | 'unknown';
}
interface Judged {
  accepted: boolean;
  status: number;
  code?: string;
  unchanged: boolean;
  pre: Decided[];
  post: Decided[];
  changes: string[];
  findings: string[];
}
interface PageOperation {
  name: string;
  observes?: boolean;
  description: string;
  agent: string;
  entry: string;
  input?: string;
  request(input: unknown): { method: string; path: string; body?: unknown };
  clauses: { kind: string; says: string; formaldef?: string }[];
}
interface ThePage {
  OPERATIONS: PageOperation[];
  operationNamed(name: string): PageOperation;
  demands(operation: PageOperation, call: { me: string | null; input: unknown; before: State }): Decided[];
  possible(operation: PageOperation, call: { me: string | null; input: unknown; before: State }): boolean;
  judged(operation: PageOperation, call: { me: string | null; input: unknown; before: State; after: State; status: number; output: unknown }): Judged;
  centsOf(text: string): number | null;
  money(cents: number): string;
  signed(cents: number): string;
}

const thePage: ThePage = await import(new URL('../example/ui/operations.js', import.meta.url).href);
const suite = readSuite(fileURLToPath(new URL('../example/suite', import.meta.url)));
const passwords = credentialsOf(suite.model);

let running: Awaited<ReturnType<typeof splitter>>;
// The splitter of these tests has its fault: what the page decides of it is what a run of the suite decides.
before(async () => {
  running = await splitter(0, { faulty: true });
});
after(() => running.close());

test('the splitter has its fault only when it is started with it: otherwise the cents an uneven split leaves over are owed by the first who share it, and taken back with the expense', async () => {
  const balancesOf = async (faulty: boolean): Promise<number[][]> => {
    const started = await splitter(0, { faulty });
    try {
      const ask = async (method: string, path: string, cookie = '', body?: unknown): Promise<Response> => fetch(`${started.origin}${path}`, { method, headers: { cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
      const ann = (await ask('POST', '/login', '', passwords.ann)).headers.get('set-cookie')!.split(';')[0]!;
      const told = async (): Promise<number[]> => ((await (await ask('GET', '/api/balances', ann)).json()) as { balance: number }[]).map((one) => one.balance);
      const dinner = (await (await ask('POST', '/api/expenses', ann, { label: 'Dinner', amount: 10000, sharedBy: ['bob', 'cy', 'ann'] })).json()) as { id: number };
      const paid = await told();
      await ask('DELETE', `/api/expenses/${dinner.id}`, ann);
      return [paid, await told()];
    } finally {
      await started.close();
    }
  };
  // Ann paid 100.00 for Bob, Cy and Ann: a third each, and the cent over is Bob's, who is the first of them.
  assert.deepEqual(await balancesOf(false), [[6667, -3334, -3333], [0, 0, 0]]);
  assert.deepEqual(await balancesOf(true), [[6667, -3333, -3333], [0, 0, 0]]);
});

/** Somebody at the front door, as a browser is: what they are answered, and the cookie they are given kept. */
function visitor() {
  let cookie = '';
  const ask = async (method: string, path: string, body?: unknown): Promise<{ status: number; type: string; text: string; body: unknown }> => {
    const answer = await fetch(`${running.origin}${path}`, { method, headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const given = answer.headers.get('set-cookie');
    if (given) cookie = given.split(';')[0]!.endsWith('=') ? '' : given.split(';')[0]!;
    const text = await answer.text();
    const type = answer.headers.get('content-type') ?? '';
    return { status: answer.status, type, text, body: text && type.includes('json') ? JSON.parse(text) : null };
  };
  /** The state, as the page observes it. */
  const observed = async (): Promise<State> => {
    const session = await ask('GET', '/api/me');
    if (session.status !== 200) return { session: null, expenses: null, balances: null };
    return { session: session.body as State['session'], expenses: (await ask('GET', '/api/expenses')).body as unknown[], balances: (await ask('GET', '/api/balances')).body as State['balances'] };
  };
  return { ask, observed };
}

/** A case of the suite, made as the page makes a call: in the seed, as its actor, observed before and after, and judged. */
async function made(operation: Operation, kase: Case): Promise<Judged> {
  const one = thePage.operationNamed(operation.name);
  const who = visitor();
  await who.ask('POST', `/seed?id=${encodeURIComponent(kase.given.seed)}`);
  const credentials = passwords[kase.given.actor];
  if (credentials) await who.ask('POST', '/login', credentials);
  const before = await who.observed();
  const { method, path, body } = one.request(kase.input ?? {});
  const answer = await who.ask(method, path, body);
  return thePage.judged(one, { me: before.session?.name ?? null, input: kase.input ?? {}, before, after: await who.observed(), status: answer.status, output: answer.body });
}

test('a splitter that was just started holds a state, though nobody put it in one: a group that spent nothing, everybody square, which the seed of that name puts it back in', async () => {
  const started = await splitter();
  try {
    const ask = async (method: string, path: string, cookie = '', body?: unknown): Promise<Response> => fetch(`${started.origin}${path}`, { method, headers: { cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    const ann = (await ask('POST', '/login', '', passwords.ann)).headers.get('set-cookie')!.split(';')[0]!;
    const told = async (): Promise<unknown[]> => [await (await ask('GET', '/api/balances', ann)).json(), await (await ask('GET', '/api/expenses', ann)).json()];
    const square = [{ who: 'ann', balance: 0 }, { who: 'bob', balance: 0 }, { who: 'cy', balance: 0 }];
    assert.deepEqual(await told(), [square, []]);
    assert.equal((await ask('POST', '/api/expenses', ann, { label: 'Tickets', amount: 3000, sharedBy: ['ann', 'bob', 'cy'] })).status, 201);
    assert.deepEqual((await told())[0], [{ who: 'ann', balance: 2000 }, { who: 'bob', balance: -1000 }, { who: 'cy', balance: -1000 }]);
    // A seed is known by the name of its Background, and one that is not is not installed.
    assert.deepEqual([(await ask('POST', '/seed?id=test/empty')).status, await told()], [200, [square, []]]);
    assert.deepEqual([(await ask('POST', '/seed?id=test/none')).status, started.seeded()], [404, 1]);
  } finally {
    await started.close();
  }
});

test('the page says each operation of the suite in its words: its description, who performs it, its entry, and every clause, with its kind, its sentence and its formaldef', () => {
  const said = thePage.OPERATIONS.map((one) => ({
    name: one.name,
    description: one.description,
    agent: one.agent,
    entry: one.entry,
    input: one.input,
    observes: Boolean(one.observes),
    clauses: one.clauses.filter((clause) => clause.kind !== 'Input').map(({ kind, says, formaldef }) => ({ kind, says, formaldef })),
  }));
  const written = suite.operations.map((operation) => ({
    name: operation.name,
    description: operation.description,
    agent: operation.agent,
    entry: `${operation.entry.method} ${operation.entry.path}`,
    input: operation.input,
    observes: operation.observes,
    clauses: operation.clauses.map(({ kind, description, formaldef }) => ({ kind, says: description, formaldef })),
  }));
  const byName = <T extends { name: string }>(all: T[]): T[] => [...all].sort((a, b) => a.name.localeCompare(b.name));
  assert.deepEqual(byName(said), byName(written));
});

test('what a type says of an input is a clause of the page too: each operation that is given something says one, and one only', () => {
  for (const one of thePage.OPERATIONS) assert.equal(one.clauses.filter((clause) => clause.kind === 'Input').length, one.input ? 1 : 0, one.name);
});

test('every case of the suite, made as the page makes a call, is judged as a run judges it: the one fault is found, and nothing else', async () => {
  const told: string[] = [];
  for (const operation of suite.operations) {
    for (const kase of operation.cases) {
      const call = await made(operation, kase);
      const line = `${operation.name}, ${kase.description}`;
      assert.deepEqual([call.status, call.code], [kase.then.status, kase.then.code], line);
      if (kase.kind === 'example') {
        assert.deepEqual([call.accepted, call.pre.filter((clause) => clause.verdict === 'fails')], [true, []], line);
        for (const finding of call.findings) told.push(`${line}: ${finding}`);
        continue;
      }
      // A counterexample: refused, the state as it was, and the precondition it is for is the one that failed here, and the only one.
      // One the page does not decide, a password, fails nothing here: it is the splitter that knew.
      assert.deepEqual([call.accepted, call.unchanged, call.findings], [false, true, []], line);
      const violated = call.pre.find((clause) => (isForType(operation, kase) ? clause.kind === 'Input' : clause.says === kase.for));
      assert.deepEqual([violated?.verdict === 'told' ? [] : [violated?.says], violated?.verdict === 'holds'], [call.pre.filter((clause) => clause.verdict === 'fails').map((clause) => clause.says), false], line);
    }
  }
  assert.deepEqual(told, ['AddExpense, Ann pays a dinner for the three, which leaves a cent over: ReqPost "the balances still sum to zero" does not hold after the call']);
});

test('a button is held back by the state, and by what it is given: what may be asked in the seed, by whom', async () => {
  const signedIn = async (name: string): Promise<State> => {
    const who = visitor();
    await who.ask('POST', '/seed');
    await who.ask('POST', '/login', passwords[name]);
    return who.observed();
  };
  const [ann, bob, cy] = [await signedIn('ann'), await signedIn('bob'), await signedIn('cy')];
  const failing = (name: string, before: State, input: unknown): string[] =>
    thePage
      .demands(thePage.operationNamed(name), { me: before.session?.name ?? null, input, before })
      .filter((clause) => clause.verdict === 'fails')
      .map((clause) => clause.says);
  const lunch = { label: 'Lunch', amount: 4500, sharedBy: ['ann', 'bob', 'cy'] };
  assert.deepEqual(
    [
      failing('RemoveExpense', ann, { id: 1 }),
      failing('RemoveExpense', bob, { id: 1 }),
      failing('RemoveExpense', bob, { id: 2 }),
      failing('SettleUp', bob, { to: 'ann', amount: 2400 }),
      failing('SettleUp', bob, { to: 'ann', amount: 2401 }),
      failing('SettleUp', cy, { to: 'bob', amount: 1000 }),
      failing('SettleUp', ann, { to: 'bob', amount: 100 }),
      failing('AddExpense', cy, lunch),
      failing('AddExpense', cy, { ...lunch, sharedBy: [] }),
      failing('SignIn', bob, { name: 'ann', password: 'ann-s3cret' }),
      failing('SignOut', bob, {}),
    ],
    [[], ['the requester paid it'], [], [], ['the requester owes at least that much'], ['whom it is paid to is owed at least that much'], ['the requester has a debt', 'the requester owes at least that much', 'whom it is paid to is owed at least that much'], [], ['it is shared among the group'], ['the requester is not signed in'], []],
  );
  // No expense is pointed at yet: nothing is decided of it, and nothing is asked.
  assert.deepEqual([...new Set(thePage.demands(thePage.operationNamed('RemoveExpense'), { me: 'bob', input: null, before: bob }).map((clause) => clause.verdict))], ['unknown', 'holds']);
});

test('a visitor is told nothing: what reads the state is not decided, and only signing in may be asked', async () => {
  const nobody: State = { session: null, expenses: null, balances: null };
  const standing = (name: string, input: unknown): string[] => thePage.demands(thePage.operationNamed(name), { me: null, input, before: nobody }).map((clause) => `${clause.says}: ${clause.verdict}`);
  assert.deepEqual(standing('SettleUp', { to: 'ann', amount: 100 }), [
    'it is a Repayment: whom it is paid to, an amount above zero: holds',
    'the requester has a debt: unknown',
    'the requester is signed in: fails',
    'the requester owes at least that much: unknown',
    'whom it is paid to is owed at least that much: unknown',
  ]);
  assert.deepEqual(
    thePage.OPERATIONS.filter((one) => thePage.possible(one, { me: null, input: one.name === 'SignIn' ? { name: 'ann', password: 'x' } : {}, before: nobody })).map((one) => one.name),
    ['SignIn'],
  );
});

test('an amount is typed as money and given in cents; what is no amount is none', () => {
  assert.deepEqual(['45', '45.5', '45,50', ' 0.07 ', '100.00', '', '-5', '1.234', 'ten'].map(thePage.centsOf), [4500, 4550, 4550, 7, 10000, null, null, null, null]);
  assert.deepEqual([thePage.money(5400), thePage.money(7), thePage.signed(5400), thePage.signed(-2405), thePage.signed(0)], ['54.00', '0.07', '+54.00', '−24.05', '0.00']);
});

test('the splitter gives its page at its front door, and the scripts the page asks for; it says who is signed in to them alone, and signs out', async () => {
  const who = visitor();
  const page = await who.ask('GET', '/');
  assert.deepEqual([page.status, page.type], [200, 'text/html; charset=utf-8']);
  const asked = [...page.text.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1]!);
  assert.deepEqual(asked, ['ui/app.js']);
  for (const script of ['/ui/app.js', '/ui/operations.js']) assert.deepEqual([(await who.ask('GET', script)).status, (await who.ask('GET', script)).type], [200, 'text/javascript; charset=utf-8'], script);
  // The page that explains it is given too, and asks for the operations of the page, to say them as it does.
  const about = await who.ask('GET', '/about');
  assert.deepEqual([about.status, about.type, /from '\.\/ui\/operations\.js'/.test(about.text), /https?:\/\//.test(about.text)], [200, 'text/html; charset=utf-8', true, false]);
  // The page fetches nothing but the splitter: no address of another site is in it.
  assert.doesNotMatch(page.text + (await who.ask('GET', '/ui/app.js')).text, /https?:\/\//);

  assert.deepEqual((await who.observed()).session, null);
  assert.equal((await who.ask('POST', '/login', { name: 'bob', password: 'wrong' })).status, 401);
  assert.deepEqual((await who.observed()).session, null);
  // No password is not the password of somebody the group does not have: what is no name and a password is refused as such, and nobody is signed in.
  const refused = async (sent: unknown): Promise<unknown[]> => [(await who.ask('POST', '/login', sent)).status, ((await who.ask('POST', '/login', sent)).body as { code?: string }).code, (await who.observed()).session];
  for (const sent of [{ name: 'dan' }, { name: 'bob' }, { password: 'bob-s3cret' }, { name: 7, password: 'x' }, {}]) assert.deepEqual(await refused(sent), [400, 'auth.notCredentials', null], JSON.stringify(sent));
  assert.deepEqual(await refused({ name: 'constructor', password: 'x' }), [401, 'auth.wrong', null]);
  assert.equal((await who.ask('POST', '/login', passwords.bob)).status, 200);
  assert.deepEqual((await who.observed()).session, { name: 'bob' });
  assert.equal((await who.ask('POST', '/logout')).status, 204);
  assert.deepEqual([(await who.observed()).session, (await who.ask('GET', '/api/balances')).status], [null, 401]);
});
