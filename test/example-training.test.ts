// The example at one address (example/training.ts), over the wire: the app under /app/, the
// explorer of its suite under /spec/, with its API, and the cases of the suite run against a
// splitter of their own, so that who is learning in the app loses nothing to a run.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { splitter } from '../example/splitter.ts';
import { training } from '../example/training.ts';

type Body = Record<string, any>;

let running: Awaited<ReturnType<typeof training>>;
before(async () => {
  running = await training();
});
after(() => running?.close());

/** Somebody at the address of the example, as a browser is: what they are answered, without following where it leads, and the cookie they are given kept. */
function visitor(origin: () => string = () => running.origin) {
  let cookie = '';
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; type: string; location: string | null; text: string; json(): Body }> => {
    const answer = await fetch(`${origin()}${path}`, { method, redirect: 'manual', headers: { cookie, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const given = answer.headers.get('set-cookie');
    if (given) cookie = given.split(';')[0]!;
    const text = await answer.text();
    return { status: answer.status, type: answer.headers.get('content-type') ?? '', location: answer.headers.get('location'), text, json: () => JSON.parse(text) as Body };
  };
}

/** What a run of many cases told through the address of the example, a message for each line. */
const linesOf = (text: string): Body[] => text.trimEnd().split('\n').map((line) => JSON.parse(line) as Body);

test('one address has the app under /app/ and its specification under /spec/; its root leads to the page that explains, and a path with no slash to end it to the one that has', async () => {
  const ask = visitor();
  const led = async (path: string): Promise<[number, string | null]> => [(await ask('GET', path)).status, (await ask('GET', path)).location];
  assert.deepEqual([await led('/'), await led('/app'), await led('/spec'), await led('/app?mode=x')], [[302, '/app/about'], [301, '/app/'], [301, '/spec/'], [301, '/app/']]);
  assert.deepEqual([(await ask('GET', '/nowhere')).status, (await ask('GET', '/api/me')).status, (await ask('GET', '/application/')).status], [404, 404, 404]);
  const [app, about, spec] = [await ask('GET', '/app/'), await ask('GET', '/app/about'), await ask('GET', '/spec/')];
  assert.deepEqual([app.status, about.status, spec.status].concat([app.type, spec.type].map((type) => (type.startsWith('text/html') ? 200 : 0))), [200, 200, 200, 200, 200]);
  assert.match(app.text, /<title>Splitter<\/title>/);
  assert.match(about.text, /<title>Splitter · a system as a black box<\/title>/);
  assert.match(spec.text, /<title>Splitter · specification<\/title>/);
  // Each page asks what is beside it: nothing of either names the root of the site.
  assert.deepEqual([...app.text.matchAll(/(?:src|href)="(\/[^"]*)"/g), ...about.text.matchAll(/(?:src|href)="(\/[^"]*)"/g)].map((match) => match[1]), []);
  assert.equal((await ask('GET', '/app/ui/app.js')).status, 200);
});

test('the splitter of /app/ tells its page where its specification is read, and one that is alone says there is none', async () => {
  assert.deepEqual((await visitor()('GET', '/app/ui/links.json')).json(), { specification: '../spec/' });
  const alone = await splitter();
  try {
    assert.deepEqual((await visitor(() => alone.origin)('GET', '/ui/links.json')).json(), { specification: null });
  } finally {
    await alone.close();
  }
});

test('every case of the suite is run from /spec/, told as it is run, against a splitter of its own: it finds its fault there, and what was done in the app is as it was', async () => {
  const ask = visitor();
  assert.equal((await ask('POST', '/app/login', { name: 'ann', password: 'ann-s3cret' })).status, 200);
  assert.equal((await ask('POST', '/app/api/expenses', { label: 'Tickets', amount: 3000, sharedBy: ['ann', 'bob', 'cy'] })).status, 201);
  const mine = (await ask('GET', '/app/api/expenses')).text;

  const health = (await ask('GET', '/spec/api/health')).json();
  assert.deepEqual([health.name, health.protected, health.modes, new URL(health.target).port === new URL(running.origin).port], ['Splitter', false, ['fast', 'complete'], false]);
  const run = await ask('POST', '/spec/api/runs', {});
  assert.deepEqual([run.status, run.type], [200, 'application/x-ndjson; charset=utf-8']);
  const messages = linesOf(run.text);
  assert.deepEqual([messages[0]!.is, messages[0]!.cases, messages.length], ['started', 24, 50]);
  assert.deepEqual(messages.filter((one) => one.is === 'ran' && one.result !== 'passed').map((one) => [one.ref, one.failed[0].says]), [['case-AddExpense-examples-2', 'ReqPost "the balances still sum to zero" does not hold after the call']]);
  const ended = messages.at(-1)!;
  assert.deepEqual([ended.is, ended.passed, ended.failed, ended.errors, ended.stopped, typeof ended.report], ['ended', 23, 1, 0, false, 'string']);
  // The pages of the explorer tell that run from then on.
  assert.match((await ask('GET', '/spec/')).text, /<div class="tile " data-tile="ran"><b>24<\/b><span>cases run<\/span><\/div>/);
  // One module, one operation and one case alone are asked the same way, and what a case told is kept to be asked for.
  assert.deepEqual(linesOf((await ask('POST', '/spec/api/runs', { module: 'module-members' })).text).at(-1)!.passed, 6);
  assert.deepEqual(linesOf((await ask('POST', '/spec/api/runs', { operation: 'op-AddExpense' })).text).at(-1)!.failed, 1);
  const kept = (await ask('GET', '/spec/api/ran?case=case-AddExpense-examples-2')).json();
  assert.deepEqual([kept.result, kept.request.method, kept.answer.status, kept.log.some((line: string) => line.includes('the balances still sum to zero'))], ['failed', 'POST', 201, true]);
  assert.equal((await ask('POST', '/spec/api/run', { case: 'case-SettleUp-examples-1' })).json().result, 'passed');

  // Twenty-four cases were run, each from a seed: the app was put in none of them.
  assert.equal((await ask('GET', '/app/api/expenses')).text, mine);
  assert.deepEqual((await ask('GET', '/app/api/me')).json(), { name: 'ann' });
});

test('the API of the explorer answers its own site, through the address of the example as at its own: a page of another site runs nothing', async () => {
  const ask = visitor();
  assert.equal((await ask('POST', '/spec/api/runs', {}, { origin: 'http://evil.example' })).status, 403);
  assert.equal((await ask('POST', '/spec/api/runs', {}, { origin: running.origin })).status, 200);
  assert.equal((await ask('GET', '/spec/api/health', undefined, { origin: 'http://evil.example' })).status, 403);
});

test('started so, the cases are run against a splitter that has no fault, and every one passes', async () => {
  // One example at a time in a process: how the suite meets its system is told by the environment, which is one.
  await running.close();
  running = await training(0, { faulty: false });
  const ended = linesOf((await visitor()('POST', '/spec/api/runs', {})).text).at(-1)!;
  assert.deepEqual([ended.passed, ended.failed, ended.errors], [24, 0, 0]);
});
