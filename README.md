# opspicy

**Specifies the operations of a system by their clauses, and runs them.**

A system does things when it is asked to: it takes an expense back, invites a member, sends a reply. Each is an *operation*, and opspicy specifies one per file, in the terms of [KAOS](https://en.wikipedia.org/wiki/KAOS_(software_development)): the transition the operation makes, from what was not there to what is (`DomPre`, `DomPost`), and what the rules demand of it, every constraint on what it is given and what it makes (`ReqPre`, `ReqPost`), as sentences. [Which is which](doc/suite.md#dom-and-req-the-transition-and-the-rules) is the one thing to get right. A sentence is checked when it has a formal definition, its *formaldef*: an expression in [Elo](https://elo-lang.org), true or false of what can be observed before and after one call.

```yaml
name: RemoveExpense
description: A member takes back an expense they paid, as if it had never been.
agent: Member
entry: DELETE /api/expenses/:id
input: ExpenseId
DomPre:
  - description: the expense is kept
    formaldef: kept(input.id)
DomPost:
  - description: the expense is kept no more
    formaldef: "!kept(input.id)"
ReqPre:
  - (x) the requester is signed in
  # Of an expense that is kept: of one that is not, the DomPre says it.
  - description: the requester paid it
    formaldef: "!kept(input.id) || expense(input.id).paidBy == me"
ReqPost:
  - description: the balances still sum to zero
    formaldef: balanced
  - description: each who shared it, the payer aside, owes their share less, to the cent
    formaldef: >-
      let e = old.expense(input.id), n = count(e.sharedBy) in
      all(e.sharedBy, w ~> w == me || abs((owed(w) - old.owed(w)) * n - e.amount) < n)
examples:
  - when: Ann takes back the groceries
    given: test/base, as ann
    input: { id: 1 }
    then: 204
    and:
      - description: nobody owes Ann any more, and Ann owes Bob for the taxi
        formaldef: owed('ann') == -600 && owed('bob') == 600 && owed('cy') == 0

counterexamples:
  - when: Ann takes back an expense nobody paid
    for: the expense is kept
    given: test/base, as ann
    input: { id: 99 }
    then: 404 expenses.unknown

  - when: Bob takes back what Ann paid
    for: the requester paid it
    given: test/base, as bob
    input: { id: 1 }
    then: 403 expenses.notTheirs
```

It is one operation of [the example](#try-it), a splitter of a group's shared expenses. What it reads is derived from its clauses, as [state variables](doc/suite.md#state-variables) say: one expense, by what it is given, and the balance of whoever has one. Nothing says what it changes, and nothing checks that the rest stayed as it was: only its clauses and its answer are checked.

One responsibility: *read a suite of such files, run each case against a running system through its front door, and say what does not hold.*

It knows nothing of the system: a suite tells it where the front door is, how somebody signs in and how a Background is set, in its [`config.ts`](doc/suite.md#the-configuration-configts). It comes after [webspicy](https://github.com/enspirit/webspicy), which specifies a web service route by route and looks at the answer: opspicy specifies it operation by operation, and looks at the state.

## Try it

To read a suite somebody wrote, and comment it, opspicy is installed from npm, with Node 22.18 or later:

```sh
npm install -g @enspirit/opspicy       # or nothing installed: npx @enspirit/opspicy serve path/to/suite
opspicy serve path/to/suite            # http://127.0.0.1:8080: search it, read it, take notes, save them as review.md
```

`opspicy explorer path/to/suite` writes the same pages as one file, `explorer.html`, to open or to send. Neither needs the system the suite specifies, nor its `config.ts`: [the explorer](#the-explorer).

To run one, [`example/`](example/) holds a system, a splitter of a group's shared expenses, and the suite that specifies it. From a checkout, Node runs both as they are:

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

Its six specifications are small. Each operation says first the transition it makes, one `DomPre` and one `DomPost` (an expense is not kept, then it is), then what the rules demand of it, which is more than what one call changes: the balances of the group always sum to zero, a member pays back no more than they owe nor to somebody who is owed less, and only who paid an expense takes it back.

| | Its transition | What the rules demand of it |
| --- | --- | --- |
| [`SignIn`](example/suite/specification/members/operations/SignIn.yml) | The requester is not signed in; then they are. | The password is theirs, as the world knows it; no password at all is no `Credentials`, which a counterexample `for` the type shows refused. They are who they said they are, and are told the balances, which a visitor is not. |
| [`SignOut`](example/suite/specification/members/operations/SignOut.yml) | The requester is signed in; then they are not. | Nothing more: a visitor who asks is refused, as a condition says of every operation a member performs. |
| [`AddExpense`](example/suite/specification/expenses/operations/AddExpense.yml) | The expense is not kept yet; then it is. | Shared among the group; an amount above zero, which its type says, `Int(c \| c > 0)`, and a counterexample `for` the type shows refused. It is as given; each who shares it owes their share more, to the cent; another member sees it too. |
| [`SettleUp`](example/suite/specification/expenses/operations/SettleUp.yml) | The requester has a debt; then a smaller one. | The requester owes at least the amount, and whom it is paid to is owed at least that much: constraints on the state, not on the input. Both balances move by exactly that much. |
| [`RemoveExpense`](example/suite/specification/expenses/operations/RemoveExpense.yml) | The expense is kept; then it is not. | Only who paid it, and who shared it owes their share less. |
| [`ListBalances`](example/suite/specification/expenses/observations/ListBalances.yml) | None: an observation makes no transition. | What it tells is the state, and sums to zero. |

Started so, the splitter has one fault, on purpose: an amount that does not split evenly leaves a cent over, which nobody is made to owe. Its answer is right, and so is every share, to the cent: only the sum of the balances shows it, and only on an uneven split, which is what a run finds. Started without `SPLITTER_FAULT=yes`, it does what its suite says, the cents left over owed by the first of those who share the expense, and a run finds nothing. The suite also says [one scenario](example/suite/specification/scenarios/the-group-spends-then-settles.yml), a journey run after the cases: the group spends twice, Bob is refused what he may not do, and everybody is square once he has paid back whom is owed, each step from the state the one before left. Then, to read the suite rather than its files:

```sh
bin/opspicy example/suite --report=last.json                    # the same run, kept
bin/opspicy explorer example/suite --report=last.json           # writes explorer.html: open it
bin/opspicy serve example/suite --report=last.json --api        # http://127.0.0.1:8080, and it runs what its page asks
```

The splitter also gives a page at its front door, `http://127.0.0.1:4000`, to show what such a system is made of before any of this is read. It opens as a *User* has it: an app as any other, to sign in (Ann, Bob or Cy), add an expense, take one back, settle up and read the balances, of a group that spent nothing yet; *Start over* puts the splitter back there, whatever was done, and signs out. Turned to the *Analyst*, or opened at `http://127.0.0.1:4000/#analyst`, the page shows beside the app what it is made of. In the middle, its specification: its operations, each with what it demands before and promises after, decided as the page is used. What a member does in the app is a verb, add an expense, and what the specification says of it, and the splitter runs, is an operation, `AddExpense`: a button is held back while a precondition of its operation fails, and the clause that fails turns red, a moment after it does: a form that was just used is empty again, and would otherwise seem to have failed. A clause is read by its sentence, and *Formaldefs* shows the formaldef of every one, as in the explorer. On the right, the state, the rule it must always satisfy, and every call as a transition from one state to the next, or as a refusal that left it where it was. *The concepts*, which a user has as an analyst does, opens the page that explains it, `http://127.0.0.1:4000/about`: a schema of the splitter as a black box, with its state, the observation of that state through its front door, and an operation with its conditions to be called and what it guarantees of the result, said by its definition and by an example; from there, two ways lead back to the app, as a user and as an analyst, which kept what was asked. The same calls are read another way under *The data exchanges*: where each was sent, the JSON it was sent and the JSON it answered. What a user did is judged and written down all the same, and is there to read. *Ask anyway* lets the page ask what the rules are against, and it is the splitter that refuses. The splitter has no fault there unless it is started with one: with `SPLITTER_FAULT=yes`, a dinner of 100.00 for the three is answered 201, the app has nothing to say, and the page shows the state the rules do not allow. The operations are those of the suite, in its words, [`example/ui/operations.js`](example/ui/operations.js): a test holds the two together.

Both are at one address, with what runs the cases, when the example is started whole:

```sh
node example/training.ts                                        # http://127.0.0.1:4000
```

| | |
| --- | --- |
| `/` | Leads to the page that explains, `/app/about`, which leads to the three below. |
| `/app/` | The splitter and its page: the app as a user has it, and `/app/#analyst` with what an analyst reads beside it. Each operation there leads to its page of the specification. |
| `/spec/` | The explorer of the suite, served with its API. Its Runs page runs every case, of the suite or of one module, and tells each as it is run. |

The cases are run against a splitter of their own, which nothing else reaches: a run begins by putting the system back in a seed, and whoever is learning in the app would lose what they did at the first case. That splitter has its fault, since a run is there to find something; `SPLITTER_FAULT=no` starts it without. What is at the address only passes each request on to the server its path names ([`example/training.ts`](example/training.ts)): the splitter and the explorer are what they are alone.

## How a case runs

|  |  |
| --- | --- |
| **Given** | The Background: the database is put in a seed, and who calls is signed in. |
| | The state is observed: `_.before`. [What of it](doc/derived.md#what-a-case-observes), and by which mechanism, is the run's to say: [two runs](#two-runs). |
| **When** | The operation is called once, through the front door, with the input. What it started and did not wait for is waited for. |
| **Then** | The state is observed again: `_.after`. |
| an example | Every precondition held before the call · the answer has the status said, and is of the type said, when the operation names one: a text is not a number there, nor true or false · every postcondition holds |
| a counterexample | Its input is of the operation's type, unless it is `for` that type, on purpose · the precondition it is `for` did not hold, and every other did (one that a condition gives is not asked the second: who violates a condition, somebody not signed in say, violates more) · it is refused with the status and the code said, as the type refusals have |

Nothing is instrumented: a precondition is never *made* to hold. A case chooses its Background, and what is checked is that the preconditions are what the case says they are.

**[A scenario](doc/suite.md#a-scenario-specificationscenariosnameyml) is a user journey**: what somebody does with the system, call after call, and what they find, from one Background, set once. It says the journey first, in words, a line each (`When …`, `Then …`), for somebody to say whether it is the right one; and after it what each line is, formally, in one list: the operation a `When` calls, the formaldef of a `Then`. Each step is a case where the journey has arrived, called from the state the step before left, and checked as a case is. A `Then eventually` is asked of the state observed again and again until it holds or its time has passed; and what triggers the operation a step calls is asked of the state before the call. A scenario stops at its first step that fails.

### Two runs

| | Checks | Observes |
| --- | --- | --- |
| **complete** | Every clause that has a formaldef, `(+)` included. | [What each case reads](doc/derived.md#what-a-case-observes), by every mechanism it reads it through: the front door, as who calls and as whoever looks on, and the database. |
| **fast** (`--fast`) | What must hold: every clause but those marked `(+)`, which it tells. | Through the front door alone, [what each case reads](doc/derived.md#what-a-case-observes), as narrowly as it is named: an item by the route that tells it alone, where the state says one. What the configuration's `atRest` asks of the database is still asked. |

The fast run is the system as a black box: it passes whatever the schema is, so it is the one that must stay as it is when the system is rebuilt inside. It is as long as what its cases touch, and not as the system is large: an operation that reads one item, `board(input.id).name`, has its cases ask for that board, not for every board. A clause that reads the database is checked in the complete run only, and [says so](doc/suite.md#an-operation-specificationmoduleoperationsoperationyml-and-an-observation-beside-it).

## Public interface

A command, a notation, and an image.

### The command

```sh
opspicy                              # says how it is used; so do --help, -h, and `help [explorer|serve]`
opspicy <suite>                      # runs the suite of that directory: `opspicy .` runs this one
opspicy [<suite>] --check            # reads it, and says what cannot be read, a case whose input is not of its type among it: no system needed
opspicy [<suite>] --fast             # the fast run
opspicy [<suite>] --fuzzed           # also the counterexamples made from the type of each input
opspicy [<suite>] --scenarios        # the scenarios alone: user journeys, each step from the state the one before left
opspicy [<suite>] --report=<file>    # also writes what the run decided, as JSON, for the explorer
opspicy explorer [<suite>] [--report=<file>] [--out=explorer.html] [--name=<name>] [--version=<version>] [--runner=<command>]
                                     # the wiki of the suite, one standalone HTML file, offline
opspicy serve [<suite>] [--report=<file>] [--name=<name>] [--version=<version>] [--runner=<command>] [--host=127.0.0.1] [--port=8080]
                                     # the same wiki, served read-only, re-read when the suite changes
opspicy serve [<suite>] --api …      # the same, and it runs what its page asks: on this machine only
  … --allow-api-on-any-host          # with --api, on any address too: for a container, whose database is meant to be emptied
opspicy upgrade [<suite>]            # rewrites a suite of an earlier opspicy, in place: CHANGELOG.md says what changed
opspicy --version                    # the version, and so does -v
```

Given options only, the suite is the directory it is run in: `opspicy --check` reads that one. Each sub-command says how it is used, `opspicy serve --help`.

There are three ways to have it, and it is the same command in each:

| | |
| --- | --- |
| The package | `npm install -g @enspirit/opspicy`, or beside a suite as a development dependency; `npx @enspirit/opspicy` installs nothing. It holds JavaScript: Node refuses to run TypeScript under a `node_modules`, so the sources are compiled when the package is made ([`build.ts`](build.ts)), and then only. |
| A checkout | [`bin/opspicy`](bin/opspicy), after `npm ci`. Node runs the TypeScript files of [`src/`](src/) as they are. |
| [The image](#the-image) | On its path, where Node runs the TypeScript files too. |

Which files it runs is decided in one place, [`bin/entry.js`](bin/entry.js): the sources where they are and Node runs them, the compiled files otherwise.

What of the suite is run, and how much of it is told, is asked through the environment:

| | |
| --- | --- |
| `O=expenses` | Only the operations whose name, file or route holds that text: `O=AddExpense`, `O=expenses/`, `O=/api/expenses`. |
| `METHOD=DELETE` | Only those entered by that method. |
| `CASE=blank` | Only the cases whose `when` holds that text. |
| `ROBUST=no\|only\|generated\|fuzzed` | Only the examples; only the counterexamples; only those the conditions give; only those [made from the type of each input](doc/suite.md#the-counterexamples-a-type-gives), which are then made. |
| `FUZZED=yes` | Also the counterexamples made from the type of each input, with the cases the suite says: an attribute left out, a value of another kind, a constraint broken. They are many, and made when asked only; `--fuzzed` says the same. |
| `SCENARIO=mailbox` | Only [the scenarios](doc/suite.md#a-scenario-specificationscenariosnameyml) whose name or file holds that text, and no case; `--scenarios` runs them all, alone. A run of the whole suite takes them after its cases, and one narrowed to some cases takes none. |
| `FAILFAST=yes` | Stops at the first case that fails, or the first scenario. |
| `FAST=yes` | [The fast run](#two-runs); `--fast` says the same. |
| `LOG_LEVEL=DEBUG` | Also shows, under each case, the Background it was set in, then what it sent and what it was answered. `TRACE` adds everything around, in a line each and in the order it happened: each wait for the server to be at rest, who signed in, and what each route of the state told whom, before and after: what a case asked of the system to be judged. Each of these lines begins with how long that step took: putting the database in the seed, a wait, a call. What the runner sends and is answered to sign an actor in is never shown; a case that is itself a sign-in is shown as any case is. `WARN` tells only the cases that fail. |

They combine: `O=expenses ROBUST=no FAILFAST=yes LOG_LEVEL=DEBUG`. What is not understood stops the run before anything is called: `ROBUST=maybe`, a `LOG_LEVEL` that is none of `WARN`, `INFO`, `DEBUG` and `TRACE`, a flag the command does not have, a second directory. So does asking for what no case is, nor any scenario. A run that was narrowed says so in its last lines.

It answers 0 when every case that was run passes, and every step of every scenario, 1 when one does not, and 2 when nothing could be run, with a sentence saying why and before any case is: the suite cannot be read; it has no `config.ts`, or one that fails; the configuration does not say the database may be emptied; the report cannot be written where it is asked; the database or the system does not answer. The system is asked once for that, `GET` on its front door, whatever it answers.

A system that stops answering during the run is not that: each case then could not be run, which is a case that does not pass.

### The image

`enspirit/opspicy`, on Docker Hub: Node, `opspicy`, and `tsc` with Node's types. Its directory is `/suite`.

| Tag | Is |
| --- | --- |
| `0.8.0` | The version tagged `v0.8.0`: the image of that commit, as it was tested. Name one of these. |
| `latest`, `sha-<commit>` | The main branch, and one commit of it. |

**As a tool**, on a suite that is mounted:

```sh
docker run --rm -v "$PWD":/suite:ro enspirit/opspicy:0.8.0 opspicy --check
docker run --rm -v "$PWD":/suite:ro enspirit/opspicy:0.8.0 tsc -p .          # type-checks its config.ts
docker run --rm -v "$PWD":/suite enspirit/opspicy:0.8.0 opspicy explorer --out=explorer.html
docker run --rm -v "$PWD":/suite:ro -p 127.0.0.1:8080:8080 enspirit/opspicy:0.8.0 opspicy serve --host=0.0.0.0
```

The last one is read-only: `--api` is offered on the machine the server runs on, which a container is not. With `--allow-api-on-any-host` it is offered from the container too, for a stack whose database may be emptied: [the explorer's API](doc/explorer.md#served-with---api).

**As the base of a suite's image**, where the system is reached: on the network of its stack, say.

```dockerfile
FROM enspirit/opspicy:0.8.0
COPY . /suite
CMD ["tail", "-f", "/dev/null"]   # it sleeps, and `opspicy` is run in it
```

A suite's `config.ts` imports its type from where the image has it, `/opt/opspicy/src/configuration.ts`, and nothing else: [`example/suite/`](example/suite/) is written that way, with the `tsconfig.json` that checks it.

### A suite

A directory: a `config.ts`, which says how the suite meets the system, and a `specification/`, which says everything else, by module.

```
config.ts
specification/
  system.yml  agents.yml                                         the system, and its modules, in order
  world.yml   backgrounds.yml                                    testing
  <module>/   state.yml  predicates.yml  functions.yml  conditions.yml  types.elo
    operations/<Operation>.yml                                   the specification
    observations/<Observation>.yml
  scenarios/<name>.yml                                           user journeys: chains of operations
```

Everything it says is a **citizen**: a name, a description, and for some a formaldef. **[`doc/suite.md`](doc/suite.md) is the reference**: [the metamodel](doc/suite.md#the-metamodel-citizens), [an operation's file](doc/suite.md#an-operation-specificationmoduleoperationsoperationyml-and-an-observation-beside-it), [what a formaldef reads](doc/suite.md#a-formaldef), [the files at the root, one section each](doc/suite.md#the-files-at-the-root-one-file-one-section), [what a module says](doc/suite.md#what-a-module-says-stateyml-predicatesyml-functionsyml-conditionsyml-typeselo), and [the configuration](doc/suite.md#the-configuration-configts).

### The explorer

A wiki of a suite, as one HTML document that fetches nothing: the specification, and the last run of each operation when there is a report of one. A reader searches it, opens a formaldef at a click, follows a name in Elo to the citizen it names, takes notes that become one review file, and, where the document is served with `--api`, runs one case, every case of the suite or of a module with each told as it is run, or calls an operation by hand.

**[`doc/explorer.md`](doc/explorer.md) is its reference**: its pages, [the notes and the review file](doc/explorer.md#notes-and-the-review-file), [calling an operation](doc/explorer.md#calling-an-operation), [running a case](doc/explorer.md#running-a-case), [the API](doc/explorer.md#served-with---api), and what the document says to its own script.

**[`doc/derived.md`](doc/derived.md) is where every rule opspicy derives a category by is written**, apart from what a suite says: which counterexamples a condition gives, what a gap is, what the fast run leaves out, the kind of a type, the result of an operation, what is masked. A rule that is not there is not one opspicy follows.

## Depends on

| | |
| --- | --- |
| Node.js 22.18 or later | It runs the TypeScript files directly: from a checkout and in the image, nothing is compiled. |
| `@enspirit/elo`, `luxon` | What a formaldef is written in, and the types; the dates Elo computes with. |
| `highlight.js`, `@enspirit/highlightjs-elo` | Elo as the explorer shows it: the grammar is Elo's own, applied when the document is written, so the page carries neither. |
| `@enspirit/elo-form` | The form an operation is called with, in the explorer: Elo's own contrib, whose standalone script and style a document is written with. |
| `yaml`, `pg` | Reading the files; reading what the database shows of the state. |
| `typescript`, `@types/node` (development, and in the image) | Type-checking opspicy itself, and compiling the package; in the image, type-checking a suite's `config.ts`. Who installs the package downloads neither. |
| `playwright-core` (development) | Drives the installed Chrome in the browser tests; downloads no browser. |
| [dbagent](https://github.com/enspirit/dbagent), PostgreSQL (of a suite that wants them) | `dbagent(url)` sets a Background by installing a seed, and `noKeyHeld` reads PostgreSQL's advisory locks: both are handed to a `config.ts`, which may do without. |

## Must not

1. **Know the system it runs against.** No route, no name of a variable, no shape of an answer but what the configuration tells it.
2. **Act on the system but through its front door**, and through what the configuration gives it to set a Background.
3. **Write the database.** It is opened to read and nothing else.
4. **Make a precondition hold.** A case that does not start where it says it does is a finding, not something to arrange.
5. **Pass what it did not check.** A sentence with no formaldef is reported as told; an operation that does not say its transition (no `DomPre` or no `DomPost`), a `ReqPre` nothing violates and an operation nothing shows are reported as gaps.

## Harness

```sh
npm ci
npm run typecheck      # everything, example/splitter.ts included
npm test               # needs neither a system nor a browser
npm run test:browser   # needs Chrome: the one installed, or the executable CHROME names
npm run test:package   # needs the registry: installs what would be published, and runs it
```

| What | Is held by |
| --- | --- |
| What reads a suite ([`notation`](src/notation.ts), [`citizens`](src/citizens.ts), [`modelling`](src/modelling.ts), [`words`](src/words.ts), [`lines`](src/lines.ts), [`reading`](src/reading.ts), and [`files`](src/files.ts) on a directory made for the test), names ([`naming`](src/naming.ts)), says what a state variable is and which covers which ([`variables`](src/variables.ts)), what a formaldef reads of them ([`reach`](src/reach.ts)), plans ([`planning`](src/planning.ts), and what a case observes: [`observing`](src/observing.ts)), chooses what is run ([`selecting`](src/selecting.ts)), judges ([`judging`](src/judging.ts)) and tells ([`report`](src/report.ts), [`report-file`](src/report-file.ts)) | Pure, and tables of cases with no server and no mock: [`test/`](test/). |
| What sets a Background, calls and observes ([`world`](src/world.ts), [`observing`](src/observing.ts), [`running`](src/running.ts)), and the command | Cases run over the wire against a keeper of boards, [`test/boards/`](test/boards/), started in the test's own process: a small real server, and the suite that specifies it. What is asked of a database is held as the statements it is asked: no test has one. |
| The example | [`test/example.test.ts`](test/example.test.ts): the suite of [`example/`](example/) reads, and a run of it against the splitter finds its one fault when it is started with it, and nothing else; nothing at all when it is not. [`test/example-page.test.ts`](test/example-page.test.ts): the page of the splitter says each clause of the suite in its words, and judges every case of it as a run does. [`test/browser/splitter.test.ts`](test/browser/splitter.test.ts): the page as a member has it, in a Chrome. [`test/example-training.test.ts`](test/example-training.test.ts) and [`test/browser/training.test.ts`](test/browser/training.test.ts): the example at one address, the app under `/app/` and its explorer under `/spec/`, where every case is run and the app loses nothing to it. |
| What writes the explorer ([`src/explorer/`](src/explorer/)) and what its API answers | The same: pure for the document, over the wire for the API. |
| What the page's script decides: what a search finds and in what order, the review file, what a call sends and the command that says it ([`src/explorer/script/`](src/explorer/script/)) | `test/script*.test.ts`, which read the script as the page does; the copied command is run through a shell, with a stand-in for `curl`. |
| What the script does to the page | [`test/browser/`](test/browser/): a headless Chrome, driven with `playwright-core`, on the document opened by `file://` as it is used, and served with its API. They **fail** with a sentence saying so when there is no Chrome, never pass unchecked. |
| Which files the command runs, and what it hands them ([`bin/entry.js`](bin/entry.js)) | A table of cases: [`test/launcher.test.ts`](test/launcher.test.ts). |
| The package | [`test/package/`](test/package/): `npm pack`, `npm install` of that file in a directory outside the checkout, then the `opspicy` npm put there, on the suite of the keeper of boards: `--check`, `explorer`, `serve`, a run against the keeper, and a `config.ts` type-checked against what the package declares. |
| The image | CI builds it, type-checks the example's suite in it and runs it there. |
| What these documents link to | [`test/links.test.ts`](test/links.test.ts): every link, and every heading one names, exists. |

CI ([`.github/workflows/test.yml`](.github/workflows/test.yml)) runs all of it on Node 22.18 and 24, then pushes the image from the main branch and from a version tag.

To release: the version in `package.json`, and in the examples of this document, pushed to the main branch; then, once CI has pushed the image of that commit, a tag `v` + that version. CI refuses a tag that names another version, and gives the image of the commit its version: it is not built again.

The package is published by hand, from a checkout of that tag: `npm ci`, `npm run test:package`, then `npm publish`, which builds `dist/` first and publishes for everybody, as the manifest says. CI does not: it holds no token of npm.

## Status

> **In flight:** nothing.

One suite uses it: [the operations of saras](https://github.com/enspirit/saras/tree/main/tests/operations).

What the notation cannot say yet:

- **One call per case, and a chain of them per [scenario](doc/suite.md#a-scenario-specificationscenariosnameyml).** A scenario says its journey in sentences of its own, each with a formal part of its own: no sentence takes a parameter, none is taken from a case of an operation, and a sentence is a line. A step is a call: nothing is found with no call before it. And what is found `eventually` holds at the end of a wait: that something holds all along one is not said.
- **One precondition violated per counterexample**, so the order of two refusals is said nowhere.
- **What is answered is its status and its body.** A cookie cleared, a header set, a file that is neither JSON nor text: told only.
- **A member is checked where a type says what there is.** Elo's checker reads a formaldef under the types of the suite, and only a member that no type has is told: what may be `null` and is read as if it were not is left to the run. What a function is given has no type, so `withId(expenses, 1).amout` is read, and gives nothing.
- **A key is said of what the operation is given**: one item, or each of a list, `board(input.ids)`. An item that only the state names (the first board, the boards of the requester, who shared the expense that is taken back) is read as any of them, which is every item: `boards(*)`.
- **A view is compared whole where nothing else is read through it.** `seenBy.admin == old.seenBy.admin` and `db == old.db` compare what was told and shown. In a formaldef that also names an item, a predicate or a function (`board(1)`, `seesBoard(1)`), a view holds what reads it too, and two are never the same: such a formaldef compares the states it means, `seenBy.admin.boards == old.seenBy.admin.boards`.
- **A predicate or a function is said in Elo, which decides and does not ask.** What a formaldef reads was observed before it is decided: neither can call the system.
- **What a module says is known to every module**: a condition by its sentence, a state, a predicate, a function and a type by their name. The directory says where a word is at home, not who may say it. The same words written elsewhere with a formaldef of their own make that file unreadable, and the same words written with none take the formaldef silently.
- **A trigger is told.** `ReqTrig` says when an operation is performed without being asked, and one call shows nothing of it. It may say its formaldef, which is read, and checked where a step of a scenario says it is `triggered by` it, of the state the step before left; no case checks it: that the postcondition of the operation that leaves the state so implies it is for a reader to see, in the same state variables.
- **An agent is who calls.** What performs an operation without being asked (the server on its clock, say) has no entry to call, and is not an agent of `agents.yml`.
- **An operation with no example gets no counterexample from a condition**, which gives its first example to who violates it. And one written by hand does not stand in for it: who is not signed in violates more than the one precondition a counterexample is `for`. So that such an operation refuses a visitor is shown by no case.
- **`PATCH` is not a method an `entry` says.**
- **A type that is one of several is tried in their order.** Under `Int|String`, `"12"` is refused as a text given for a number; under `String|Int` it is a text.
- **Elo has no pattern**: "is an address" is approximated.
- **A Background is what the configuration's `background` sets**, by its name. `dbagent(url)` puts the database in a seed; what else a case starts from (a mail server, a queue) is the configuration's to put back there too, before or after it, or it stays as the case before left it. opspicy hands it nothing for that.
- **`atRest` looks at the database.** Work a system starts without leaving a trace there is not waited for.

What the runner does not do yet:

- **"Nothing changed" is said of what was observed.** A requester whom every route of the state refuses is told nothing, before and after: where nothing is read in the database (the fast run) and nobody looks on, a counterexample called by them shows that it is refused as said, and nothing of what the call left. A clause that names `seenBy.<actor>` has somebody look on. Nothing else is checked: a call that changes what no clause names is not a finding, in either run.
- **The database is read where a clause reads it.** The complete run looks in the database at what the clauses read, and the fast run at nothing behind the front door.
- **A mechanism is the front door or the database.** What else shows the state of a system (a mailbox, a queue, a file) is not observed.
- **A column is an attribute of the same name, or the one the state says it is** (`filter_json: filter`), as a formaldef reads it. A formaldef still reads a row by its columns, `db.board(1).filter_json`, and a column holds what the table holds, which need not be what the front door tells of that attribute.
- **A call has no time limit of its own**, nor a question asked of the database: a system that hangs holds a case for as long as Node waits.
- **An origin is a case's own within one run.** Given an `originHeader`, two runs may call from the same origins, and whoever looks on calls from the requester's.
- **A cookie is kept until it is taken back by name**: when it expires is not read.
- **`atRest` needs a `database`**, and is not waited for without one. It is waited for after any call that is not a `GET` and was not refused.
- **Gaps are not told at `LOG_LEVEL=WARN`**, and asking for one operation that has no case answers that nothing was run, without its gap.
- **Notes and the target of calls are kept by the name of the specification**, its directory's when `--name=` says none: two suites both in a `tests/operations`, opened as files in one browser, share them. Name each.
- **The API of a served explorer answers any program of the machine it is on**, not only the page it gave: it tells a page of another site from its own, and nothing more.
- **At `TRACE`, the path of the call that signs somebody in is shown**: a configuration that signs in by an address holding a token shows it there.

## Licence

[MIT](LICENSE). A document the explorer writes has inside it DM Sans, under the [SIL Open Font License](src/explorer/fonts/OFL.txt), and elo-form with Elo and Luxon, each MIT. The package holds the font too, with that licence beside it.
