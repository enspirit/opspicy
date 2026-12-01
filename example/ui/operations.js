// What the splitter is, as its page shows it: a state, a few operations, and what each operation demands of
// the state before it is performed and promises of it after. Pure: nothing here calls the
// splitter, nor touches a page. The page (app.js) reads it in a browser, and a test reads it in
// Node.
//
// The operations are the operations of the suite beside it (../suite/), said here in its words: each
// clause has the kind, the sentence and the formaldef of its file, and a function that decides it
// the same way in JavaScript, on what one call lets a page observe. A test holds the two
// together. What a type says of an input is a clause too, of a kind of its own, `Input`.
//
// What is observed, before a call and after it:  { session, expenses, balances }
//   session   who is signed in, in this browser: { name }; null for a visitor, who has none
//   expenses  what the group spent; null when it is not told, as to a visitor
//   balances  what each is owed; null likewise
// A call:  { me, input, before, after, status, output }, where `me` is who calls, by name.

/** The group of the example. */
export const GROUP = ['ann', 'bob', 'cy'];

// The functions and the predicates of the suite: expenses/functions.yml, expenses/predicates.yml.
const owed = (state, who) => state.balances.find((one) => one.who === who)?.balance;
const expense = (state, id) => state.expenses.find((one) => one.id === id) ?? null;
const inTheGroup = (state, who) => state.balances.some((one) => one.who === who);
/** What the balances sum to: zero, as long as the rules hold. */
export const sumOf = (balances) => balances.reduce((sum, one) => sum + one.balance, 0);
const balanced = (state) => sumOf(state.balances) === 0;

/** An amount of money: a whole number of cents, above zero. */
const isCents = (value) => Number.isInteger(value) && value > 0;
const isText = (value) => typeof value === 'string';

/** Whether two values are the same, whatever they hold. */
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The conditions both modules say (members/conditions.yml), of the state a clause of that kind speaks of: before the call, or after it. */
const of = (kind) => (kind.endsWith('Pre') ? 'before' : 'after');
const signedIn = (kind) => ({ kind, says: 'the requester is signed in', formaldef: 'signedIn', reads: 'session', holds: (call) => call[of(kind)].session != null });
const notSignedIn = (kind) => ({ kind, says: 'the requester is not signed in', formaldef: '!signedIn', reads: 'session', holds: (call) => call[of(kind)].session == null });
const SIGNED_IN = signedIn('ReqPre');
const STILL_BALANCED = { kind: 'ReqPost', says: 'the balances still sum to zero', formaldef: 'balanced', holds: ({ after }) => balanced(after) };

/**
 * The operations, in the order a member meets them. A clause that has no `holds` is told, and decided
 * by nobody here. One decides on the state unless it says what else it `reads`: the input alone,
 * or the session, which is known even where the state is not told.
 */
export const OPERATIONS = [
  {
    name: 'SignIn',
    description: 'A visitor says who they are, and is a member from then on.',
    agent: 'Visitor',
    entry: 'POST /login',
    input: 'Credentials',
    request: (input) => ({ method: 'POST', path: '/login', body: input }),
    clauses: [
      { kind: 'Input', says: 'it is a Credentials: a name and a password', reads: 'input', holds: ({ input }) => isText(input.name) && isText(input.password) },
      notSignedIn('DomPre'),
      signedIn('DomPost'),
      // The suite decides it by what its world knows. A page knows no password: it asks, and the splitter decides.
      { kind: 'ReqPre', says: 'the password is theirs', formaldef: 'passwordOf(input.name) == input.password' },
      {
        kind: 'ReqPost',
        says: 'they are who they said they are',
        formaldef: 'session.name == input.name && output.name == input.name',
        reads: 'session',
        holds: ({ input, after, output }) => after.session.name === input.name && output.name === input.name,
      },
    ],
  },
  {
    name: 'AddExpense',
    description: 'A member pays for some of the group, who then owe them a share each.',
    agent: 'Member',
    entry: 'POST /api/expenses',
    input: 'ExpenseGiven',
    request: (input) => ({ method: 'POST', path: '/api/expenses', body: input }),
    clauses: [
      {
        kind: 'Input',
        says: 'it is an ExpenseGiven: a label, an amount above zero, who shares it',
        reads: 'input',
        holds: ({ input }) => isText(input.label) && isCents(input.amount) && Array.isArray(input.sharedBy) && input.sharedBy.every(isText),
      },
      { kind: 'DomPre', says: 'the expense is not kept yet' },
      { kind: 'DomPost', says: 'the expense is kept', formaldef: 'kept(output.id)', holds: ({ after, output }) => expense(after, output.id) != null },
      SIGNED_IN,
      {
        kind: 'ReqPre',
        says: 'it is shared among the group',
        formaldef: 'count(input.sharedBy) > 0 && all(input.sharedBy, w ~> inTheGroup(w))',
        holds: ({ input, before }) => input.sharedBy.length > 0 && input.sharedBy.every((who) => inTheGroup(before, who)),
      },
      {
        kind: 'ReqPost',
        says: 'it is as given, paid by the requester',
        formaldef: 'expense(output.id).amount == input.amount && expense(output.id).paidBy == me',
        holds: ({ me, input, after, output }) => expense(after, output.id).amount === input.amount && expense(after, output.id).paidBy === me,
      },
      STILL_BALANCED,
      {
        kind: 'ReqPost',
        says: 'each who shares it, the payer aside, owes their share more, to the cent',
        formaldef: 'let n = count(input.sharedBy) in all(input.sharedBy, w ~> w == me || abs((owed(w) - old.owed(w)) * n + input.amount) < n)',
        holds: ({ me, input, before, after }) => {
          const n = input.sharedBy.length;
          return input.sharedBy.every((who) => who === me || Math.abs((owed(after, who) - owed(before, who)) * n + input.amount) < n);
        },
      },
    ],
  },
  {
    name: 'RemoveExpense',
    description: 'A member takes back an expense they paid, as if it had never been.',
    agent: 'Member',
    entry: 'DELETE /api/expenses/:id',
    input: 'ExpenseId',
    request: (input) => ({ method: 'DELETE', path: `/api/expenses/${input.id}` }),
    clauses: [
      { kind: 'Input', says: 'it is an ExpenseId: the number of an expense', reads: 'input', holds: ({ input }) => Number.isInteger(input.id) },
      { kind: 'DomPre', says: 'the expense is kept', formaldef: 'kept(input.id)', holds: ({ input, before }) => expense(before, input.id) != null },
      { kind: 'DomPost', says: 'the expense is kept no more', formaldef: '!kept(input.id)', holds: ({ input, after }) => expense(after, input.id) == null },
      SIGNED_IN,
      {
        kind: 'ReqPre',
        says: 'the requester paid it',
        formaldef: '!kept(input.id) || expense(input.id).paidBy == me',
        holds: ({ me, input, before }) => expense(before, input.id) == null || expense(before, input.id).paidBy === me,
      },
      STILL_BALANCED,
      {
        kind: 'ReqPost',
        says: 'each who shared it, the payer aside, owes their share less, to the cent',
        formaldef: 'let e = old.expense(input.id), n = count(e.sharedBy) in all(e.sharedBy, w ~> w == me || abs((owed(w) - old.owed(w)) * n - e.amount) < n)',
        holds: ({ me, input, before, after }) => {
          const e = expense(before, input.id);
          const n = e.sharedBy.length;
          return e.sharedBy.every((who) => who === me || Math.abs((owed(after, who) - owed(before, who)) * n - e.amount) < n);
        },
      },
    ],
  },
  {
    name: 'SettleUp',
    description: 'A member pays back some of what they owe, to somebody who is owed.',
    agent: 'Member',
    entry: 'POST /api/settlements',
    input: 'Repayment',
    request: (input) => ({ method: 'POST', path: '/api/settlements', body: input }),
    clauses: [
      { kind: 'Input', says: 'it is a Repayment: whom it is paid to, an amount above zero', reads: 'input', holds: ({ input }) => isText(input.to) && isCents(input.amount) },
      { kind: 'DomPre', says: 'the requester has a debt', formaldef: 'owed(me) < 0', holds: ({ me, before }) => owed(before, me) < 0 },
      { kind: 'DomPost', says: 'the debt of the requester is smaller', formaldef: 'owed(me) > old.owed(me)', holds: ({ me, before, after }) => owed(after, me) > owed(before, me) },
      SIGNED_IN,
      { kind: 'ReqPre', says: 'the requester owes at least that much', formaldef: 'owed(me) + input.amount <= 0', holds: ({ me, input, before }) => owed(before, me) + input.amount <= 0 },
      { kind: 'ReqPre', says: 'whom it is paid to is owed at least that much', formaldef: 'owed(input.to) >= input.amount', holds: ({ input, before }) => owed(before, input.to) >= input.amount },
      { kind: 'ReqPost', says: 'the requester owes that much less', formaldef: 'owed(me) == old.owed(me) + input.amount', holds: ({ me, input, before, after }) => owed(after, me) === owed(before, me) + input.amount },
      {
        kind: 'ReqPost',
        says: 'whom it is paid to is owed that much less',
        formaldef: 'owed(input.to) == old.owed(input.to) - input.amount',
        holds: ({ input, before, after }) => owed(after, input.to) === owed(before, input.to) - input.amount,
      },
      STILL_BALANCED,
    ],
  },
  {
    name: 'ListBalances',
    observes: true,
    description: 'A member reads who is owed what, and who owes.',
    agent: 'Member',
    entry: 'GET /api/balances',
    request: () => ({ method: 'GET', path: '/api/balances' }),
    clauses: [
      SIGNED_IN,
      { kind: 'ReqPost', says: 'everybody of the group is told, once', formaldef: 'output == balances', holds: ({ after, output }) => same(output, after.balances) },
      { kind: 'ReqPost', says: 'what it tells sums to zero', formaldef: 'sum(map(output, b ~> b.balance)) == 0', holds: ({ output }) => sumOf(output) === 0 },
    ],
  },
  {
    name: 'SignOut',
    description: 'A member leaves, and is a visitor again.',
    agent: 'Member',
    entry: 'POST /logout',
    request: () => ({ method: 'POST', path: '/logout' }),
    clauses: [signedIn('DomPre'), notSignedIn('DomPost')],
  },
];

export const operationNamed = (name) => OPERATIONS.find((operation) => operation.name === name);

const BEFORE = ['Input', 'DomPre', 'ReqPre'];
/** What an operation demands before it is performed: of what it is given, then of the state. */
export const preOf = (operation) => BEFORE.flatMap((kind) => operation.clauses.filter((clause) => clause.kind === kind));
/** What it promises once it is. */
export const postOf = (operation) => ['DomPost', 'ReqPost'].flatMap((kind) => operation.clauses.filter((clause) => clause.kind === kind));

/**
 * What a clause is, of a call: `holds`, `fails`, `told` when nothing decides it, and `unknown`
 * when what would decide it was not observed: no input chosen yet, or a state that is not told,
 * as to a visitor.
 */
export function verdict(clause, call) {
  if (!clause.holds) return 'told';
  const after = !BEFORE.includes(clause.kind);
  if (clause.reads !== 'session' && call.input == null) return 'unknown';
  if (!clause.reads && (call.before.balances == null || (after && call.after.balances == null))) return 'unknown';
  try {
    return clause.holds(call) ? 'holds' : 'fails';
  } catch {
    // It reads what is not there: an expense that was never kept, an answer with no number.
    return 'unknown';
  }
}

/** A clause as it is said, and what it is of a call. */
const decided = (clause, call) => ({ kind: clause.kind, says: clause.says, formaldef: clause.formaldef, verdict: verdict(clause, call) });

/** What an operation demands, each clause with what it is of a call that is not made yet: `{ me, input, before }`. */
export const demands = (operation, call) => preOf(operation).map((clause) => decided(clause, call));

/** Whether a call may be made: nothing it demands fails. What cannot be decided here is the splitter's to decide. */
export const possible = (operation, call) => demands(operation, call).every((clause) => clause.verdict !== 'fails');

/**
 * A call that was made, judged as the suite judges a case. Accepted, every precondition held and
 * every postcondition holds; refused, one precondition did not hold, and the state is as it was.
 * What is otherwise is a finding.
 */
export function judged(operation, call) {
  const accepted = call.status >= 200 && call.status < 300;
  const pre = demands(operation, call);
  const post = accepted ? postOf(operation).map((clause) => decided(clause, call)) : [];
  const unchanged = same(call.before, call.after);
  const failed = pre.filter((clause) => clause.verdict === 'fails');
  const undecided = pre.some((clause) => clause.verdict === 'told' || clause.verdict === 'unknown');
  const findings = [];
  if (accepted) for (const clause of failed) findings.push(`accepted, though ${clause.kind} "${clause.says}" did not hold`);
  if (accepted) for (const clause of post) if (clause.verdict === 'fails') findings.push(`${clause.kind} "${clause.says}" does not hold after the call`);
  if (!accepted && !failed.length && !undecided) findings.push('refused, though every precondition held');
  if (!accepted && !unchanged) findings.push('refused, yet the state is not as it was');
  if (accepted && operation.observes && !unchanged) findings.push('an observation, yet the state is not as it was');
  const code = !accepted && call.output && isText(call.output.code) ? call.output.code : undefined;
  return { operation: operation.name, observes: Boolean(operation.observes), me: call.me, input: call.input, status: call.status, code, accepted, pre, post, unchanged, changes: changes(call.before, call.after), findings };
}

/** Cents, as an amount is written: 5400 is 54.00. */
export const money = (cents) => `${Math.floor(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, '0')}`;
/** A balance, with its sign: what is owed to somebody, or what they owe. */
export const signed = (cents) => `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${money(cents)}`;
/** An amount as it is typed, in cents: `45`, `45.5`, `45,50`. Nothing when it is no amount. */
export function centsOf(text) {
  const typed = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(String(text).trim());
  return typed ? Number(typed[1]) * 100 + Number((typed[2] ?? '').padEnd(2, '0')) : null;
}

/** An expense, on one line. */
export const expenseLine = (one) => `#${one.id} ${one.label || '(no label)'} ${money(one.amount)}`;

/** What differs between two states, a line each: who is signed in, the expenses kept, the balances. */
export function changes(before, after) {
  const lines = [];
  const [was, is] = [before.session?.name ?? null, after.session?.name ?? null];
  if (was !== is) lines.push(is == null ? `${was} is signed out` : `${is} is signed in`);
  if (before.balances == null || after.balances == null) return lines;
  for (const one of after.expenses) if (!expense(before, one.id)) lines.push(`+ expense ${expenseLine(one)}`);
  for (const one of before.expenses) if (!expense(after, one.id)) lines.push(`− expense ${expenseLine(one)}`);
  for (const { who, balance } of after.balances) if (owed(before, who) !== balance) lines.push(`${who} ${signed(owed(before, who) ?? 0)} → ${signed(balance)}`);
  return lines;
}
