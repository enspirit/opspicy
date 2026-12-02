# The example

A splitter of a group's shared expenses, with the suite that specifies it. It is the one system opspicy's own tests run against, and the quickest way to see what a suite is.

- [`splitter.ts`](splitter.ts): the system, on `http://127.0.0.1:4000`, with its one fault when started with `SPLITTER_FAULT=yes`.
- [`suite/`](suite/): the suite: a `config.ts`, and the `specification/` it reads.
- [`ui/`](ui/): the page the splitter gives at its front door.
- [`training.ts`](training.ts): the splitter, its page and the explorer of its suite, at one address.

## Run it

From a checkout, Node runs both as they are:

```sh
git clone https://github.com/enspirit/opspicy && cd opspicy && npm ci
SPLITTER_FAULT=yes node example/splitter.ts &                   # the system, on http://127.0.0.1:4000, with its one fault
export SPLITTER_API=http://127.0.0.1:4000 SPLITTER_MAY_BE_EMPTIED=yes
bin/opspicy example/suite                                       # runs the suite
```

```
AddExpense — Member · POST /api/expenses · expenses/operations/AddExpense.yml
  DomPre  · the expense is not kept yet  (told, not checked)
  DomPost ✓ the expense is kept
  ReqPre  ✓ the requester is signed in
  ReqPre  ✓ it is shared among the group
  ReqPost ✓ it is as given, paid by the requester
  ReqPost ✓ the balances still sum to zero
  ReqPost ✓ each who shares it, the payer aside, owes their share more, to the cent
  ✓ example: Bob pays a lunch for the three, which splits evenly
  ✗ example: Ann pays a dinner for the three, which leaves a cent over
      ReqPost "the balances still sum to zero" does not hold after the call
  ✓ example: Cy pays the first expense of the group
  ✓ counterexample: the amount is nothing  — for its type, ExpenseGiven
  ✓ counterexample: it is shared with somebody out of the group  — for "it is shared among the group"
  ✓ counterexample: called as visitor  — for "the requester is signed in"  [from a condition]
```

Then, to read the suite rather than its files:

```sh
bin/opspicy example/suite --report=last.json                    # the same run, kept
bin/opspicy explorer example/suite --report=last.json           # writes explorer.html: open it
bin/opspicy serve example/suite --report=last.json --api        # http://127.0.0.1:8080, and it runs what its page asks
```

Started whole, the splitter, its page and the explorer of its suite are at one address:

```sh
node example/training.ts                                        # http://127.0.0.1:4000
```

| | |
| --- | --- |
| `/` | Leads to the page that explains, `/app/about`, which leads to the three below. |
| `/app/` | The splitter and its page: the app as a user has it, and `/app/#analyst` with what an analyst reads beside it. Each operation there leads to its page of the specification. |
| `/spec/` | The explorer of the suite, served with its API. Its Runs page runs every case, of the suite or of one module, and tells each as it is run. |

The cases are run against a splitter of their own, which nothing else reaches: a run begins by putting the system back in a seed, and whoever is learning in the app would lose what they did at the first case. That splitter has its fault, since a run is there to find something; `SPLITTER_FAULT=no` starts it without. What is at the address only passes each request on to the server its path names ([`training.ts`](training.ts)): the splitter and the explorer are what they are alone.

## The splitter's page

The splitter also gives a page at its front door, `http://127.0.0.1:4000`, to show what such a system is made of before any of this is read. It opens as a *User* has it: an app as any other, to sign in (Ann, Bob or Cy), add an expense, take one back, settle up and read the balances, of a group that spent nothing yet; *Start over* puts the splitter back there, whatever was done, and signs out. Turned to the *Analyst*, or opened at `http://127.0.0.1:4000/#analyst`, the page shows beside the app what it is made of. In the middle, its specification: its operations, each with what it demands before and promises after, decided as the page is used. What a member does in the app is a verb, add an expense, and what the specification says of it, and the splitter runs, is an operation, `AddExpense`: a button is held back while a precondition of its operation fails, and the clause that fails turns red, a moment after it does: a form that was just used is empty again, and would otherwise seem to have failed. A clause is read by its sentence, and *Formaldefs* shows the formaldef of every one, as in the explorer. On the right, the state, the rule it must always satisfy, and every call as a transition from one state to the next, or as a refusal that left it where it was. *The concepts*, which a user has as an analyst does, opens the page that explains it, `http://127.0.0.1:4000/about`: a schema of the splitter as a black box, with its state, the observation of that state through its front door, and an operation with its conditions to be called and what it guarantees of the result, said by its definition and by an example; from there, two ways lead back to the app, as a user and as an analyst, which kept what was asked. The same calls are read another way under *The data exchanges*: where each was sent, the JSON it was sent and the JSON it answered. What a user did is judged and written down all the same, and is there to read. *Ask anyway* lets the page ask what the rules are against, and it is the splitter that refuses. The splitter has no fault there unless it is started with one: with `SPLITTER_FAULT=yes`, a dinner of 100.00 for the three is answered 201, the app has nothing to say, and the page shows the state the rules do not allow. The operations are those of the suite, in its words, [`ui/operations.js`](ui/operations.js): a test holds the two together.

## The operations

The suite specifies six operations, small ones. Each says first the transition it makes, one `DomPre` and one `DomPost` (an expense is not kept, then it is), then what the rules demand of it, which is more than what one call changes: the balances of the group always sum to zero, a member pays back no more than they owe nor to somebody who is owed less, and only who paid an expense takes it back.

| | Its transition | What the rules demand of it |
| --- | --- | --- |
| [`SignIn`](suite/specification/members/operations/SignIn.yml) | The requester is not signed in; then they are. | The password is theirs, as the world knows it; no password at all is no `Credentials`, which a counterexample `for` the type shows refused. They are who they said they are, and are told the balances, which a visitor is not. |
| [`SignOut`](suite/specification/members/operations/SignOut.yml) | The requester is signed in; then they are not. | Nothing more: a visitor who asks is refused, as a condition says of every operation a member performs. |
| [`AddExpense`](suite/specification/expenses/operations/AddExpense.yml) | The expense is not kept yet; then it is. | Shared among the group; an amount above zero, which its type says, `Int(c \| c > 0)`, and a counterexample `for` the type shows refused. It is as given; each who shares it owes their share more, to the cent; another member sees it too. |
| [`SettleUp`](suite/specification/expenses/operations/SettleUp.yml) | The requester has a debt; then a smaller one. | The requester owes at least the amount, and whom it is paid to is owed at least that much: constraints on the state, not on the input. Both balances move by exactly that much. |
| [`RemoveExpense`](suite/specification/expenses/operations/RemoveExpense.yml) | The expense is kept; then it is not. | Only who paid it, and who shared it owes their share less. |
| [`ListBalances`](suite/specification/expenses/observations/ListBalances.yml) | None: an observation makes no transition. | What it tells is the state, and sums to zero. |

Started with `SPLITTER_FAULT=yes`, the splitter has one fault, on purpose: an amount that does not split evenly leaves a cent over, which nobody is made to owe. Its answer is right, and so is every share, to the cent: only the sum of the balances shows it, and only on an uneven split, which is what a run finds. Started without it, the splitter does what its suite says, the cents left over owed by the first of those who share the expense, and a run finds nothing.

The suite also says [one scenario](suite/specification/scenarios/the-group-spends-then-settles.yml), a journey run after the cases: the group spends twice, Bob is refused what he may not do, and everybody is square once he has paid back whom is owed, each step from the state the one before left.

## Where to read more

- [`../doc/suite.md`](../doc/suite.md): what a suite says, and the reference of its files.
- [`../doc/explorer.md`](../doc/explorer.md): the explorer that `explorer` and `serve` write and serve.
- [`../doc/derived.md`](../doc/derived.md): the rules opspicy derives its categories by.
