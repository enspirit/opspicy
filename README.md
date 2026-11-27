# opspicy

**Specifies the operations of a system by their clauses, and runs them.** An operation is one file: what it is (DomPre, DomPost) and what the rules demand of it (ReqPre, ReqPost), as sentences. A sentence is checked when it has a meaning: an expression in Elo, true or false of what can be observed before and after one call.

One responsibility: *read a suite of such files, run each case against a running system through its front door, and say what does not hold.*

It knows nothing of the system: a suite tells it where the front door is, how somebody signs in and how a Background is set, in its [`config.ts`](#the-configuration-configts). It is vendored here on its way to being a project of its own: nothing in it names this repository.

## How a case runs

|  |  |
| --- | --- |
| **Given** | The Background: the database is put in a seed, and who calls is signed in. |
| | The state is observed: `_.before`. |
| **When** | The operation is called once, through the front door, with the input. What it started and did not wait for is waited for. |
| **Then** | The state is observed again: `_.after`. |
| an example | Every precondition held before the call · the answer has the status said, and is of the type said · every postcondition holds · an observation, and any route entered by `GET`, changed nothing. |
| a counterexample | The precondition it is `for` did not hold, and every other did · it is refused with the status and the code said, as the type refusals have · **nothing changed**: every route of the state and every relation is as it was. |

Nothing is instrumented: a precondition is never *made* to hold. A case chooses its Background, and what is checked is that the preconditions are what the case says they are.

### Two runs

| | Checks | Reads |
| --- | --- | --- |
| **complete** | Every clause that has a meaning. | The routes of the state, and the relations of the database. |
| **fast** (`--fast`) | What must hold: every clause but those marked `(+)`, which it tells. | The routes of the state, and nothing behind the front door. "Nothing changed" is then said of the routes alone. |

The fast run is the system as a black box: it passes whatever the schema is, so it is the one that must stay as it is when the system is rebuilt inside. A clause that reads the database is checked in the complete run only, and [says so](#an-operation-specificationareaoperationsoperationyml-and-an-observation-beside-it).

## Public interface

A command, a notation, and an image to build a suite's image on.

```sh
node src/main.ts <suite>            # runs the suite of that directory
node src/main.ts <suite> --check    # reads it, and says what cannot be read: no system needed
node src/main.ts <suite> --report=<file>   # also writes what the run decided, as JSON, for the explorer
node src/explorer/build.ts <suite> [--report=<file>] [--out=explorer.html]   # the wiki of the suite, one standalone HTML file, offline
node src/explorer/serve.ts <suite> [--report=<file>] [--host=127.0.0.1] [--port=8080]   # the same wiki, served read-only, re-read per request
```

What of the suite is run, and how much of it is told, is asked through the environment:

| | |
| --- | --- |
| `O=boards` | Only the operations whose name, file or route holds that text: `O=CreateBoard`, `O=boards/`, `O=/api/boards`. |
| `METHOD=DELETE` | Only those entered by that method. |
| `CASE=blank` | Only the cases whose `when` holds that text. |
| `ROBUST=no\|only\|generated` | Only the examples; only the counterexamples; only those the conditions give. |
| `FAILFAST=yes` | Stops at the first case that fails. |
| `FAST=yes` | [The fast run](#two-runs); `--fast` says the same. |
| `LOG_LEVEL=DEBUG` | Also shows, under each case, what it sent and what it was answered. `TRACE` adds every call around it, in a line each: who signed in, and what each route of the state told whom, before and after. What is sent and answered to sign in is never shown. `WARN` tells only the cases that fail. |

They combine: `O=boards ROBUST=no FAILFAST=yes LOG_LEVEL=DEBUG`. What is not understood (`ROBUST=maybe`) stops the run before anything is called, and so does asking for what no case is. A run that was narrowed says so in its last lines.

It answers 0 when every case that was run passes, 1 when one does not, 2 when the suite cannot be read or run.

A suite is a directory. What it says is in its `specification/`, apart from how it is run, and by area: what an area says is beside its operations.

```
config.ts                       how the suite meets the system
specification/
  state.yml                     what is observed: the routes that tell, the relations behind them
  world.yml                     what the runner knows: who calls, and what they hold
  _shared/                      what every area says
    predicates.yml  functions.yml  conditions.yml  types.elo
  <area>/                       what one area says
    predicates.yml  functions.yml  conditions.yml  types.elo
    operations/<Operation>.yml      what changes the state
    observations/<Observation>.yml  what only reads it
```

Each of the four files may be absent, and so may `operations/` and `observations/`: an area may hold words that others say, and nothing of its own. Every directory of `specification/` is an area: one with none of the six keeps the suite from being read, and so does a file that is none of these, since it would be there and not read. What else a suite needs to run (how its Backgrounds are arrived at, its image) is beside `specification/`, and is not read.

An area is a place to find things, not a model of its own: [what an area says is known to every area](#status).

### An operation: `specification/<area>/operations/<Operation>.yml`, and an observation beside it

A route that only reads is an observation: specified the same way, with the same keys, in the `observations/` of its area. Filed there, it is checked to change nothing after every example, whatever the method it is entered by.

```yaml
operation: CreateBoard
agent: Member
entry: POST /api/boards
input: BoardGiven          # a type of a types.elo
output: Board

DomPost:
  - (x) the member has one more board, with this name: >-
      count(boards) == count(old.boards) + 1 && board(output.id).name == input.name
ReqPre:
  - (x) the requester is signed in                      # a condition: its meaning is in a conditions.yml
  - (x) it has a name: "!isBlank(input.name | '')"      # its meaning is its own
ReqPost:
  - ( ) the filter is kept reduced to the attributes we know   # told, not checked
  - (+) no other board is made, for anybody: count(db.boards) == count(old.db.boards) + 1   # in the complete run only

examples:
  - when: a member makes a personal board
    given: test/base, as member
    input: { name: Invoices, shared: false, filter: {} }
    then: 201
    and:
      - it is theirs alone: "!output.shared && !seenBy.admin.seesBoard(output.id)"

counterexamples:
  - when: the name is blank
    for: it has a name
    given: test/base, as member
    input: { name: "  " }
    then: 400 boards.nameRequired
```

| Key | Says |
| --- | --- |
| `operation`, `agent`, `description` | Its name; who performs it; what it is for. |
| `entry` | The method and the route. A `:name` in the route is taken from the input, and left out of what is sent. What is left is the body, as JSON, or the query of a `GET`. |
| `input`, `output` | The names of their types. The input of every example and the answer to it are checked against them. |
| `DomPre`, `ReqPre`, `DomPost`, `ReqPost` | Its clauses: a list of sentences. `a sentence: an Elo expression` gives one its meaning here. A sentence that is a [condition](#what-an-area-says-predicatesyml-functionsyml-conditionsyml-typeselo) takes its meaning there. One with neither is told and not checked, and the report says so. `ReqTrig` is told only. |
| `(x)`, `(+)`, `( )` | Before a sentence: `(x)` says its meaning decides it, `(+)` that it does in the complete run only, `( )` that it is told and has none. Said, it must be true: `(x)` or `(+)` on a sentence nothing gives a meaning, or `( )` on one that has a meaning, here or as a condition, and the file is not read. A sentence with no mark may be checked or told, never `(+)`: a clause that reads the database, itself or through a predicate or a function, says `(+)`, on a clause as on the `and` of an example. |
| `examples`, `counterexamples` | A case starts with `when`, and an empty line sets it apart from the one before: a file with none is not read. `when`, in a sentence · `given: <seed>, as <actor>` · `input`: data, or a text holding an Elo expression that gives it, from the state the call starts from · `then: <status>`, with the code of a refusal. |
| `for` | Of a counterexample: the precondition it violates, in the operation's own words. |
| `and` | Of an example: what it alone also shows, as clauses. |

### A meaning

An expression in [Elo](https://elo-lang.org) that is true or false, over the names of the moment it is said at. A precondition speaks of the state the call starts from, a postcondition of the state it reaches: the state has no prefix, and a postcondition reads what there was through `old`.

| | |
| --- | --- |
| `input`, `output` | What the operation is given, and what it answers. |
| `<state>` | The state at the moment of the clause, as the requester is told it by a route of `state.yml`; `null` where the route refuses them. |
| `<predicate>`, `<function>(…)` | A predicate or a function of the suite, said of the state at that moment: `signedIn`, `seesBoard(input.id)`, `board(output.id).name`. |
| `old.<state>`, `old.<function>(…)` | In a postcondition: the same, before the call. |
| `seenBy.<actor>.<state>`, `seenBy.<actor>.<function>(…)` | The same through somebody else's eyes; `old.seenBy.…` before the call. Naming an actor so signs them in for the case. |
| `db.<relation>` | A table of the database, as a list of rows: its key and the attributes `state.yml` names. Behind the front door, so it moves when the schema does: the clause that reads it is marked `(+)`, and the fast run does not check it. |
| `world` | What the runner knows: what `world.yml` says, `actors` among it, and `requester`: the name of who calls in the case, and what they sign in with. |
| `nothingChanged` | In a postcondition: everything observed is as it was before the call, for the requester and for whoever looks on. In the complete run, the relations too. |
| `_` | What was observed, whole: `_.input`, `_.output`, `_.before.<state>`, `_.after.<state>`, `_.world`. |

| Said | Reads |
| --- | --- |
| as a precondition | `input`, `world`, and the state before. Neither `output` nor `old`. |
| as a postcondition, or the `and` of an example | Everything. |
| as the `input` of a case | `world`, and the state before. |

A name that names nothing at its moment keeps the file from being read: a state misspelt, `output` in a precondition, a predicate or a function nobody said, a member of `old` or of `db` the suite does not have.

So does a member that no type has, where the suite says the type: of `input` and `output`, which are of the types the operation names; of a state that says its type; of a row of `db`, which has the columns `state.yml` reads. `board(output.id).nam`, `old.me.rol` and `any(seenBy.admin.members, m ~> m.emial == …)` are not read. What has no type is not checked: a state without one, `world`, what a function is given (`withId(boards, 1).nam` is read).

A member of something absent is `null`, not an error. `fetch(record, 'key')` reads a key that is not a name, and `fetch(record, [key])` one that is only known when the expression is applied.

### The state and the world: `state.yml`, `world.yml`

What the operations are said of. `state.yml` says what is observed:

| | |
| --- | --- |
| `state` | A name, and the `GET` route that tells it: `boards: GET /api/boards`. `-> Boards` after the route says the type of what it tells, one of a `types.elo`, and a meaning that misspells a member of it is then not read. |
| `relations` | A name, and the table, its key and the attributes read of it. |

`world.yml` says what the runner knows, and is what a meaning reads as `world`:

| | |
| --- | --- |
| `actors` | Who may call, by name, with what they sign in with: whatever the configuration's `signIn` uses. One with nothing is not signed in. |
| anything else | What the system told once and the runner is to know: a token a seed planted. `requester` is not for the file to say: it is who calls, in each case. |

### What an area says: `predicates.yml`, `functions.yml`, `conditions.yml`, `types.elo`

| | |
| --- | --- |
| `predicates.yml` | A **predicate** is a name for something true or false of the state at one moment, said once and read by name in every meaning: `- seesBoard(id): any(boards, b ~> b.id == id)`, or with nothing to give it `- administrator: me.role == 'admin'`. A list. |
| `functions.yml` | A **function** is a name for something read of the state, or of what it is given: `- board(id): find(boards, b ~> b.id == id)`, `- ids(things): map(things, thing ~> thing.id)`, or with nothing to give it `- administrators: filter(members, m ~> m.role == 'admin')`. A list. |
| `conditions.yml` | A **condition** is a sentence several operations say in the same words, with its meaning: `says`, `means`, and for some `violated: as <actor> -> <status> <code>`. Every operation that says the sentence then gets a counterexample: its first example, called by that actor. A list. |
| `types.elo` | The data exchanged, in the client's own types. A schema is closed: an attribute it does not name is a finding. A type is declared before it is used: `_shared/types.elo` is read first, then the areas in the order of their names. |

A predicate or a function reads the state, `db`, `world`, and other predicates and functions: never the input, the answer or `old`, which the meaning that names it gives it. So one definition serves `board(id)`, `old.board(id)` and `seenBy.admin.board(id)`. Each has a name of its own, whichever of the two it is.

The two are told apart by what they give, and the suite is not read where Elo knows better than the file: a predicate that gives something else than true or false, a function that is true or false. Where Elo cannot tell, which is of what nothing gives a type (`among(these, those)`), the file is believed.

### The configuration: `config.ts`

What is the system's own and not the notation's. The file imports a type and nothing else: what it needs at run time it is handed ([`src/configuration.ts`](src/configuration.ts)).

```ts
import type { Configure } from '<opspicy>/src/configuration.ts';

const configure: Configure = ({ env, dbagent, noKeyHeld }) => ({
  api: env('API'),
  mayEmptyTheDatabase: process.env.MAY_EMPTY_THE_DATABASE === 'yes',
  background: dbagent(env('DBAGENT')),
  database: env('DATABASE_URL'),
  signIn: async (browser, { email, password }) => { await browser.call('POST', '/login', { email, password }); },
  refusal: { type: 'Refusal', code: (body) => body?.code },
});
export default configure;
```

| | |
| --- | --- |
| `api` | The front door: an origin, with no path. |
| `mayEmptyTheDatabase` | Setting a Background empties the database: nothing is run where this is not true. |
| `background` | Sets the Background of a case, by the name of its seed. `dbagent(url)` asks [dbagent](https://github.com/enspirit/dbagent) to install it. |
| `signIn` | Signs an actor in, on their browser, with what `world.yml` gives them; throws when they cannot. |
| `refusal` | The type every refusal has, and the code it carries. |
| `database` | Optional: where the relations are read, and never written. |
| `originHeader` | Optional: the header a proxy tells the origin of a call by. Given one, each case calls from an origin of its own. |
| `atRest` | Optional: whether the system has nothing under way, asked of the database. `noKeyHeld` is true when no advisory lock is held. Waited for before a Background is set, and after a call that changed something. |

### The explorer

A wiki of a suite, in two parts that never mix: the **specification** (areas, operations with their clauses and cases, words, state, types: what the suite says, and nothing of a run) and the **tests** (the last run of each operation, its cases with what did not hold and its time, when there is a report of one). Each clause shows its **formaldef**, the Elo that decides it, folded: one by one, or every one from the sidebar. Each operation shows its input and its output, side by side, as the declarations of their types. Clauses, examples, counterexamples and the cases of a run are tables. Each area lists its operations, functions and predicates in three tables, and the Words page groups predicates and functions by area, as the files keep them. Elo and JSON are highlighted. One HTML document, whether it is written to a file or served: a page per operation, navigated by its address alone, searched by a small script.

It reads the suite's files and the report, and nothing else: no database, no stack, no front door. The report is what `--report=` writes: each case with what did not hold and its time. It keeps nothing of the wire, since a sign-in is sent with a password. The world is shown by its names only, since its values can be tokens.

The image runs the server as well: `docker run -v <suite>:/suite:ro -p 8080:8080 <image> node /opt/opspicy/src/explorer/serve.ts /suite --host=0.0.0.0`, with the report mounted beside it.

### The image

`FROM` the image of this directory, copy the suite, and run `node /opt/opspicy/src/main.ts <its directory>`.

## Depends on

| | |
| --- | --- |
| Node.js 22.18 or later | It runs the TypeScript files directly: nothing is compiled. |
| `@enspirit/elo` | What a meaning is written in, and the types. |
| `yaml`, `pg` | Reading the files; reading the relations. |

## Must not

1. **Know the system it runs against.** No route, no name of a variable, no shape of an answer but what the configuration tells it. Nothing of this repository is imported: [`tests/harness`](../../tests/harness/) holds it.
2. **Act on the system but through its front door**, and through what the configuration gives it to set a Background.
3. **Write the database.** It is opened to read and nothing else.
4. **Make a precondition hold.** A case that does not start where it says it does is a finding, not something to arrange.
5. **Pass what it did not check.** A sentence with no meaning is reported as told; a precondition nothing violates and an operation nothing shows are reported as gaps.

## Harness

`emb run opspicy:test`: what reads ([`src/notation.ts`](src/notation.ts), [`src/reading.ts`](src/reading.ts), and [`src/files.ts`](src/files.ts) on a directory made for the test), names ([`src/naming.ts`](src/naming.ts)), plans ([`src/planning.ts`](src/planning.ts)), chooses what is run ([`src/selecting.ts`](src/selecting.ts)), judges ([`src/judging.ts`](src/judging.ts)) and tells ([`src/report.ts`](src/report.ts)) is pure, and held by tables of cases with no server and no mock. `emb run opspicy:lint` type-checks it. What sets a Background, calls and observes ([`src/world.ts`](src/world.ts), [`src/running.ts`](src/running.ts)) is held by the suite that uses it.

## Status

> **In flight:** nothing.

One suite uses it: [`tests/operations`](../../tests/operations/).

What the notation cannot say yet:

- **One call per case.** That a new password opens the account, that a link is good once: each is shown by what the one call left in the state, or told.
- **One precondition violated per counterexample**, so the order of two refusals is said nowhere.
- **What is answered is its status and its body.** A cookie cleared, a header set, a file that is neither JSON nor text: told only.
- **A member is checked where a type says what there is.** Elo's checker reads a meaning under the types of the suite, and only a member that no type has is told: what may be `null` and is read as if it were not is left to the run. What a function is given has no type, so `withId(boards, 1).nam` is read, and gives nothing.
- **A predicate or a function is said in Elo, which decides and does not ask.** What a meaning reads was observed before it is decided: neither can call the system.
- **What an area says is known to every area**: a condition by its sentence, a predicate, a function and a type by their name. The directory says where a word is at home, not who may say it. The same words written elsewhere with a meaning of their own make that file unreadable, and the same words written with none take the meaning silently.
- **An operation with no example gets no counterexample from a condition.**
- **Elo has no pattern**: "is an address" is approximated.
- **A Background is a seed of the database.** What else the world holds (a mail server, say) is not put back between cases.
- **`atRest` looks at the database.** Work a system starts without leaving a trace there is not waited for.
