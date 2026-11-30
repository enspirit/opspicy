// What the page of the splitter does. It keeps nothing of its own but what a member is typing:
// the state is the splitter's, observed through its front door before and after every call, as a
// run of the suite observes it. A call is one operation (operations.js), asked with what the form holds;
// what it demanded and what it promised are decided on the two states, and the call is written
// down as a transition.
//
// A verb is how the app is spoken of, what a member can do: add an expense. An operation is what
// the specification says of it, and what the splitter runs: AddExpense. A section of the app is
// marked by its verb, `data-verb`, which is the name of its operation; everything else here speaks
// of operations.
//
// The page has two modes, and its address says which. A user has the app alone, and is answered
// as an app answers: it is how the page opens. An analyst, at `#analyst`, has the operations, the state
// and the transitions beside it. A call is judged and written down in both.
//
// A button is held back while a precondition of its operation fails: the specification says which. "Ask anyway"
// lets it go: the page then asks what the rules are against, and it is the splitter that refuses.
import { GROUP, OPERATIONS, operationNamed, demands, postOf, possible, judged, same, changes, money, signed, centsOf, sumOf, expenseLine } from './operations.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Any value, as text of the page. */
const esc = (value) => String(value).replace(/[&<>"']/g, (character) => ENTITIES[character]);
const cap = (name) => name.charAt(0).toUpperCase() + name.slice(1);

/** What a visitor is told: nothing. */
const NOTHING = { session: null, expenses: null, balances: null };
/** Somebody the group does not have, offered when the page asks anyway. */
const OUTSIDER = 'dan';

/** The state as it was last observed, and its number: one more each time it is seen to differ. */
let state = NOTHING;
/** Who is signed in here, by name. */
const me = () => state.session?.name ?? null;
let at = 0;
/** The calls made, the last one first; and which of the two ways they are read is shown: as transitions, or as exchanges. */
let log = [];
let tab = 'transitions';
const TABS = {
  transitions: 'What was asked, and where it led.',
  exchanges: 'What went over the wire: each call to the splitter, what it was sent and what it answered.',
};
/** Who looks at the page: a `user`, who has the app alone, or an `analyst`, who has the whole of it. */
let mode = location.hash === '#analyst' ? 'analyst' : 'user';
/** Whether the page asks what the rules are against. An analyst's to say. */
let anyway = false;
/** The operation whose clauses are open, and the answer to the last call. */
let active = 'SignIn';
let said = null;
let busy = false;
/** What is typed and not asked yet, by operation; of an expense to take back, the one chosen. */
const blank = () => ({ SignIn: { name: '', password: '' }, AddExpense: { label: '', amount: '', sharedBy: [...GROUP] }, SettleUp: { to: '', amount: '' }, RemoveExpense: null });
const draft = blank();

/**
 * What was asked is kept for as long as the tab of the browser is: the page that explains is one
 * click away, and who comes back from it finds the transitions as they were. A browser that keeps
 * nothing forgets them, and that is all.
 */
const KEPT = 'splitter.asked';
function keep() {
  try {
    sessionStorage.setItem(KEPT, JSON.stringify({ state, at, log, tab }));
  } catch {
    // Nothing is kept.
  }
}
function kept() {
  try {
    return JSON.parse(sessionStorage.getItem(KEPT) ?? 'null');
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------- the wire

/**
 * Asks the splitter, at one of its routes. A route is said as the specification says it, from the
 * front door: `/api/expenses`. It is asked beside the page, so that a splitter served under a path
 * of a larger site (`/app/`) is asked there, and not whatever is at the root.
 */
async function ask(method, path, body) {
  const response = await fetch(path.replace(/^\//, ''), { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

/** The state, as the splitter tells it to who is signed in here. */
async function observed() {
  const session = await ask('GET', '/api/me');
  if (session.status !== 200) return NOTHING;
  const [expenses, balances] = await Promise.all([ask('GET', '/api/expenses'), ask('GET', '/api/balances')]);
  return { session: session.body, expenses: expenses.body, balances: balances.body };
}

// ---------------------------------------------------------------------------------- the calls

/** What an operation would be asked with now: what its form holds; of an expense to take back, the one named or pointed at. */
function inputOf(name, id) {
  if (name === 'SignIn') return { name: draft.SignIn.name.trim(), password: draft.SignIn.password };
  if (name === 'AddExpense') return { label: draft.AddExpense.label.trim(), amount: centsOf(draft.AddExpense.amount) ?? 0, sharedBy: [...draft.AddExpense.sharedBy] };
  if (name === 'SettleUp') return { to: draft.SettleUp.to, amount: centsOf(draft.SettleUp.amount) ?? 0 };
  if (name === 'RemoveExpense') return (id ?? draft.RemoveExpense) == null ? null : { id: id ?? draft.RemoveExpense };
  return {};
}

/** The clauses a call would fail, were it asked now. */
const failing = (name, id) => demands(operationNamed(name), { me: me(), input: inputOf(name, id), before: state }).filter((clause) => clause.verdict === 'fails');

/** The state was seen: when it is not as the page had it, somebody moved it from elsewhere, and that is a transition too. */
function seen(found) {
  if (same(found, state)) return;
  log.unshift({ elsewhere: true, from: at, to: at + 1, changes: changes(state, found), findings: [] });
  at += 1;
  state = found;
}

/** Asks an operation: the state is observed, the call is made once, the state is observed again, and the call is judged on the two. */
async function perform(name, id) {
  const operation = operationNamed(name);
  const input = inputOf(name, id);
  if (busy || input == null || (!anyway && !possible(operation, { me: me(), input, before: state }))) return;
  busy = true;
  try {
    seen(await observed());
    const before = state;
    const { method, path, body } = operation.request(input);
    const answer = await ask(method, path, body);
    const after = await observed();
    const call = judged(operation, { me: before.session?.name ?? null, input, before, after, status: answer.status, output: answer.body });
    log.unshift({ ...call, from: at, to: call.unchanged ? at : at + 1, exchange: { method, path, sent: body, answered: answer.body } });
    if (!call.unchanged) at += 1;
    state = after;
    // The operation that was asked stays open, but for who signs in or out: what the app then offers is the other one, and it is that one which opens.
    active = call.accepted && name === 'SignIn' ? 'SignOut' : call.accepted && name === 'SignOut' ? 'SignIn' : name;
    said = call;
    if (call.accepted && name === 'AddExpense') Object.assign(draft.AddExpense, { label: '', amount: '' });
    if (call.accepted && name === 'SettleUp') draft.SettleUp.amount = '';
    if (call.accepted && name === 'SignIn') draft.SignIn.password = '';
    if (name === 'RemoveExpense') draft.RemoveExpense = null;
  } finally {
    busy = false;
  }
  render();
}

/**
 * Puts the splitter back where it starts, a group that spent nothing, and the page with it:
 * nobody is signed in any more, the cookie this browser was given being taken back, and what
 * happened or was typed before is forgotten.
 */
async function startOver() {
  await ask('POST', '/seed?id=test/empty');
  if (me() != null) await ask('POST', '/logout');
  state = await observed();
  Object.assign(draft, blank());
  [at, log, said, active] = [0, [], null, 'SignIn'];
  render();
}

// ---------------------------------------------------------------------------------- the app

/**
 * What every field says of itself: it is not one a password manager fills in or saves. The page is
 * shown, with the passwords of an example, and nothing is to come up over a field while it is.
 * Each manager reads a word of its own, and the browser reads `autocomplete`.
 */
const QUIET = 'autocomplete="off" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"';

const tag = (name) => `<code class="operation-tag">${name}</code>`;
const balanceOf = (who) => state.balances.find((one) => one.who === who)?.balance ?? 0;

function signInHtml() {
  const { name, password } = draft.SignIn;
  return `<form class="card" data-verb="SignIn" data-form="SignIn">
    <div class="card-head"><h3>Sign in</h3>${tag('SignIn')}</div>
    <label class="field"><span>Name</span><input type="text" data-field="name" value="${esc(name)}" autocapitalize="none" ${QUIET}></label>
    <label class="field"><span>Password</span><input type="password" data-field="password" value="${esc(password)}" ${QUIET}></label>
    <div class="actions"><button class="go" data-do="SignIn">Sign in</button></div>
    <div class="fill">The group of the example: ${GROUP.map((who) => `<button type="button" class="sm" data-fill="${who}">${cap(who)}</button>`).join('')}</div>
  </form>`;
}

function whoHtml() {
  return `<div class="card who-bar" data-verb="SignOut"><span>Signed in as <b>${esc(cap(me()))}</b></span><span>${tag('SignOut')} <button type="button" class="sm" data-do="SignOut">Sign out</button></span></div>`;
}

function balancesHtml() {
  const rows = state.balances.map(({ who, balance }) => {
    const note = balance > 0 ? 'is owed' : balance < 0 ? 'owes' : 'is square';
    return `<li><span class="${who === me() ? 'me' : ''}">${esc(cap(who))}</span> <small>${note}</small><span class="amt ${balance > 0 ? 'pos' : balance < 0 ? 'neg' : ''}">${money(balance)}</span></li>`;
  });
  return `<div class="card" data-verb="ListBalances">
    <div class="card-head"><h3>Balances</h3><span>${tag('ListBalances')} <button type="button" class="sm" data-do="ListBalances">Refresh</button></span></div>
    <ul class="list balances">${rows.join('')}</ul>
  </div>`;
}

function expensesHtml() {
  const rows = state.expenses.map((one) => {
    return `<li data-verb="RemoveExpense" data-id="${one.id}">
      <div class="what"><b>${esc(one.label || '(no label)')}</b> <span class="amt">${money(one.amount)}</span><br><small>paid by ${esc(cap(one.paidBy))} · shared by ${esc(one.sharedBy.map(cap).join(', '))}</small></div>
      <button type="button" class="sm" data-do="RemoveExpense" data-id="${one.id}">Take back</button>
    </li>`;
  });
  return `<div class="card" data-verb="RemoveExpense">
    <div class="card-head"><h3>Expenses</h3>${tag('RemoveExpense')}</div>
    ${rows.length ? `<ul class="list">${rows.join('')}</ul>` : '<p class="empty">Nothing was spent.</p>'}
  </div>`;
}

function addHtml() {
  const { label, amount, sharedBy } = draft.AddExpense;
  const check = (who, outside = false) => `<label class="${outside ? 'outside' : ''}"><input type="checkbox" data-share="${who}"${sharedBy.includes(who) ? ' checked' : ''} ${QUIET}> ${cap(who)}${outside ? ' <small>(not of the group)</small>' : ''}</label>`;
  return `<form class="card" data-verb="AddExpense" data-form="AddExpense">
    <div class="card-head"><h3>Add an expense</h3>${tag('AddExpense')}</div>
    <div class="row">
      <label class="field"><span>What for</span><input type="text" data-field="label" value="${esc(label)}" placeholder="Lunch" ${QUIET}></label>
      <label class="field"><span>Amount</span><input type="text" inputmode="decimal" data-field="amount" value="${esc(amount)}" placeholder="0.00" ${QUIET}></label>
    </div>
    <fieldset class="checks"><legend>Shared by</legend>${GROUP.map((who) => check(who)).join('')}${anyway ? check(OUTSIDER, true) : ''}</fieldset>
    <div class="actions"><button class="go" data-do="AddExpense">Add expense</button></div>
  </form>`;
}

function settleHtml() {
  const others = GROUP.filter((who) => who !== me());
  // Who is paid back, unless somebody is chosen: whoever is owed the most.
  if (!others.includes(draft.SettleUp.to)) draft.SettleUp.to = others.reduce((most, who) => (balanceOf(who) > balanceOf(most) ? who : most));
  return `<form class="card" data-verb="SettleUp" data-form="SettleUp">
    <div class="card-head"><h3>Settle up</h3>${tag('SettleUp')}</div>
    <div class="row">
      <label class="field"><span>Pay back to</span><select data-field="to" ${QUIET}>${others.map((who) => `<option value="${who}"${who === draft.SettleUp.to ? ' selected' : ''}>${cap(who)}</option>`).join('')}</select></label>
      <label class="field"><span>Amount</span><input type="text" inputmode="decimal" data-field="amount" value="${esc(draft.SettleUp.amount)}" placeholder="0.00" ${QUIET}></label>
    </div>
    <div class="actions"><button class="go" data-do="SettleUp">Settle up</button></div>
  </form>`;
}

/** What an app says of a call: of one that is done, and of each refusal by its code, which is what an interface translates. */
const DONE = { SignIn: 'Welcome back.', SignOut: 'You are signed out.', AddExpense: 'The expense is added.', RemoveExpense: 'The expense is taken back.', SettleUp: 'It is noted as paid back.', ListBalances: 'The balances are up to date.' };
const REFUSED = {
  'auth.wrong': 'This name and this password do not go together.',
  'auth.notCredentials': 'Say your name and your password.',
  'auth.signedOut': 'You are signed out: sign in again.',
  'expenses.amountNotPositive': 'An amount is a number above zero.',
  'expenses.notInTheGroup': 'An expense is shared among the group.',
  'expenses.unknown': 'This expense is no longer there.',
  'expenses.notTheirs': 'Only who paid an expense takes it back.',
  'settlements.amountNotPositive': 'An amount is a number above zero.',
  'settlements.notInTheGroup': 'You pay back somebody else of the group.',
  'settlements.moreThanOwed': 'This is more than you owe.',
  'settlements.notOwed': 'They are not owed that much.',
};
/** Why a button is held back, as an app says it to who has it in hand: by the sentence of the precondition that fails. */
const WHY = {
  'the requester paid it': 'Only who paid an expense takes it back.',
  'it is shared among the group': 'Say who shares it.',
  'the requester has a debt': 'You owe nothing.',
  'the requester owes at least that much': 'This is more than you owe.',
  'whom it is paid to is owed at least that much': 'They are not owed that much.',
};

function saidHtml() {
  if (!said) return '';
  if (mode === 'user') return `<p class="said ${said.accepted ? '' : 'no'}" role="status">${said.accepted ? DONE[said.operation] : (REFUSED[said.code] ?? 'This could not be done.')}</p>`;
  const what = said.accepted ? `✓ ${said.operation}: done` : `✗ ${said.operation}: refused, ${said.status}${said.code ? ` ${esc(said.code)}` : ''}`;
  return `<p class="said ${said.accepted ? '' : 'no'}" role="status">${what}</p>`;
}

const appHtml = () => saidHtml() + (me() == null ? signInHtml() : whoHtml() + balancesHtml() + expensesHtml() + addHtml() + settleHtml());

// ---------------------------------------------------------------------------------- the operations

// What says no does not turn red at once: a form that was just used is empty again, and its operation
// would seem to have failed. It waits a moment, then turns smoothly: the style has the timing, and
// here is kept since when each thing says no, so that the page written again in the meantime goes
// on from where the turn was, and what has long said no is red as it stands.

/** How long the turn takes, the wait and the fade: what the style of the page says too. */
const LATE = 1600;
const since = new Map();
/** The time, as the turns of the page are timed: by the clock that moves them, so that one that is seen ended has ended here too. */
const clock = () => document.timeline?.currentTime ?? performance.now();
/** Whether the page was shown once: what says no when it opens is not turning, it is so. */
let shown = false;
/** For how long something has said no, while it is still turning; nothing once it has turned, or when it says no no more. */
function turning(key, no) {
  if (!no) return void since.delete(key);
  if (!since.has(key)) since.set(key, shown ? clock() : -LATE);
  const elapsed = clock() - since.get(key);
  return elapsed < LATE ? Math.round(elapsed) : undefined;
}
/** What is written anew says how far its turn is. */
const late = (key, no) => {
  const elapsed = turning(key, no);
  return elapsed === undefined ? '' : ` data-late style="--late:-${elapsed}ms"`;
};
/** What stands on the page starts its turn once, and is left to it. */
function lateOn(element, key, no) {
  const elapsed = turning(key, no);
  if (!no) element.removeAttribute('data-late');
  if (elapsed === undefined || element.hasAttribute('data-late')) return;
  element.style.setProperty('--late', `-${elapsed}ms`);
  element.setAttribute('data-late', '');
}

const MARKS = { holds: '✓', fails: '✗', told: '·', unknown: '?', none: '–' };
/** A clause, with what it is. One that is demanded turns late, by the key given; one that was promised is read as the call left it. */
const clauseHtml = ({ kind, says, formaldef, verdict }, key = '') =>
  `<li class="${verdict}"${key ? late(`${key}/${kind}/${says}`, verdict === 'fails') : ''}><span class="mark" title="${verdict}">${MARKS[verdict]}</span><span class="kind">${kind}</span><span class="says">${esc(says)}</span>${formaldef ? `<code class="formal">${esc(formaldef)}</code>` : ''}</li>`;

/** In a word, whether an operation may be asked now, and the first clause that says no. */
function standing(operation, pre) {
  const no = pre.filter((clause) => clause.verdict === 'fails');
  if (operation.name === 'RemoveExpense' && draft.RemoveExpense == null && state.expenses) {
    const mine = state.expenses.filter((one) => possible(operation, { me: me(), input: { id: one.id }, before: state }));
    return mine.length ? ['yes', `possible for ${mine.map((one) => `#${one.id}`).join(', ')}`, ''] : ['no', 'not now', state.expenses.length ? 'the requester paid it' : 'the expense is kept'];
  }
  if (!no.length) return ['yes', 'possible', ''];
  // A state that allows it, and an input that is not one yet: it waits for what it is given.
  return no.every((clause) => clause.kind === 'Input') ? ['wait', 'needs its input', ''] : ['no', 'not now', no.find((clause) => clause.kind !== 'Input').says];
}

function operationHtml(operation) {
  const pre = demands(operation, { me: me(), input: inputOf(operation.name), before: state });
  const last = log.find((call) => call.operation === operation.name && call.accepted);
  const post = last ? last.post : postOf(operation).map((clause) => ({ ...clause, verdict: 'none' }));
  const [how, word, first] = standing(operation, pre);
  const of = operation.name === 'RemoveExpense' ? (draft.RemoveExpense == null ? 'click an expense' : `of expense #${draft.RemoveExpense}, in this state`) : operation.input ? 'of what the form holds, in this state' : 'in this state';
  return `<article class="operation${operation.name === active ? ' active' : ''}" data-card="${operation.name}">
    <button type="button" class="operation-head" data-open="${operation.name}" aria-expanded="${operation.name === active}"><code>${operation.name}</code><span class="first">${esc(first)}</span><span class="pill ${how}"${late(`pill/${operation.name}`, how === 'no')}>${word}</span></button>
    <div class="operation-body">
      <p>${esc(operation.description)}</p>
      ${specification ? `<p class="in-spec"><a href="${esc(specification)}#op-${operation.name}">Read it in the specification →</a></p>` : ''}
      <p class="entry"><code>${esc(operation.entry)}</code> · by a ${operation.agent}${operation.input ? ` · given <code>${operation.input}</code>` : ''}${operation.observes ? ' · an observation: it changes nothing' : ''}</p>
      <h4>Before <small>${of}</small></h4>
      <ul class="clauses">${pre.map((clause) => clauseHtml(clause, operation.name)).join('')}</ul>
      <h4>After<small>${last ? `as its last call left it, S${last.from} → S${last.to}` : 'not asked yet'}</small></h4>
      <ul class="clauses">${post.map((clause) => clauseHtml(clause)).join('')}</ul>
    </div>
  </article>`;
}

// ---------------------------------------------------------------------------------- the state

function stateHtml() {
  const told = state.balances != null;
  const sum = told ? sumOf(state.balances) : 0;
  const untold = '<dd class="untold">not told to a visitor: 401 auth.signedOut</dd>';
  const expenses = told ? `<dd>${state.expenses.length ? state.expenses.map((one) => `${esc(expenseLine(one))} · ${esc(one.paidBy)} → ${esc(one.sharedBy.join(', '))}`).join('<br>') : '[]'}</dd>` : untold;
  const balances = told ? `<dd>${state.balances.map(({ who, balance }) => `${esc(who)} ${signed(balance)}`).join(' · ')}</dd>` : untold;
  const always = !told
    ? '<p class="always unknown"><span class="mark">?</span><span>Always: <b>the balances sum to zero</b></span></p>'
    : `<p class="always ${sum === 0 ? 'holds' : 'fails'}"><span class="mark">${sum === 0 ? '✓' : '✗'}</span><span>Always: <b>the balances sum to zero</b>${sum === 0 ? '' : '<br>The splitter is in a state the rules do not allow.'}</span><code>sum = ${signed(sum)}</code></p>`;
  return `<div class="card">
    <dl class="vars">
      <dt><code>session</code></dt><dd${me() == null ? ' class="untold">none: a visitor' : `>{ name: ${esc(JSON.stringify(me()))} }`}</dd>
      <dt><code>expenses</code></dt>${expenses}
      <dt><code>balances</code></dt>${balances}
    </dl>
    ${always}
  </div>`;
}

// ---------------------------------------------------------------------------------- the transitions

/** A value as it is given, on one line; a password is never shown. */
function literal(value, key) {
  if (key === 'password') return '"•••"';
  if (Array.isArray(value)) return `[${value.map((one) => literal(one)).join(', ')}]`;
  if (value && typeof value === 'object') return Object.keys(value).length ? `{ ${Object.entries(value).map(([name, one]) => `${name}: ${literal(one, name)}`).join(', ')} }` : '';
  return JSON.stringify(value);
}

/** A value as JSON, a line for each member of a record, and a list of plain values on one line; a password is never shown. */
function json(value, indent = '') {
  const within = `${indent}  `;
  if (Array.isArray(value)) {
    if (value.every((one) => one === null || typeof one !== 'object')) return `[${value.map((one) => JSON.stringify(one)).join(', ')}]`;
    return `[\n${value.map((one) => `${within}${json(one, within)}`).join(',\n')}\n${indent}]`;
  }
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const members = Object.entries(value).map(([name, one]) => `${within}${JSON.stringify(name)}: ${name === 'password' ? '"•••"' : json(one, within)}`);
  return members.length ? `{\n${members.join(',\n')}\n${indent}}` : '{}';
}

/** What went over the wire one way; nothing is said to be nothing. */
const wired = (value) => (value === undefined || value === null ? '<span class="none">nothing</span>' : `<pre>${esc(json(value))}</pre>`);

/** A call as it went over the wire: where it was sent, by which operation and by whom, what it was sent and what it was answered. */
function exchangeHtml(call) {
  if (!call.exchange) return '';
  const { method, path, sent, answered } = call.exchange;
  return `<li class="${call.accepted ? 'accepted' : 'refused'}">
    <div class="t-head"><code>${esc(method)} ${esc(path)}</code> <span>${call.operation}, by ${call.me ? esc(call.me) : 'a visitor'}</span><span class="status">${call.status}</span></div>
    <div class="x-io"><span>in</span>${wired(sent)}</div>
    <div class="x-io"><span>out</span>${wired(answered)}</div>
  </li>`;
}

function transitionHtml(call) {
  const moved = call.from !== call.to;
  const path = moved ? `<span class="chip">S${call.from}</span> → <span class="chip">S${call.to}</span>` : `<span class="chip">S${call.from}</span> ⟲`;
  const changed = call.changes.length ? `<ul class="t-changes">${call.changes.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>` : '';
  if (call.elsewhere) return `<li class="accepted"><div class="t-head">${path} <span>somebody, from elsewhere</span></div>${changed}</li>`;
  const no = call.pre.filter((clause) => clause.verdict === 'fails');
  // A call that kept what it promised says nothing more: its promises are read in the specification, and one it did not keep is a finding, below.
  // What nothing decides here is the splitter's to decide: a refusal no clause explains is by one of those.
  const told = call.pre.filter((clause) => clause.verdict === 'told');
  const named = (clauses) => clauses.map((clause) => `${clause.kind} “${esc(clause.says)}”`).join('; ');
  const why = no.length ? `: ${named(no)} did not hold` : told.length ? `, by what only the splitter decides: ${named(told)}` : '';
  const judgement = call.accepted ? '' : `<p class="t-judged ko">Refused${why}.${call.unchanged ? ' The state is as it was.' : ''}</p>`;
  const findings = call.findings.map((finding) => `<p class="t-finding">✗ ${esc(finding)}</p>`).join('');
  const input = literal(call.input);
  return `<li class="${call.findings.length ? 'found' : call.accepted ? 'accepted' : 'refused'}">
    <div class="t-head">${path} <code>${call.operation}</code> <span>by ${call.me ? esc(call.me) : 'a visitor'}</span><span class="status">${call.status}${call.code ? ` ${esc(call.code)}` : ''}</span></div>
    ${input ? `<code class="t-input">${esc(input)}</code>` : ''}${changed}${judgement}${findings}
  </li>`;
}

// ---------------------------------------------------------------------------------- the page

/** Where the specification is read, when something serves it beside the splitter: each operation then leads to its page there. */
let specification = null;

/** The operations as they stand now, and what of the app follows them: which buttons are held back. */
function renderLive() {
  for (const button of $$('[data-do]')) {
    const name = button.dataset.do;
    const no = failing(name, button.dataset.id ? Number(button.dataset.id) : undefined);
    button.disabled = no.length > 0 && !anyway;
    button.classList.toggle('against', no.length > 0);
    lateOn(button, `do/${name}/${button.dataset.id ?? ''}`, no.length > 0);
    // Why is not written beside the button: an analyst reads it in the specification, clause by clause. Where the pointer rests
    // on the button, it is said: to a user in an app's words, the first reason the state gives, and nothing of a form not filled in.
    const ofState = no.filter((clause) => clause.kind !== 'Input');
    button.title = mode === 'user' ? (ofState.length ? (WHY[ofState[0].says] ?? ofState[0].says) : '') : no.map((clause) => `Not now: ${clause.says}`).join('\n');
  }
  $('#operations').innerHTML = OPERATIONS.map(operationHtml).join('');
  // The section of the app whose operation is open is marked; of the expenses, the one it is decided of too.
  for (const section of $$('#app [data-verb]')) section.classList.toggle('shown', section.dataset.verb === active && (!section.dataset.id || Number(section.dataset.id) === draft.RemoveExpense));
  shown = true;
}

function render() {
  document.body.dataset.mode = mode;
  for (const button of $$('[data-mode-is]')) button.setAttribute('aria-pressed', String(button.dataset.modeIs === mode));
  if (!anyway) draft.AddExpense.sharedBy = draft.AddExpense.sharedBy.filter((who) => who !== OUTSIDER);
  $('#app').innerHTML = appHtml();
  $('#state').innerHTML = stateHtml();
  $('#at').textContent = `S${at}`;
  $('#log').innerHTML = log.length ? log.map(transitionHtml).join('') : '<li class="empty">Nothing asked yet.</li>';
  $('#exchanges').innerHTML = log.map(exchangeHtml).join('') || '<li class="empty">Nothing asked yet.</li>';
  for (const button of $$('[data-tab]')) button.setAttribute('aria-selected', String(button.dataset.tab === tab));
  [$('#log').hidden, $('#exchanges').hidden] = [tab !== 'transitions', tab !== 'exchanges'];
  $('#tab-says').textContent = TABS[tab];
  keep();
  renderLive();
}

/**
 * An operation is chosen, in the app: by a click on its section, or by entering its form. Its clauses
 * open, of the expense chosen when it is one. Passing over a section chooses nothing: what is open
 * stays so until something else is asked for.
 */
function point(event) {
  const holder = event.target.closest?.('[data-verb]');
  if (!holder) return;
  const id = holder.dataset.id ? Number(holder.dataset.id) : draft.RemoveExpense;
  if (holder.dataset.verb === active && id === draft.RemoveExpense) return;
  active = holder.dataset.verb;
  draft.RemoveExpense = id;
  renderLive();
}

const app = $('#app');
app.addEventListener('pointerdown', point);
app.addEventListener('focusin', point);
app.addEventListener('input', (event) => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  const { field, share } = event.target.dataset;
  if (field) draft[form.dataset.form][field] = event.target.value;
  if (share) draft.AddExpense.sharedBy = $$('[data-share]', form).filter((box) => box.checked).map((box) => box.dataset.share);
  renderLive();
});
app.addEventListener('submit', (event) => {
  event.preventDefault();
  perform(event.target.dataset.form);
});
app.addEventListener('click', (event) => {
  const fill = event.target.closest('[data-fill]');
  if (fill) {
    draft.SignIn = { name: fill.dataset.fill, password: `${fill.dataset.fill}-s3cret` };
    render();
    return;
  }
  const button = event.target.closest('button[data-do]');
  // A button of a form asks by submitting it.
  if (button && !button.closest('form')) perform(button.dataset.do, button.dataset.id ? Number(button.dataset.id) : undefined);
});
$('#operations').addEventListener('click', (event) => {
  const head = event.target.closest('[data-open]');
  if (!head) return;
  active = head.dataset.open;
  renderLive();
});
$('#anyway').addEventListener('change', (event) => {
  anyway = event.target.checked;
  document.body.classList.toggle('anyway', anyway);
  render();
});
$('#seed').addEventListener('click', startOver);

/** The page is turned to somebody else. A user asks nothing against the rules. */
function turnTo(who) {
  mode = who === 'analyst' ? 'analyst' : 'user';
  if (mode === 'user') [anyway, $('#anyway').checked] = [false, false];
  if (location.hash !== `#${mode}`) history.replaceState(null, '', `#${mode}`);
  render();
}
$('.modes').addEventListener('click', (event) => {
  const chosen = event.target.closest('[data-mode-is]');
  if (chosen) turnTo(chosen.dataset.modeIs);
});
addEventListener('hashchange', () => turnTo(location.hash.slice(1)));

// What was asked is read as transitions or as exchanges: the tab chosen stays so, whatever is asked next.
$('.tabs').addEventListener('click', (event) => {
  const chosen = event.target.closest('[data-tab]');
  if (!chosen) return;
  tab = chosen.dataset.tab;
  render();
});

// The formaldef of every clause is folded until it is asked for, by the button or by its key, as in
// the explorer of a suite. The choice is remembered by the browser, where it remembers anything.
const formalButton = $('#formal');
const FORMAL = 'splitter.formal';
function setFormal(on) {
  document.body.classList.toggle('formal-all', on);
  formalButton.setAttribute('aria-pressed', String(on));
  try {
    localStorage.setItem(FORMAL, JSON.stringify(on));
  } catch {
    // A browser that keeps nothing forgets the choice, and that is all.
  }
}
const remembered = () => {
  try {
    return localStorage.getItem(FORMAL) === 'true';
  } catch {
    return false;
  }
};
formalButton.addEventListener('click', () => setFormal(!document.body.classList.contains('formal-all')));
addEventListener('keydown', (event) => {
  const typing = event.target.closest?.('input, select, textarea');
  if (event.key === 'd' && mode === 'analyst' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) formalButton.click();
});
setFormal(remembered());

specification = (await ask('GET', '/ui/links.json')).body?.specification ?? null;
if (specification) Object.assign($('#spec'), { href: specification, hidden: false });
state = await observed();
// What was asked before the page was left is taken up, as long as the state is still the one it led to.
const left = kept();
if (left && same(left.state, state)) [at, log, tab] = [left.at, left.log, left.tab in TABS ? left.tab : tab];
if (me() != null) active = 'AddExpense';
render();
document.documentElement.classList.add('ready');
