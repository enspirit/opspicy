// The page of the example, as a member has it: in a Chrome, on the splitter started in this
// process, at its front door. What a member does on the left is an operation of the middle, held back
// while the state is against it, and written on the right as a transition, or as a refusal.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { splitter } from '../../example/splitter.ts';
import { launch } from './browser.ts';

let browser: Browser;
let running: Awaited<ReturnType<typeof splitter>>;
const contexts: BrowserContext[] = [];

before(async () => {
  // The splitter of these tests has its fault, so that a call the rules are against in its state is one of them; one test starts another, without.
  [browser, running] = [await launch(), await splitter(0, { faulty: true })];
});
after(async () => {
  for (const context of contexts) await context.close();
  await browser?.close();
  await running?.close();
});

interface Member {
  page: Page;
  /** What went wrong in the page. A call that is refused is no error of the page: the browser says it in the console, and it is left out. */
  errors: string[];
  signIn(name: string): Promise<void>;
  /** What an element says to who reads it, on one line. */
  said(selector: string): Promise<string>;
  /** The transitions, the last one first, each on one line. */
  transitions(): Promise<string[]>;
  /** Fills the form of an operation, asks it, and waits for the transition to be written. */
  ask(operation: string, fields: Record<string, string>): Promise<void>;
}

/** Somebody at the page, the splitter back in its seed, in a browser that knows nobody. */
async function member(options: { width?: number; colorScheme?: 'light' | 'dark'; as?: 'user' } = {}): Promise<Member> {
  await fetch(`${running.origin}/seed`, { method: 'POST' });
  const context = await browser.newContext({ viewport: { width: options.width ?? 1360, height: 900 }, colorScheme: options.colorScheme ?? 'light' });
  contexts.push(context);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && !message.text().startsWith('Failed to load resource') && errors.push(`console: ${message.text()}`));
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  // The page opens as a user has it: the tests of the whole of it turn it to the analyst.
  await page.goto(`${running.origin}/${options.as === 'user' ? '' : '#analyst'}`);
  await page.waitForSelector('html.ready');
  const line = (text: string | null): string => (text ?? '').replace(/\s+/g, ' ').trim();
  const transitions = (): Promise<string[]> => page.locator('#log > li:not(.empty)').evaluateAll((all) => all.map((one) => (one as HTMLElement).innerText.replace(/\s+/g, ' ').trim()));
  /** Waits for one more transition than there were, after what is done. */
  const then = async (done: () => Promise<void>): Promise<void> => {
    const were = (await transitions()).length;
    await done();
    await page.waitForFunction((count) => document.querySelectorAll('#log > li:not(.empty)').length > count, were);
  };
  return {
    page,
    errors,
    transitions,
    said: async (selector) => line(await page.locator(selector).first().innerText()),
    signIn: (name) =>
      then(async () => {
        await page.click(`[data-fill="${name}"]`);
        await page.click('[data-do="SignIn"]');
      }),
    ask: (operation, fields) =>
      then(async () => {
        for (const [field, value] of Object.entries(fields)) await page.fill(`[data-form="${operation}"] [data-field="${field}"]`, value);
        await page.click(`[data-form="${operation}"] [data-do="${operation}"]`);
      }),
  };
}

/** Each operation, and in a word whether it may be asked now. */
const standing = (page: Page): Promise<string[]> => page.locator('.operation').evaluateAll((all) => all.map((one) => `${one.querySelector('code')?.textContent}: ${one.querySelector('.pill')?.textContent}`));

test('a visitor has a form to sign in and nothing else: the state is not told, and no other operation may be asked', async () => {
  const { page, said, errors } = await member();
  assert.deepEqual(await page.locator('#app [data-verb]').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.verb)), ['SignIn']);
  assert.deepEqual(await standing(page), ['SignIn: possible', 'AddExpense: not now', 'RemoveExpense: not now', 'SettleUp: not now', 'ListBalances: not now', 'SignOut: not now']);
  assert.match(await said('#state'), /expenses not told to a visitor: 401 auth\.signedOut/);
  assert.equal(await said('#log'), 'Nothing asked yet.');
  assert.deepEqual(errors, []);
});

test('a password that is not theirs is refused, and written as a call that left the state where it was', async () => {
  const { page, transitions, said } = await member();
  await page.fill('[data-field="name"]', 'bob');
  await page.fill('[data-field="password"]', 'guess');
  await page.click('[data-do="SignIn"]');
  await page.waitForSelector('#log > li.refused');
  assert.deepEqual(await transitions(), ['S0 ⟲ SignIn by a visitor 401 auth.wrong { name: "bob", password: "•••" } Refused, by what only the splitter decides: ReqPre “the password is theirs”. The state is as it was.']);
  assert.deepEqual([await said('#at'), await said('.said')], ['S0', '✗ SignIn: refused, 401 auth.wrong']);
});

test('signing in and signing out are operations as the others: transitions of the session, judged by the clauses of the suite', async () => {
  const { page, signIn, transitions, said } = await member();
  await signIn('bob');
  assert.equal((await transitions())[0], 'S0 → S1 SignIn by a visitor 200 { name: "bob", password: "•••" } bob is signed in');
  assert.match(await said('#state'), /^session \{ name: "bob" \} expenses /);
  // Who signed in is offered to sign out: it is that operation which opens, and its section of the app which is marked. And the other way round.
  const open = async (): Promise<string[]> => [await said('.operation.active code'), ...(await page.locator('#app .shown').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.verb ?? '')))];
  assert.deepEqual(await open(), ['SignOut', 'SignOut']);
  await page.click('[data-do="SignOut"]');
  await page.waitForFunction(() => document.querySelectorAll('#log > li').length === 2);
  assert.equal((await transitions())[0], 'S1 → S2 SignOut by bob 204 bob is signed out');
  assert.match(await said('#state'), /^session none: a visitor expenses not told to a visitor/);
  assert.deepEqual(await open(), ['SignIn', 'SignIn']);
  // A sign-in that is refused leaves its operation open: it is still the one to ask.
  await page.fill('[data-field="name"]', 'bob');
  await page.fill('[data-field="password"]', 'guess');
  await page.click('[data-do="SignIn"]');
  await page.waitForSelector('#log > li.refused');
  assert.deepEqual(await open(), ['SignIn', 'SignIn']);
  assert.deepEqual(await page.locator('[data-card="SignOut"] .clauses li').evaluateAll((all) => all.map((one) => `${one.className}: ${one.querySelector('.kind')?.textContent} ${one.querySelector('.says')?.textContent}`)), [
    'fails: DomPre the requester is signed in',
    'holds: DomPost the requester is not signed in',
  ]);
});

test('signed in, Bob has the app; a button is held back while a precondition of its operation fails, and says which', async () => {
  const { page, signIn, said, errors } = await member();
  await signIn('bob');
  assert.equal(await said('.who-bar'), 'Signed in as Bob SignOut Sign out');
  assert.equal(await said('.balances'), 'Ann is owed 54.00 Bob owes 24.00 Cy owes 30.00');
  assert.deepEqual(await standing(page), ['SignIn: not now', 'AddExpense: needs its input', 'RemoveExpense: possible for #2', 'SettleUp: needs its input', 'ListBalances: possible', 'SignOut: possible']);
  // Only who paid an expense takes it back: the groceries are Ann's.
  const takeBack = (id: number): string => `li[data-id="${id}"] [data-do="RemoveExpense"]`;
  assert.deepEqual([await page.isDisabled(takeBack(1)), await page.getAttribute(takeBack(1), 'title'), await page.isDisabled(takeBack(2))], [true, 'Not now: the requester paid it', false]);
  // Pointing at it opens its operation, decided of that expense.
  // The operation that is open stays so while the pointer passes over the app: a click on a section chooses its operation, and marks the section.
  const shown = (): Promise<string[]> => page.locator('#app .shown').evaluateAll((all) => all.map((one) => `${(one as HTMLElement).dataset.verb}${(one as HTMLElement).dataset.id ?? ''}`));
  await page.hover('li[data-id="1"]');
  await page.hover('[data-form="AddExpense"]');
  assert.deepEqual([await said('.operation.active code'), await shown()], ['SignOut', ['SignOut']]);
  // Even a click on the button that is held back: it goes through to the expense, whose operation says why.
  const held = (await page.locator(takeBack(1)).boundingBox())!;
  await page.mouse.click(held.x + held.width / 2, held.y + held.height / 2);
  assert.deepEqual([await said('.operation.active code'), await shown()], ['RemoveExpense', ['RemoveExpense', 'RemoveExpense1']]);
  assert.deepEqual(await page.locator('.operation.active .clauses').first().locator('li').evaluateAll((all) => all.map((one) => `${one.className}: ${one.querySelector('.says')?.textContent}`)), [
    'holds: it is an ExpenseId: the number of an expense',
    'holds: the expense is kept',
    'holds: the requester is signed in',
    'fails: the requester paid it',
  ]);
  // Another expense is chosen by its row, a form by entering it, and an operation of the middle marks its section of the app.
  await page.click('li[data-id="2"] .what');
  assert.deepEqual(await shown(), ['RemoveExpense', 'RemoveExpense2']);
  await page.focus('[data-form="SettleUp"] [data-field="amount"]');
  assert.deepEqual([await said('.operation.active code'), await shown()], ['SettleUp', ['SettleUp']]);
  await page.click('[data-open="AddExpense"]');
  assert.deepEqual([await said('.operation.active code'), await shown()], ['AddExpense', ['AddExpense']]);
  // Bob owes 24.00: no more is paid back, and the button is held back as the amount is typed. Nothing is written beside it: the specification says which clause fails.
  const failingOf = (operation: string): Promise<string[]> => page.locator(`[data-card="${operation}"] .clauses li.fails .says`).allTextContents();
  await page.fill('[data-form="SettleUp"] [data-field="amount"]', '24.01');
  assert.deepEqual([await page.isDisabled('[data-do="SettleUp"]'), await failingOf('SettleUp'), await said('[data-form="SettleUp"] .actions')], [true, ['the requester owes at least that much'], 'Settle up']);
  await page.fill('[data-form="SettleUp"] [data-field="amount"]', '24');
  assert.deepEqual([await page.isDisabled('[data-do="SettleUp"]'), await failingOf('SettleUp')], [false, []]);
  assert.deepEqual(errors, []);
});

test('a call is a transition, judged: a lunch that splits evenly leads to a state the rules allow, a dinner that does not leads to one they do not, and the app says nothing of it', async () => {
  const { page, signIn, ask, transitions, said, errors } = await member();
  await signIn('bob');
  await ask('AddExpense', { label: 'Lunch', amount: '45' });
  assert.equal((await transitions())[0], 'S1 → S2 AddExpense by bob 201 { label: "Lunch", amount: 4500, sharedBy: ["ann", "bob", "cy"] } + expense #3 Lunch 45.00 ann +54.00 → +39.00 bob −24.00 → +6.00 cy −30.00 → −45.00');
  assert.deepEqual([await said('#at'), await said('.always'), await page.locator('.always').getAttribute('class')], ['S2', '✓ Always: the balances sum to zero sum = 0.00', 'always holds']);

  await ask('AddExpense', { label: 'Dinner', amount: '100.00' });
  assert.match((await transitions())[0]!, /^S2 → S3 AddExpense by bob 201 .* ✗ ReqPost "the balances still sum to zero" does not hold after the call$/);
  assert.deepEqual([await page.locator('#log > li').first().getAttribute('class'), await page.locator('.always').getAttribute('class')], ['found', 'always fails']);
  assert.equal(await said('.always'), '✗ Always: the balances sum to zero The splitter is in a state the rules do not allow. sum = +0.01');
  // The app has nothing to say: it was answered 201, and every share is right to the cent.
  assert.equal(await said('.said'), '✓ AddExpense: done');
  assert.deepEqual(await page.locator('.operation.active .clauses').nth(1).locator('li.fails .says').allTextContents(), ['the balances still sum to zero']);
  assert.deepEqual(errors, []);
});

test('asked anyway, what the rules are against is refused by the splitter, and the state is as it was; the page is put back in the seed with it', async () => {
  const { page, signIn, transitions, said } = await member();
  await signIn('bob');
  await page.check('#anyway');
  assert.equal(await page.isDisabled('li[data-id="1"] [data-do="RemoveExpense"]'), false);
  await page.click('li[data-id="1"] [data-do="RemoveExpense"]');
  await page.waitForSelector('#log > li.refused');
  assert.equal((await transitions())[0], 'S1 ⟲ RemoveExpense by bob 403 expenses.notTheirs { id: 1 } Refused: ReqPre “the requester paid it” did not hold. The state is as it was.');
  // Somebody the group does not have is offered, to share an expense with.
  await page.check('[data-share="dan"]');
  await page.fill('[data-form="AddExpense"] [data-field="amount"]', '20');
  await page.click('[data-do="AddExpense"]');
  await page.waitForFunction(() => document.querySelectorAll('#log > li.refused').length === 2);
  assert.match((await transitions())[0]!, /^S1 ⟲ AddExpense by bob 400 expenses\.notInTheGroup .* Refused: ReqPre “it is shared among the group” did not hold\. The state is as it was\.$/);
  assert.equal(await said('#at'), 'S1');

  // Started over, what happened is forgotten, and nobody is signed in: the browser holds no cookie any more, and the form to sign in is as nobody had typed in it.
  await page.click('#seed');
  await page.waitForSelector('[data-form="SignIn"]');
  assert.deepEqual([await said('#at'), await said('#log'), await page.context().cookies(), await said('.operation.active code')], ['S0', 'Nothing asked yet.', [], 'SignIn']);
  assert.deepEqual([await page.inputValue('[data-field="name"]'), await page.inputValue('[data-field="password"]')], ['', '']);
});

test('what somebody did from elsewhere is a transition too, seen when the page next asks', async () => {
  const { page, signIn, transitions } = await member();
  await signIn('cy');
  const ann = await fetch(`${running.origin}/login`, { method: 'POST', body: JSON.stringify({ name: 'ann', password: 'ann-s3cret' }) });
  await fetch(`${running.origin}/api/expenses/1`, { method: 'DELETE', headers: { cookie: ann.headers.get('set-cookie')!.split(';')[0]! } });
  await page.click('[data-do="ListBalances"]');
  await page.waitForFunction(() => document.querySelectorAll('#log > li').length === 3);
  assert.deepEqual((await transitions()).slice(0, 2), ['S2 ⟲ ListBalances by cy 200', 'S1 → S2 somebody, from elsewhere − expense #1 Groceries 90.00 ann +54.00 → −6.00 bob −24.00 → +6.00 cy −30.00 → 0.00']);
});

test('a clause is read by its sentence: its formaldef is folded until the button of the page, or its key, asks for every one, and the choice is remembered', async () => {
  const { page, signIn, errors } = await member();
  await signIn('bob');
  await page.click('[data-open="SettleUp"]');
  const formaldefs = (): Promise<string[]> => page.locator('.operation.active .formal:visible').allTextContents();
  const pressed = (): Promise<string | null> => page.getAttribute('#formal', 'aria-pressed');
  assert.deepEqual([await formaldefs(), await pressed()], [[], 'false']);
  await page.click('#formal');
  assert.deepEqual([(await formaldefs()).slice(0, 2), await pressed()], [['owed(me) < 0', 'signedIn'], 'true']);
  // Typed in a form, the key is a letter of what is typed, and asks for nothing.
  await page.fill('[data-form="AddExpense"] [data-field="label"]', '');
  await page.keyboard.type('dd');
  assert.deepEqual([await page.inputValue('[data-form="AddExpense"] [data-field="label"]'), await pressed()], ['dd', 'true']);
  await page.locator('#col-state h2').first().click();
  await page.keyboard.press('d');
  assert.deepEqual([await formaldefs(), await pressed()], [[], 'false']);
  await page.keyboard.press('d');
  await page.reload();
  await page.waitForSelector('html.ready');
  assert.deepEqual([await pressed(), (await page.locator('.operation.active .formal:visible').count()) > 0], ['true', true]);
  // A user has no formaldef to ask for.
  await page.click('[data-mode-is="user"]');
  assert.equal(await page.locator('#formal:visible').count(), 0);
  await page.keyboard.press('d');
  assert.equal(await pressed(), 'true');
  assert.deepEqual(errors, []);
});

test('what says no does not turn red at once: it waits, then turns smoothly, and what has turned stays so when the page is written again', async () => {
  const { page, signIn, ask, errors } = await member();
  await signIn('bob');
  await page.click('[data-form="SettleUp"] h3');
  const RED = 'rgb(194, 57, 30)';
  const colourOf = (selector: string): Promise<string> => page.locator(selector).first().evaluate((one) => getComputedStyle(one).color);
  const debt = '[data-card="SettleUp"] .clauses li:has-text("the requester has a debt")';
  assert.equal(await page.locator(debt).getAttribute('class'), 'holds');
  // Bob pays Ann back all of it: the form is empty again, and Bob has no debt any more. What says so is turning, and is not red yet.
  const asked = Date.now();
  await ask('SettleUp', { amount: '24' });
  assert.equal(await page.locator(debt).getAttribute('class'), 'fails');
  assert.deepEqual([await page.locator(debt).getAttribute('data-late'), await page.locator('[data-card="SettleUp"] .pill').getAttribute('data-late')], ['', '']);
  // A page written again in the meantime starts nothing over: the turn goes on, and ends red no sooner than it takes.
  await page.fill('[data-form="SettleUp"] [data-field="amount"]', '5');
  const failing = `${debt.split(':has-text')[0]}.fails`;
  const turnedRed = (selector: string): Promise<unknown> => page.waitForFunction(([one, red]) => getComputedStyle(document.querySelector(one!)!).color === red, [selector, RED]);
  await turnedRed(`${failing} .says`);
  assert.ok(Date.now() - asked >= 1500, `it turned after ${Date.now() - asked} ms`);
  // Each thing turns by itself, and none is left behind: the mark of the clause too.
  await turnedRed(`${failing} .mark`);
  // Once it has turned, which is a moment after it is seen red, it is red as it stands: written again, it does not turn anew.
  await page.locator(`${failing} .says`).first().evaluate((one) => Promise.all(one.getAnimations().map((turn) => turn.finished)));
  await page.fill('[data-form="SettleUp"] [data-field="amount"]', '6');
  assert.deepEqual([await colourOf(`${debt} .says`), await page.locator(debt).getAttribute('data-late')], [RED, null]);
  // What said no when the page opened is so, and turns nothing: opened again, it is red at once.
  await page.reload();
  await page.waitForSelector('html.ready');
  await page.click('[data-form="SettleUp"] h3');
  assert.deepEqual([await colourOf(`${debt} .says`), await page.locator('[data-late]').count()], [RED, 0]);
  assert.deepEqual(errors, []);
});

test('no field of the page is one a password manager fills in or saves: each says so, to a visitor and to a member, whoever looks at the page', async () => {
  const { page, signIn } = await member();
  /** The fields that do not say it, by what they are. */
  const loud = (): Promise<string[]> =>
    page.locator('input, select, textarea').evaluateAll((all) =>
      all
        .filter((one) => !(one.getAttribute('autocomplete') === 'off' && one.hasAttribute('data-1p-ignore') && one.getAttribute('data-lpignore') === 'true' && one.hasAttribute('data-bwignore') && one.getAttribute('data-form-type') === 'other'))
        .map((one) => one.outerHTML.slice(0, 60)),
    );
  const fields = (): Promise<number> => page.locator('input, select, textarea').count();
  // A visitor: the name, the password, and the switch of the page.
  assert.deepEqual([await loud(), await fields()], [[], 3]);
  await signIn('bob');
  await page.check('#anyway');
  // A member: two forms, with who shares an expense, somebody the group does not have among them.
  assert.deepEqual([await loud(), await fields()], [[], 9]);
  await page.click('[data-mode-is="user"]');
  assert.deepEqual(await loud(), []);
});

test('what was asked is read two ways, a tab each: as transitions of the state, and as data exchanges, each call with what it was sent and what it answered', async () => {
  const { page, signIn, ask, said, errors } = await member();
  const tabs = (): Promise<string[]> => page.locator('[role="tab"]').evaluateAll((all) => all.map((one) => `${one.textContent}: ${one.getAttribute('aria-selected')}`));
  const panels = (): Promise<string[]> => page.locator('[role="tabpanel"]:visible').evaluateAll((all) => all.map((one) => one.id));
  assert.deepEqual([await tabs(), await panels(), await said('#tab-says')], [['The transitions: true', 'The data exchanges: false'], ['log'], 'What was asked, and where it led.']);
  await page.click('#tab-exchanges');
  assert.deepEqual([await tabs(), await panels(), await said('#exchanges')], [['The transitions: false', 'The data exchanges: true'], ['exchanges'], 'Nothing asked yet.']);
  assert.equal(await said('#tab-says'), 'What went over the wire: each call to the splitter, what it was sent and what it answered.');

  // A sign-in that is refused, one that is not, an expense added and one taken back: the tab stays the one chosen.
  await page.fill('[data-field="name"]', 'bob');
  await page.fill('[data-field="password"]', 'guess');
  await page.click('[data-do="SignIn"]');
  await page.waitForSelector('#exchanges > li.refused');
  await signIn('bob');
  await ask('AddExpense', { label: 'Lunch', amount: '45' });
  await page.click('li[data-id="3"] [data-do="RemoveExpense"]');
  await page.waitForFunction(() => document.querySelectorAll('#exchanges > li').length === 4);
  const exchanges = await page.locator('#exchanges > li').evaluateAll((all) => all.map((one) => `${one.className} | ${(one as HTMLElement).innerText.replace(/\s+/g, ' ').trim()}`));
  assert.deepEqual(exchanges, [
    'accepted | DELETE /api/expenses/3 RemoveExpense, by bob 204 in nothing out nothing',
    'accepted | POST /api/expenses AddExpense, by bob 201 in { "label": "Lunch", "amount": 4500, "sharedBy": ["ann", "bob", "cy"] } out { "id": 3, "label": "Lunch", "amount": 4500, "paidBy": "bob", "sharedBy": ["ann", "bob", "cy"] }',
    'accepted | POST /login SignIn, by a visitor 200 in { "name": "bob", "password": "•••" } out { "name": "bob" }',
    'refused | POST /login SignIn, by a visitor 401 in { "name": "bob", "password": "•••" } out { "code": "auth.wrong" }',
  ]);
  // What was sent is as it was sent: JSON, a line for each member.
  assert.equal(await page.locator('#exchanges > li').nth(2).locator('pre').first().textContent(), '{\n  "name": "bob",\n  "password": "•••"\n}');
  assert.deepEqual(await panels(), ['exchanges']);
  // The same calls, read the other way; and started over, neither tells anything any more.
  await page.click('#tab-transitions');
  assert.deepEqual([await panels(), await page.locator('#log > li').count()], [['log'], 4]);
  await page.click('#seed');
  await page.waitForSelector('[data-form="SignIn"]');
  await page.click('#tab-exchanges');
  assert.equal(await said('#exchanges'), 'Nothing asked yet.');
  assert.deepEqual(errors, []);
});

test('what the page shows is explained on a page of its own: a schema of the black box, its state, the observation of it and an operation, then each notion, an operation by its definition and by an example, and the way back to the app, which kept what was asked', async () => {
  const { page, signIn, said, errors } = await member();
  assert.deepEqual(await page.locator('.col > header h2').evaluateAll((all) => all.map((one) => (one.firstChild?.textContent ?? '').trim())), ['The app', 'The specification', 'The state']);
  assert.equal(await said('#col-operations > header p'), 'Its operations: each verb of the app is one. What each demands before, and promises after.');
  assert.deepEqual(await page.locator('[role="tab"]').allTextContents(), ['The transitions', 'The data exchanges']);
  await signIn('bob');
  await page.click('#tab-exchanges');
  assert.equal(await said('#about'), '? The concepts');
  await page.click('#about');
  await page.waitForSelector('html.ready');
  assert.deepEqual([new URL(page.url()).pathname, await page.title(), await said('h1')], ['/about', 'Splitter · a system as a black box', 'A system, as a black box']);
  // A verb is how the app is spoken of, an operation what the specification says: it is said once, before anything else.
  assert.match(await said('.term'), /^To who has the app in hand, what can be done is a verb: .* each is an operation: SignIn, AddExpense, RemoveExpense\. It is the same thing, and operation is its name from here on\.$/);
  // The schema: the box, its state, what observes it, and an operation with its conditions and its guarantees.
  const drawn = await page.locator('.schema svg text').allTextContents();
  for (const word of ['① THE SPLITTER', 'a black box: nothing of its inside is known', '② THE STATE', 'session', 'expenses', 'balances', 'the balances sum to zero', '③ an observation of the state', '④ an operation, with its input', 'conditions to call it', 'guarantees on the result', '↑ ITS FRONT DOOR: THE API', 'each button, a verb']) assert.ok(drawn.includes(word), word);
  assert.match((await page.locator('.schema svg title').textContent()) ?? '', /^A member asks for an operation at the front door of the splitter, a black box, /);
  assert.deepEqual(await page.locator('.notions h3').allTextContents(), ['1A black box', '2Its state', '3Observation', '4Operations']);
  // An operation, as the specification writes one: by its definition first, then by an example, which is of the page and in the words of the suite.
  const tabs = (): Promise<string[]> => page.locator('[role="tab"]').evaluateAll((all) => all.map((one) => `${one.textContent}: ${one.getAttribute('aria-selected')}`));
  const panels = (): Promise<string[]> => page.locator('[role="tabpanel"]:visible').evaluateAll((all) => all.map((one) => one.id));
  assert.deepEqual([await tabs(), await panels()], [['Definition: true', 'Example: AddExpense: false'], ['definition']]);
  assert.deepEqual(await page.locator('#definition li code').allTextContents(), ['Input', 'DomPre', 'ReqPre', 'DomPost', 'ReqPost']);
  assert.equal(await said('#definition .operation'), 'Operation A name, and what it is for. Who performs it: an agent. Where it is called: a method and a route of the front door. What it is given, and what it answers: a type each.');
  await page.click('#tab-example');
  assert.deepEqual([await tabs(), await panels()], [['Definition: false', 'Example: AddExpense: true'], ['example']]);
  assert.equal(await said('#example .before'), 'Conditions to call it Input it is an ExpenseGiven: a label, an amount above zero, who shares it DomPre the expense is not kept yet ReqPre the requester is signed in ReqPre it is shared among the group');
  assert.equal(await said('#example .operation'), 'AddExpense A member pays for some of the group, who then owe them a share each. Performed by a Member. Called at POST /api/expenses. Given an ExpenseGiven, it answers an Expense.');
  assert.equal(await said('#example .after'), 'Guarantees on the result DomPost the expense is kept ReqPost it is as given, paid by the requester ReqPost the balances still sum to zero ReqPost each who shares it, the payer aside, owes their share more, to the cent');
  // No operation is listed but the one of the example: the page of the splitter has them all.
  assert.doesNotMatch(await said('body'), /SettleUp|ListBalances/);
  assert.deepEqual(await page.locator('.where h3').allTextContents(), ['The app', 'The specification', 'The state', 'The transitions, the data exchanges']);
  // Two ways lead to the app, as a user and as an analyst; back there, what was asked is as it was left, and so is the tab that was read.
  assert.deepEqual(await page.locator('.cta a').evaluateAll((all) => all.map((one) => `${one.getAttribute('href')} ${(one.firstChild?.textContent ?? '').trim()}`)), ['./ Towards the app, as a user →', './#analyst Towards the app, as an analyst →']);
  assert.deepEqual(await page.locator('.to a').evaluateAll((all) => all.map((one) => `${one.getAttribute('href')} ${one.textContent}`)), ['./ as a user', './#analyst as an analyst']);
  await page.click('.cta a[href="./#analyst"]');
  await page.waitForSelector('html.ready');
  assert.deepEqual([await said('#at'), await page.locator('#exchanges > li').count(), await page.locator('[role="tabpanel"]:visible').evaluateAll((all) => all.map((one) => one.id)), await said('.who-bar')], ['S1', 1, ['exchanges'], 'Signed in as Bob SignOut Sign out']);
  assert.deepEqual(errors, []);
});

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1280, 760, 390]) {
    test(`the page that explains never scrolls sideways at ${width} pixels, in ${colorScheme}: where the schema is wider than the screen, it scrolls in its frame`, async () => {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme });
      contexts.push(context);
      const about = await context.newPage();
      await about.goto(`${running.origin}/about`);
      await about.waitForSelector('html.ready');
      const sideways = await about.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const [frame, schema] = await about.locator('.schema').evaluate((one) => [one.clientWidth, one.scrollWidth]);
      assert.deepEqual([sideways, schema! > frame!], [0, width < 900]);
    });
  }
}

test('started without its fault, the splitter leads a dinner that does not split evenly to a state the rules allow: every promise holds, and the rule of the state too', async () => {
  const started = await splitter();
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  contexts.push(context);
  try {
    const page = await context.newPage();
    await page.goto(`${started.origin}/#analyst`);
    await page.waitForSelector('html.ready');
    await page.click('[data-fill="ann"]');
    await page.click('[data-do="SignIn"]');
    await page.waitForSelector('[data-form="AddExpense"]');
    await page.fill('[data-form="AddExpense"] [data-field="label"]', 'Dinner');
    await page.fill('[data-form="AddExpense"] [data-field="amount"]', '100');
    await page.click('[data-do="AddExpense"]');
    await page.waitForFunction(() => document.querySelectorAll('#log > li').length === 2);
    const read = async (selector: string): Promise<string> => (await page.locator(selector).first().innerText()).replace(/\s+/g, ' ').trim();
    assert.equal(await read('#log > li'), 'S1 → S2 AddExpense by ann 201 { label: "Dinner", amount: 10000, sharedBy: ["ann", "bob", "cy"] } + expense #1 Dinner 100.00 ann 0.00 → +66.66 bob 0.00 → −33.33 cy 0.00 → −33.33');
    assert.deepEqual([await page.locator('#log > li').first().getAttribute('class'), await page.locator('.always').getAttribute('class'), await read('.always')], ['accepted', 'always holds', '✓ Always: the balances sum to zero sum = 0.00']);
  } finally {
    await started.close();
  }
});

test('a splitter that was just started shows a group that spent nothing, everybody square; started over, it is there again, whatever was done, and nobody is signed in', async () => {
  const started = await splitter();
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  contexts.push(context);
  try {
    const page = await context.newPage();
    await page.goto(started.origin);
    await page.waitForSelector('html.ready');
    await page.click('[data-fill="ann"]');
    await page.click('[data-do="SignIn"]');
    await page.waitForSelector('.balances');
    const read = async (selector: string): Promise<string> => (await page.locator(selector).first().innerText()).replace(/\s+/g, ' ').trim();
    const empty =['Ann is square 0.00 Bob is square 0.00 Cy is square 0.00', 'Expenses Nothing was spent.'];
    assert.deepEqual([await read('.balances'), await read('[data-verb="RemoveExpense"]')], empty);
    await page.fill('[data-form="AddExpense"] [data-field="label"]', 'Tickets');
    await page.fill('[data-form="AddExpense"] [data-field="amount"]', '30');
    await page.click('[data-do="AddExpense"]');
    await page.waitForSelector('li[data-id="1"]');
    assert.equal(await read('.balances'), 'Ann is owed 20.00 Bob owes 10.00 Cy owes 10.00');
    // Started over, nobody is signed in, and whoever signs in next finds the group as it started.
    await page.click('#seed');
    await page.waitForSelector('[data-form="SignIn"]');
    assert.deepEqual([await context.cookies(), await page.locator('.balances').count()], [[], 0]);
    await page.click('[data-fill="bob"]');
    await page.click('[data-do="SignIn"]');
    await page.waitForSelector('.balances');
    assert.deepEqual([await read('.balances'), await read('[data-verb="RemoveExpense"]'), await read('.who-bar')], [...empty, 'Signed in as Bob Sign out']);
  } finally {
    await started.close();
  }
});

test('a user has the app alone, answered as an app answers; what they did is judged all the same, and is there when the page is turned to the analyst', async () => {
  const { page, signIn, ask, transitions, said, errors } = await member({ as: 'user' });
  const shown = (): Promise<string[]> => page.locator('#col-app, #col-operations, #col-state, #about, #anyway, #seed').evaluateAll((all) => all.filter((one) => (one as HTMLElement).offsetParent !== null).map((one) => one.id || one.className));
  assert.deepEqual(await shown(), ['about', 'seed', 'col-app']);
  // A user has the page that explains too, and its way back to the app as a user has it.
  await page.click('#about');
  await page.waitForSelector('html.ready');
  assert.equal(new URL(page.url()).pathname, '/about');
  await page.click('.cta a[href="./"]');
  await page.waitForSelector('html.ready');
  assert.deepEqual(await shown(), ['about', 'seed', 'col-app']);
  await page.fill('[data-field="name"]', 'bob');
  await page.fill('[data-field="password"]', 'guess');
  await page.click('[data-do="SignIn"]');
  await page.waitForSelector('.said.no');
  assert.equal(await said('.said'), 'This name and this password do not go together.');
  await signIn('bob');
  // No operation is named. A button is still held back by its operation, and nothing is written beside it: where the pointer rests on it,
  // it says why in an app's words, and nothing of a form that is not filled in.
  const takeBack = 'li[data-id="1"] [data-do="RemoveExpense"]';
  assert.deepEqual([await page.locator('.operation-tag:visible').count(), await page.isDisabled(takeBack), await page.getAttribute(takeBack, 'title')], [0, true, 'Only who paid an expense takes it back.']);
  assert.deepEqual([await page.isDisabled('[data-do="AddExpense"]'), await page.getAttribute('[data-do="AddExpense"]', 'title'), await said('[data-form="AddExpense"] .actions')], [true, '', 'Add expense']);
  await page.fill('[data-form="SettleUp"] [data-field="amount"]', '30');
  assert.deepEqual([await page.getAttribute('[data-do="SettleUp"]', 'title'), await said('[data-form="SettleUp"] .actions')], ['This is more than you owe.', 'Settle up']);
  await ask('AddExpense', { label: 'Dinner', amount: '100' });
  assert.equal(await said('.said'), 'The expense is added.');

  await page.click('[data-mode-is="analyst"]');
  assert.deepEqual([await shown(), new URL(page.url()).hash], [['anyway', 'about', 'seed', 'col-app', 'col-operations', 'col-state'], '#analyst']);
  assert.deepEqual((await transitions()).map((line) => line.split(' by ')[0]), ['S1 → S2 AddExpense', 'S0 → S1 SignIn', 'S0 ⟲ SignIn']);
  assert.equal(await page.locator('#log > li').first().getAttribute('class'), 'found');
  // Turned back to the user, the page asks nothing against the rules any more.
  await page.check('#anyway');
  await page.click('[data-mode-is="user"]');
  assert.deepEqual([await shown(), await page.isChecked('#anyway'), await page.isDisabled('li[data-id="1"] [data-do="RemoveExpense"]')], [['about', 'seed', 'col-app'], false, true]);
  assert.deepEqual(errors, []);
});

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1360, 900, 390]) {
    test(`the page never scrolls sideways at ${width} pixels, in ${colorScheme}, for a visitor, for a member with an operation open, and for a user`, async () => {
      const { page, signIn, ask, errors } = await member({ width, colorScheme });
      const sideways = (): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const visitor = await sideways();
      await signIn('ann');
      await ask('AddExpense', { label: 'A dinner whose name is as long as the evening was, and longer', amount: '100' });
      const analyst = await sideways();
      await page.click('[data-mode-is="user"]');
      assert.deepEqual([visitor, analyst, await sideways()], [0, 0, 0]);
      assert.deepEqual(errors, []);
    });
  }
}
