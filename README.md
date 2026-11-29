# opspicy

**Specifies the operations of a system by their clauses, and runs them.**

A system does things when it is asked to: it takes an expense back, invites a member, sends a reply. Each is an *operation*, and opspicy specifies one per file, in the terms of [KAOS](https://en.wikipedia.org/wiki/KAOS_(software_development)): the transition the operation makes, from what was not there to what is (`DomPre`, `DomPost`), and what the rules demand of it, every constraint on what it is given and what it makes (`ReqPre`, `ReqPost`), as sentences. [Which is which](doc/suite.md#dom-and-req-the-transition-and-the-rules) is the one thing to get right. A sentence is checked when it has a formal definition, its *formaldef*: an expression in [Elo](https://elo-lang.org), true or false of what can be observed before and after one call.

```yaml
name: RemoveExpense
description: A member takes back an expense they paid, as if it had never been.
agent: Member
entry: DELETE /api/expenses/:id
input: ExpenseId
controls: [expense(input.id), balances(*).balance]
DomPre:
  - (x) the expense is kept: expense(input.id) != null
DomPost:
  - (x) the expense is kept no more: expense(input.id) == null
ReqPre:
  - (x) the requester is signed in
  # Of an expense that is kept: of one that is not, the DomPre says it.
  - (x) the requester paid it: expense(input.id) == null || expense(input.id).paidBy == me
ReqPost:
  - (x) the balances still sum to zero: balanced
  - (x) each who shared it, the payer aside, owes their share less, to the cent: >-
      let e = old.expense(input.id), n = count(e.sharedBy) in
      all(e.sharedBy, w ~> w == me || abs((owed(w) - old.owed(w)) * n - e.amount) < n)
examples:
  - when: Ann takes back the groceries
    given: test/base, as ann
    input: { id: 1 }
    then: 204
    and:
      - nobody owes Ann any more, and Ann owes Bob for the taxi: owed('ann') == -600 && owed('bob') == 600 && owed('cy') == 0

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

It is one operation of [the example](#try-it), a splitter of a group's shared expenses. What it `controls` is said in [state variables](doc/suite.md#state-variables): one expense, by what it is given, and the balance of whoever has one. That no other expense is touched is then held by every run, and no clause has to say it.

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
node example/splitter.ts &                                      # the system, on http://127.0.0.1:4000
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
  ✓ counterexample: the amount is nothing  — for its type, ExpenseGiven
  ✓ counterexample: it is shared with somebody out of the group  — for "it is shared among the group"
  ✓ counterexample: called as visitor  — for "the requester is signed in"  [from a condition]
```

Its four specifications are small. Each operation says first the transition it makes, one `DomPre` and one `DomPost` (an expense is not kept, then it is), then what the rules demand of it, which is more than what one call changes: the balances of the group always sum to zero, a member pays back no more than they owe nor to somebody who is owed less, and only who paid an expense takes it back.

| | Its transition | What the rules demand of it |
| --- | --- | --- |
| [`AddExpense`](example/suite/specification/expenses/operations/AddExpense.yml) | The expense is not kept yet; then it is. | Shared among the group; an amount above zero, which its type says, `Int(c \| c > 0)`, and a counterexample `for` the type shows refused. It is as given; each who shares it owes their share more, to the cent; another member sees it too. It controls that expense, the balance of who pays and that of each who shares it, `balance(input.sharedBy).balance`: that no other expense is touched, and nobody else's balance moves, no clause has to say. |
| [`SettleUp`](example/suite/specification/expenses/operations/SettleUp.yml) | The requester has a debt; then a smaller one. | The requester owes at least the amount, and whom it is paid to is owed at least that much: constraints on the state, not on the input. Both balances move by exactly that much. It controls those two balances and nothing else, `balance(me).balance` and `balance(input.to).balance`: that no expense is made, and nobody else's balance moves, no clause has to say. |
| [`RemoveExpense`](example/suite/specification/expenses/operations/RemoveExpense.yml) | The expense is kept; then it is not. | Only who paid it, and who shared it owes their share less. It controls that expense, `expense(input.id)`, and the balances: whose moves is the expense's to say, not what the operation is given. |
| [`ListBalances`](example/suite/specification/expenses/observations/ListBalances.yml) | None: an observation makes no transition. | What it tells is the state, and sums to zero. |

The splitter has one fault, on purpose: an amount that does not split evenly leaves a cent over, which nobody is made to owe. Its answer is right, and so is every share, to the cent: only the sum of the balances shows it, and only on an uneven split, which is what a run finds. Then, to read the suite rather than its files:

```sh
bin/opspicy example/suite --report=last.json                    # the same run, kept
bin/opspicy explorer example/suite --report=last.json           # writes explorer.html: open it
bin/opspicy serve example/suite --report=last.json --api        # http://127.0.0.1:8080, and it runs what its page asks
```

## How a case runs

|  |  |
| --- | --- |
| **Given** | The Background: the database is put in a seed, and who calls is signed in. |
| | The state is observed: `_.before`. [What of it](doc/derived.md#what-a-case-observes), and by which mechanism, is the run's to say: [two runs](#two-runs). |
| **When** | The operation is called once, through the front door, with the input. What it started and did not wait for is waited for. |
| **Then** | The state is observed again: `_.after`. |
| an example | Every precondition held before the call · the answer has the status said, and is of the type said, when the operation names one: a text is not a number there, nor true or false · every postcondition holds · everything that changed is something the operation [controls](doc/derived.md#what-an-operation-may-change), as narrowly as it says: `board(7).name`, whoever saw it change · an observation, and any route entered by `GET`, changed nothing. |
| a counterexample | Its input is of the operation's type, unless it is `for` that type, on purpose · the precondition it is `for` did not hold, and every other did (one that a condition gives is not asked the second: who violates a condition, somebody not signed in say, violates more) · it is refused with the status and the code said, as the type refusals have · **nothing changed**: every state variable that was observed is as it was, through the front door and in the database. |

Nothing is instrumented: a precondition is never *made* to hold. A case chooses its Background, and what is checked is that the preconditions are what the case says they are.

### Two runs

| | Checks | Observes |
| --- | --- | --- |
| **complete** | Every clause that has a formaldef. | Every [state variable](doc/suite.md#state-variables), whole, by every mechanism that shows it: the front door, as who calls and as whoever looks on, and the database. What changed is held against what the operation controls everywhere. |
| **fast** (`--fast`) | What must hold: every clause but those marked `(+)`, which it tells. | Through the front door alone, [what each case reads and what its operation controls](doc/derived.md#what-a-case-observes), as narrowly as they are named: an item by the route that tells it alone, where the state says one. "Nothing changed" and what an operation may change are then said of that. What the configuration's `atRest` asks of the database is still asked. |

The fast run is the system as a black box: it passes whatever the schema is, so it is the one that must stay as it is when the system is rebuilt inside. It is as long as what its cases touch, and not as the system is large: an operation that says what it controls of one item, `controls: [board(input.id).name]`, has its cases ask for that board, not for every board. A clause that reads the database is checked in the complete run only, and [says so](doc/suite.md#an-operation-specificationareaoperationsoperationyml-and-an-observation-beside-it).

## Public interface

A command, a notation, and an image.

### The command

```sh
opspicy                              # says how it is used; so do --help, -h, and `help [explorer|serve]`
opspicy <suite>                      # runs the suite of that directory: `opspicy .` runs this one
opspicy [<suite>] --check            # reads it, and says what cannot be read: no system needed
opspicy [<suite>] --fast             # the fast run
opspicy [<suite>] --report=<file>    # also writes what the run decided, as JSON, for the explorer
opspicy explorer [<suite>] [--report=<file>] [--out=explorer.html] [--name=<name>] [--version=<version>] [--runner=<command>]
                                     # the wiki of the suite, one standalone HTML file, offline
opspicy serve [<suite>] [--report=<file>] [--name=<name>] [--version=<version>] [--runner=<command>] [--host=127.0.0.1] [--port=8080]
                                     # the same wiki, served read-only, re-read when the suite changes
opspicy serve [<suite>] --api …      # the same, and it runs what its page asks: on this machine only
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
| `ROBUST=no\|only\|generated` | Only the examples; only the counterexamples; only those the conditions give. |
| `FAILFAST=yes` | Stops at the first case that fails. |
| `FAST=yes` | [The fast run](#two-runs); `--fast` says the same. |
| `LOG_LEVEL=DEBUG` | Also shows, under each case, the Background it was set in, then what it sent and what it was answered. `TRACE` adds everything around, in a line each and in the order it happened: each wait for the server to be at rest, who signed in, and what each route of the state told whom, before and after: what a case asked of the system to be judged. Each of these lines begins with how long that step took: putting the database in the seed, a wait, a call. What the runner sends and is answered to sign an actor in is never shown; a case that is itself a sign-in is shown as any case is. `WARN` tells only the cases that fail. |

They combine: `O=expenses ROBUST=no FAILFAST=yes LOG_LEVEL=DEBUG`. What is not understood stops the run before anything is called: `ROBUST=maybe`, a `LOG_LEVEL` that is none of `WARN`, `INFO`, `DEBUG` and `TRACE`, a flag the command does not have, a second directory. So does asking for what no case is. A run that was narrowed says so in its last lines.

It answers 0 when every case that was run passes, 1 when one does not, and 2 when nothing could be run, with a sentence saying why and before any case is: the suite cannot be read; it has no `config.ts`, or one that fails; the configuration does not say the database may be emptied; the report cannot be written where it is asked; the database or the system does not answer. The system is asked once for that, `GET` on its front door, whatever it answers.

A system that stops answering during the run is not that: each case then could not be run, which is a case that does not pass.

### The image

`enspirit/opspicy`, on Docker Hub: Node, `opspicy`, and `tsc` with Node's types. Its directory is `/suite`.

| Tag | Is |
| --- | --- |
| `0.4.0` | The version tagged `v0.4.0`: the image of that commit, as it was tested. Name one of these. |
| `latest`, `sha-<commit>` | The main branch, and one commit of it. |

**As a tool**, on a suite that is mounted:

```sh
docker run --rm -v "$PWD":/suite:ro enspirit/opspicy:0.4.0 opspicy --check
docker run --rm -v "$PWD":/suite:ro enspirit/opspicy:0.4.0 tsc -p .          # type-checks its config.ts
docker run --rm -v "$PWD":/suite enspirit/opspicy:0.4.0 opspicy explorer --out=explorer.html
docker run --rm -v "$PWD":/suite:ro -p 127.0.0.1:8080:8080 enspirit/opspicy:0.4.0 opspicy serve --host=0.0.0.0
```

The last one is read-only: `--api` is offered on the machine the server runs on, which a container is not.

**As the base of a suite's image**, where the system is reached: on the network of its stack, say.

```dockerfile
FROM enspirit/opspicy:0.4.0
COPY . /suite
CMD ["tail", "-f", "/dev/null"]   # it sleeps, and `opspicy` is run in it
```

A suite's `config.ts` imports its type from where the image has it, `/opt/opspicy/src/configuration.ts`, and nothing else: [`example/suite/`](example/suite/) is written that way, with the `tsconfig.json` that checks it.

### A suite

A directory: a `config.ts`, which says how the suite meets the system, and a `specification/`, which says everything else, by area.

```
config.ts
specification/
  system.yml  agents.yml  state.yml                              the system
  areas.yml   and a directory per area, below                    the specification
  world.yml   backgrounds.yml                                    testing
  _shared/        predicates.yml  functions.yml  conditions.yml  types.elo
  <area>/         predicates.yml  functions.yml  conditions.yml  types.elo
    operations/<Operation>.yml
    observations/<Observation>.yml
```

Everything it says is a **citizen**: a name, a description, and for some a formaldef. **[`doc/suite.md`](doc/suite.md) is the reference**: [the metamodel](doc/suite.md#the-metamodel-citizens), [an operation's file](doc/suite.md#an-operation-specificationareaoperationsoperationyml-and-an-observation-beside-it), [what a formaldef reads](doc/suite.md#a-formaldef), [the files at the root, one section each](doc/suite.md#the-files-at-the-root-one-file-one-section), [what an area says](doc/suite.md#what-an-area-says-predicatesyml-functionsyml-conditionsyml-typeselo), and [the configuration](doc/suite.md#the-configuration-configts).

### The explorer

A wiki of a suite, as one HTML document that fetches nothing: the specification, and the last run of each operation when there is a report of one. A reader searches it, opens a formaldef at a click, follows a name in Elo to the citizen it names, takes notes that become one review file, and, where the document is served with `--api`, runs one case or calls an operation by hand.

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
| The example | [`test/example.test.ts`](test/example.test.ts): the suite of [`example/`](example/) reads, and a run of it against the splitter finds its one fault, and nothing else. |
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

- **One call per case.** That a new password opens the account, that a link is good once: each is shown by what the one call left in the state, or told.
- **One precondition violated per counterexample**, so the order of two refusals is said nowhere.
- **What is answered is its status and its body.** A cookie cleared, a header set, a file that is neither JSON nor text: told only.
- **A member is checked where a type says what there is.** Elo's checker reads a formaldef under the types of the suite, and only a member that no type has is told: what may be `null` and is read as if it were not is left to the run. What a function is given has no type, so `withId(expenses, 1).amout` is read, and gives nothing.
- **A key is said of what the operation is given**: one item, or each of a list, `board(input.ids)`. An item that only the state names (the first board, the boards of the requester, who shared the expense that is taken back) is read as any of them, and controlled as every item: `boards(*)`.
- **A view is compared whole where nothing else is read through it.** `seenBy.admin == old.seenBy.admin` and `db == old.db` compare what was told and shown. In a formaldef that also names an item, a predicate or a function (`board(1)`, `seesBoard(1)`), a view holds what reads it too, and two are never the same: such a formaldef compares the states it means, `seenBy.admin.boards == old.seenBy.admin.boards`.
- **A predicate or a function is said in Elo, which decides and does not ask.** What a formaldef reads was observed before it is decided: neither can call the system.
- **What an area says is known to every area**: a condition by its sentence, a predicate, a function and a type by their name. The directory says where a word is at home, not who may say it. The same words written elsewhere with a formaldef of their own make that file unreadable, and the same words written with none take the formaldef silently.
- **A trigger is told.** `ReqTrig` says when an operation is performed without being asked, and one call shows nothing of it. It may say its formaldef, which is read and not checked: that the postcondition of the operation that leaves the state so implies it is for a reader to see, in the same state variables.
- **An agent is who calls.** What performs an operation without being asked (the server on its clock, say) has no entry to call, and is not an agent of `agents.yml`.
- **An operation with no example gets no counterexample from a condition**, which gives its first example to who violates it. And one written by hand does not stand in for it: who is not signed in violates more than the one precondition a counterexample is `for`. So that such an operation refuses a visitor is shown by no case.
- **`PATCH` is not a method an `entry` says.**
- **A type that is one of several is tried in their order.** Under `Int|String`, `"12"` is refused as a text given for a number; under `String|Int` it is a text.
- **Elo has no pattern**: "is an address" is approximated.
- **A Background is what the configuration's `background` sets**, by its name. `dbagent(url)` puts the database in a seed; what else a case starts from (a mail server, a queue) is the configuration's to put back there too, before or after it, or it stays as the case before left it. opspicy hands it nothing for that.
- **`atRest` looks at the database.** Work a system starts without leaving a trace there is not waited for.

What the runner does not do yet:

- **"Nothing changed" is said of what was observed.** A requester whom every route of the state refuses is told nothing, before and after: where nothing is read in the database (the fast run) and nobody looks on, a counterexample called by them shows that it is refused as said, and nothing of what the call left. A clause that names `seenBy.<actor>` has somebody look on. And the fast run looks at what a case reads and what its operation controls: what else a call changed, only the complete run sees.
- **The database is read whole or not at all.** It shows one row by its key as the front door tells one item, and no run asks it to yet: the complete run looks at everything, to say that nothing else changed, and the fast run at nothing behind the front door.
- **A mechanism is the front door or the database.** What else shows the state of a system (a mailbox, a queue, a file) is not observed.
- **A column is an attribute of the same name, or the one the state says it is** (`filter_json: filter`): to what changed, and to what an operation controls. A formaldef still reads a row by its columns, `db.board(1).filter_json`, and a column holds what the table holds, which need not be what the front door tells of that attribute.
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
