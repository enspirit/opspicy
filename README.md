# opspicy

**Specifies the operations of a system by their clauses, and runs them.** An operation is one file: what it is (DomPre, DomPost) and what the rules demand of it (ReqPre, ReqPost), as sentences. A sentence is checked when it has a formal definition, its formaldef: an expression in Elo, true or false of what can be observed before and after one call.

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
| **complete** | Every clause that has a formaldef. | The routes of the state, and the relations of the database. |
| **fast** (`--fast`) | What must hold: every clause but those marked `(+)`, which it tells. | The routes of the state, and nothing behind the front door. "Nothing changed" is then said of the routes alone. |

The fast run is the system as a black box: it passes whatever the schema is, so it is the one that must stay as it is when the system is rebuilt inside. A clause that reads the database is checked in the complete run only, and [says so](#an-operation-specificationareaoperationsoperationyml-and-an-observation-beside-it).

## Public interface

A command, a notation, and an image to build a suite's image on.

```sh
node src/main.ts <suite>            # runs the suite of that directory
node src/main.ts <suite> --check    # reads it, and says what cannot be read: no system needed
node src/main.ts <suite> --report=<file>   # also writes what the run decided, as JSON, for the explorer
node src/explorer/build.ts <suite> [--report=<file>] [--out=explorer.html] [--name=<name>] [--version=<version>] [--runner=<command>]   # the wiki of the suite, one standalone HTML file, offline
node src/explorer/serve.ts <suite> [--report=<file>] [--name=<name>] [--version=<version>] [--host=127.0.0.1] [--port=8080]   # the same wiki, served read-only, re-read per request
node src/explorer/serve.ts <suite> --api [--report=<file>] [--port=8080]   # the same, and it runs what its page asks: on this machine only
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
| `LOG_LEVEL=DEBUG` | Also shows, under each case, the Background it was set in, then what it sent and what it was answered. `TRACE` adds everything around, in a line each and in the order it happened: each wait for the server to be at rest, who signed in, and what each route of the state told whom, before and after. Each of these lines begins with how long that step took: putting the database in the seed, a wait, a call. What is sent and answered to sign in is never shown. `WARN` tells only the cases that fail. |

They combine: `O=boards ROBUST=no FAILFAST=yes LOG_LEVEL=DEBUG`. What is not understood (`ROBUST=maybe`) stops the run before anything is called, and so does asking for what no case is. A run that was narrowed says so in its last lines.

It answers 0 when every case that was run passes, 1 when one does not, 2 when the suite cannot be read or run.

A suite is a directory. What it says is in its `specification/`, apart from how it is run, and by area: what an area says is beside its operations.

```
config.ts                       how the suite meets the system
specification/
  areas.yml                     the areas: a directory each
  agents.yml                    who performs the operations
  backgrounds.yml               where a case starts
  state.yml                     what is observed: the routes that tell, the relations behind them
  world.yml                     what the runner knows: who calls, and what they hold
  _shared/                      what every area says
    predicates.yml  functions.yml  conditions.yml  types.elo
  <area>/                       what one area says
    predicates.yml  functions.yml  conditions.yml  types.elo
    operations/<Operation>.yml      what changes the state
    observations/<Observation>.yml  what only reads it
```

Each of the four files of an area may be absent, and so may `operations/` and `observations/`: an area may hold words that others say, and nothing of its own. Every directory of `specification/` is an area, which `areas.yml` describes: one with none of the six keeps the suite from being read, and so does a file that is none of these, since it would be there and not read. What else a suite needs to run (how its Backgrounds are arrived at, its image) is beside `specification/`, and is not read.

An area is a place to find things, not a model of its own: [what an area says is known to every area](#status).

### The metamodel: citizens

Everything a specification says is a **citizen**: it has a **name** and a **description**, and some have a formal definition, their **formaldef**. Every citizen is written the same way, in its long form, then with what its kind adds:

```yaml
- name: board(id)
  description: The board of this number.
  formaldef: find(boards, b ~> b.id == id)
```

A citizen also knows where it is written: its file, from the specification, and its line (`boards/conditions.yml:12`). A type is at its declaration, a clause at its item in the operation that says it, and a counterexample generated from a condition at the condition. Nothing the runner does depends on it.

| Citizen | Written in | Its formaldef | Its kind adds |
| --- | --- | --- | --- |
| **area** | `areas.yml` | | |
| **agent** | `agents.yml` | | `is`: another agent it also is |
| **Background** | `backgrounds.yml` | | |
| **actor** | `world.yml`, under `actors` | | `is`: the agent they are · `with`: what they sign in with |
| **state** | `state.yml`, under `state` | `GET /route -> Type` | |
| **relation** | `state.yml`, under `relations` | | `table`, `key`, `attributes` |
| **predicate**, **function** | `<area>/predicates.yml`, `functions.yml` | an expression in Elo | what it is given, in its name: `board(id)` |
| **condition** | `<area>/conditions.yml` | an expression in Elo | `violated` |
| **type** | `<area>/types.elo` | what follows `=` | |
| **operation**, **observation** | a file of its own | | `agent`, `entry`, `input`, `output`, its clauses and its cases |
| **clause** | in its operation: `DomPre`, `ReqPre`, `DomPost`, `ReqPost`, `ReqTrig`, and the `and` of an example | an expression in Elo | |
| **example**, **counterexample** | in its operation | | `when`, `given`, `input`, `then`, `for`, `and` |

A description is required of every citizen: a file that leaves one out is not read.

**A sentence is its own description.** A clause, a condition and a case are known by what they say, so their long form needs no name: one is named after where it stands, `CreateBoard/ReqPre/2`, `boards/conditions/1`, `CreateBoard/examples/1`. A case says its sentence as `when`. A clause and a condition also have shorter forms, which say the same and nothing more:

```yaml
- the filter is kept reduced to the attributes we know     # the sentence alone
- it has a name: "!isBlank(input.name | '')"               # sentence: formaldef
- description: it has a name                               # the long form
  formaldef: "!isBlank(input.name | '')"
```

**A type is written in Elo**, where the same three are: the comment right above a declaration is its description, what it declares its name, and what follows `=` its formaldef.

```elo
# A board as a member sees it.
Board = { id: Int, name: String }
```

### An operation: `specification/<area>/operations/<Operation>.yml`, and an observation beside it

A route that only reads is an observation: specified the same way, with the same keys, in the `observations/` of its area. Filed there, it is checked to change nothing after every example, whatever the method it is entered by.

```yaml
name: CreateBoard
description: A member makes a board, a named view of emails.
agent: Member              # an agent of agents.yml
entry: POST /api/boards
input: BoardGiven          # a type of a types.elo
output: Board

DomPost:
  - (x) the member has one more board, with this name: >-
      count(boards) == count(old.boards) + 1 && board(output.id).name == input.name
ReqPre:
  - (x) the requester is signed in                      # a condition: its formaldef is in a conditions.yml
  - (x) it has a name: "!isBlank(input.name | '')"      # its formaldef is its own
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
| `name`, `description`, `agent` | Its name; what it is for; who performs it, an agent of `agents.yml`. |
| `entry` | The method and the route. A `:name` in the route is taken from the input, and left out of what is sent. What is left is the body, as JSON, or the query of a `GET`. |
| `input`, `output` | The names of their types. The input of every example and the answer to it are checked against them. |
| `DomPre`, `ReqPre`, `DomPost`, `ReqPost` | Its clauses: a list of sentences, each in one of [its forms](#the-metamodel-citizens). A sentence that is a [condition](#what-an-area-says-predicatesyml-functionsyml-conditionsyml-typeselo) takes its formaldef there. One with none is told and not checked, and the report says so. |
| `ReqTrig` | When it is performed without being asked: sentences, told. One call shows nothing of a trigger, so one that is given a formaldef is not read. |
| `(x)`, `(+)`, `( )` | Before a sentence, in its short forms: `(x)` says its formaldef decides it, `(+)` that it does in the complete run only, `( )` that it is told and has none. Said, it must be true: `(x)` or `(+)` on a sentence nothing gives a formaldef, or `( )` on one that has one, here or as a condition, and the file is not read. A sentence with no mark may be checked or told, never `(+)`: a clause that reads the database, itself or through a predicate or a function, says `(+)`, on a clause as on the `and` of an example. The long form says no mark: what the sentence is, is its mark. |
| `examples`, `counterexamples` | A case starts with `when`, and an empty line sets it apart from the one before: a file with none is not read. `when`, in a sentence that no other case of its kind says · `given: <Background>, as <actor>`, each named in its file · `input`: data, or a text holding an Elo expression that gives it, from the state the call starts from · `then: <status>`, with the code of a refusal. |
| `for` | Of a counterexample: the precondition it violates, in the operation's own words. |
| `and` | Of an example: what it alone also shows, as clauses. |

An example is called by an actor who is the agent of the operation, or one who is that too: where an Administrator `is` a Member, an administrator may show what a member does. A counterexample is called by whoever violates what it is for.

### A formaldef

Of a clause, a condition, a predicate or a function: an expression in [Elo](https://elo-lang.org), over the names of the moment it is said at. That of a clause is true or false. A precondition speaks of the state the call starts from, a postcondition of the state it reaches: the state has no prefix, and a postcondition reads what there was through `old`.

| | |
| --- | --- |
| `input`, `output` | What the operation is given, and what it answers. |
| `<state>` | The state at the moment of the clause, as the requester is told it by a route of `state.yml`; `null` where the route refuses them. |
| `<predicate>`, `<function>(…)` | A predicate or a function of the suite, said of the state at that moment: `signedIn`, `seesBoard(input.id)`, `board(output.id).name`. |
| `old.<state>`, `old.<function>(…)` | In a postcondition: the same, before the call. |
| `seenBy.<actor>.<state>`, `seenBy.<actor>.<function>(…)` | The same through somebody else's eyes; `old.seenBy.…` before the call. Naming an actor so signs them in for the case. |
| `db.<relation>` | A table of the database, as a list of rows: its key and the attributes `state.yml` names. Behind the front door, so it moves when the schema does: the clause that reads it is marked `(+)`, and the fast run does not check it. |
| `world` | What the runner knows: what `world.yml` says, `actors` among it (what each signs in with, by name), and `requester`: the name of who calls in the case, and what they sign in with. |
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

### What a suite says of itself: `areas.yml`, `agents.yml`, `backgrounds.yml`

Each a list of citizens, a name and a description.

| | |
| --- | --- |
| `areas.yml` | The **areas**: every directory of the specification, and no other. `_shared` among them. |
| `agents.yml` | The **agents**: who performs the operations. One may say it `is` another, and then performs whatever the other does: `is: Member` of an Administrator. |
| `backgrounds.yml` | The **Backgrounds**: the states a case starts from, each by the name the configuration sets it by. |

### The state and the world: `state.yml`, `world.yml`

What the operations are said of. `state.yml` says what is observed:

| | |
| --- | --- |
| `state` | The **state**: each a name, a description, and as its formaldef the `GET` route that tells it: `GET /api/boards`. `-> Boards` after the route says the type of what it tells, one of a `types.elo`, and a formaldef that misspells a member of it is then not read. |
| `relations` | The **relations**: each a name, a description, and the `table`, its `key` and the `attributes` read of it. |

`world.yml` says what the runner knows, and is what a formaldef reads as `world`:

| | |
| --- | --- |
| `actors` | The **actors**: who may call. Each a name, a description, the agent they are (`is`), and what they sign in with (`with`): whatever the configuration's `signIn` uses. One with nothing is not signed in. |
| anything else | What the system told once and the runner is to know: a token a seed planted. `requester` is not for the file to say: it is who calls, in each case. |

### What an area says: `predicates.yml`, `functions.yml`, `conditions.yml`, `types.elo`

| | |
| --- | --- |
| `predicates.yml` | A **predicate** is a name for something true or false of the state at one moment, said once and read by name in every formaldef: `seesBoard(id)`, whose formaldef is `any(boards, b ~> b.id == id)`, or with nothing to give it `administrator`, `me.role == 'admin'`. A list of citizens. |
| `functions.yml` | A **function** is a name for something read of the state, or of what it is given: `board(id)`, `find(boards, b ~> b.id == id)`; `ids(things)`, `map(things, thing ~> thing.id)`; or with nothing to give it `administrators`. A list of citizens. |
| `conditions.yml` | A **condition** is a sentence several operations say in the same words, with its formaldef, and for some `violated: as <actor> -> <status> <code>`. Every operation that says the sentence then gets a counterexample: its first example, called by that actor. A list of sentences, each said once in the suite. |
| `types.elo` | The data exchanged, in the client's own types, each with its description in a comment right above it. A schema is closed: an attribute it does not name is a finding. A type is declared before it is used: `_shared/types.elo` is read first, then the areas in the order of their names. |

A predicate or a function reads the state, `db`, `world`, and other predicates and functions: never the input, the answer or `old`, which the formaldef that names it gives it. So one definition serves `board(id)`, `old.board(id)` and `seenBy.admin.board(id)`. Each has a name of its own, whichever of the two it is.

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
| `background` | Sets the Background of a case, by its name in `backgrounds.yml`. `dbagent(url)` asks [dbagent](https://github.com/enspirit/dbagent) to install the seed of that name. |
| `signIn` | Signs an actor in, on their browser, with what `world.yml` says they sign in `with`; throws when they cannot. |
| `refusal` | The type every refusal has, and the code it carries. |
| `database` | Optional: where the relations are read, and never written. |
| `originHeader` | Optional: the header a proxy tells the origin of a call by. Given one, each case calls from an origin of its own. |
| `atRest` | Optional: whether the system has nothing under way, asked of the database. `noKeyHeld` is true when no advisory lock is held. Waited for before a Background is set, and after a call that changed something. |

### The explorer

A wiki of a suite, in two parts that never mix: the **specification** (what the suite says, and nothing of a run) and the **tests** (the last run of each operation, its cases with what did not hold and its time, when there is a report of one).

It relies on [the metamodel](#the-metamodel-citizens): every citizen is shown the same way, a row with its name and its description, and its formaldef in a row of its own under it, folded. A formaldef is opened by a click on its row, by the button on the heading of its table, by "Formal definitions" in the bar on top of every page for all of them (`d`, and it is remembered), or by the address of its citizen.

Each row that has a formaldef ends with a button, ƒ, that opens it: the script adds that cell to every table when a page is first shown, so a page read without it has no button that does nothing. The buttons of a row come from `ROW_TOOLS`, a list the parts of the script add to; what a row is about is its `data-home`, its `data-case`, or its `id`. "Filter this page" in the bar on top (`f`, and `Esc` leaves it) hides the rows of the page that do not hold every word, in the row or in its formaldef, and says "14 of 119"; it is there on a page of six rows or more, and begins again when the page changes. A link to a citizen or to a page, hovered or reached by the keyboard, shows a card with its kind, its name, what it says and its formaldef, from the index and from the row it leads to; the card never takes the pointer, and closes on scroll.

| Page | Shows |
| --- | --- |
| Overview | The areas, each with its description and what it holds. |
| An area | Its operations, and the citizens at home in it: its predicates, functions, conditions and types. |
| An operation | What it is, who performs it, its input and its output side by side, its clauses by kind, its examples and its counterexamples. A precondition names the counterexamples that refuse it; a clause a condition decides leads to it; an example shows what it alone also shows, each sentence with what decides it. |
| Agents and actors | The agents, each with a page of its own (what it is, who of the actors is one, what it performs), and the actors. |
| Words, Types | Every predicate, function, condition and type of the suite, by name: each leads to where it is at home. |
| State and world | The state, the relations, the Backgrounds, and the names of what the world holds. |
| Tests | The last run: what fails, then each area and each operation with its cases. |

Every citizen has an address of its own (`#predicate-seesBoard`, `#type-Board`, `#agent-Member`, `#clause-CreateBoard-ReqPre-2`, `#case-CreateBoard-examples-1`), which the search finds: a sentence by its words, and any of them by what its formaldef holds. What the search finds takes the place of the page, by kind, the best first: several words must all be found, and a word is worth most in a name, least in a formaldef (`/` goes to the field, the arrows move through the results, and "ƒ in formaldefs" leaves the formaldefs out). Elo and JSON are highlighted, and in Elo a name of the suite leads to its citizen, as Elo's parser reads it: a predicate, a function, a state, a type, a relation after `db.`, an actor after `seenBy.`, and never a variable or a member of the same name.

What the page's script would have to guess, the document says ([`src/explorer/index.ts`](src/explorer/index.ts), [`src/explorer/html.ts`](src/explorer/html.ts)):

| | |
| --- | --- |
| `id` on every row of a citizen | Its address. A row that lists a citizen at home elsewhere (Words, Types, the operations of an area or of an agent) has one of its own, `words-predicate-seesBoard`, says its home as `data-home`, and shows the formaldef there too. A row of the tests has none: `data-case` names the case it tells the run of. |
| `data-source` on every such row, and on the page of a citizen | Where the citizen is written: `boards/conditions.yml:12`, its file from the specification and its line. |
| `#index` | What the search finds, as JSON: an entry `{h, k, n, x, c, ctx}` per page and per citizen at its address: its anchor, its kind, its name or its sentence, what else it says, its formaldef as text, the title of its page. A note reads three more, where they apply, to say what it is about: `a`, its area; `w`, where it stands (`ReqPre 2`, `example 1`, the name of a condition); `q`, its description as written. |
| `data-request` on the row of a case | What the case sends, as JSON: `actor`, `background`, `method`, `path`, and its `input`, or `elo`, the expression that gives it, which only a run can tell the value of. |
| `#calls` | How each operation is called, as JSON, by the anchor of its page: `method`, `path`, `route` (the parts of the path the input gives), `actors` (who of the world may perform it), and `input`: the name of its type and the declarations it needs, each before what uses it, as elo-form takes them. |
| `#meta` | What the document is the explorer of, as JSON: the `name` of the specification (`--name=`, its directory's otherwise), its `version` when `--version=` tells one, when it was `generated`, the `runner` (the command that runs the suite, `--runner=`, `opspicy <suite>` otherwise), and the last `run`: when, fast or complete, and how many cases ran, passed, failed and were not run. |

One HTML document, whether it is written to a file or served, that fetches nothing: its style ([`src/explorer/style.css`](src/explorer/style.css)), its one font and its script ([`src/explorer/script/`](src/explorer/script/)) are inside it. Which page is shown is decided by its address alone, in the style. It reads without its script, every formaldef then shown: the script adds the search, the formaldef at one click, the theme and the keys. Every colour, font and tint is a token of the first block of the style, light and dark in one pair: the system's scheme is followed, unless the sidebar chooses one.

#### Notes, and the review file

A reader takes notes while reading: ✎ at the end of a row writes one on that row, "Note" in the bar (`n`) one on the page. A note is a comment, a question, an issue or a suggestion, written in place under what it is about and kept as it is typed. One taken on a row that lists a citizen, or that tells the run of a case, belongs to the citizen and to the case, and shows wherever they do.

Notes are kept in the browser (`localStorage`), apart for each specification by the `name` of `#meta`, each with what its item was when it was written. The explorer writes nothing to the specification, which is edited where it is written.

The Review page lists them in the order of the specification, each still editable and leading to its item, and makes one Markdown file of them, to copy or to save as `review.md`: a page that is served has the server write the file, and says where; one that is not, or that the server refuses, downloads it. A person reads it, and an AI agent maps it back to the specification without help: `ref` names the item, `source` opens its file at its line, `quote` confirms the text.

````markdown
# Specification review

- specification: saras
- version: 4f2c1ab
- tests: 2026-11-27 09:54, fast run, 618 passed, 0 failed
- exported: 2026-11-27T11:14:13Z
- notes: 1 (1 question)

Each note names its item three ways: `ref` is its anchor in explorer.html,
`source` is the file and line that declare it, `quote` is its text as written.

## 1. question · CreateBoard · ReqPre 2

- ref: `clause-CreateBoard-ReqPre-2`
- kind: clause (ReqPre 2)
- operation: `CreateBoard`
- area: `boards`
- source: `boards/operations/CreateBoard.yml:16`
- quote: "it has a name"
- formaldef: `!isBlank(input.name | '')`

Why only blank? What about a name of 300 characters?
````

One `##` section per note, numbered. The keys are always in this order, and one that does not apply is left out. A formaldef of one line is inline; a longer one is a block of `elo` under its key. The text of the note follows, as typed. A note whose item the specification no longer has is still told, last, under `## No longer in the specification`, as a `###` section that says what the item was.

#### Calling an operation

The page of an operation has a fold, "Call it yourself", closed, built the first time it opens. A form for the input, beside the same input as JSON: each follows the other, and JSON that does not parse says so and is not sent. A case fills both with what it sends. The parts of the route are taken from the input, and the rest is the query of a `GET` or the body, as the runner does it ([`src/explorer/script/calling.js`](src/explorer/script/calling.js), held against [`src/notation.ts`](src/notation.ts)).

The form is elo-form's, the contrib of Elo's repository, built from the type of the input and checked by Elo itself. The explorer carries it ([`src/explorer/elo-form/`](src/explorer/elo-form/)) as a text of the document, read when a form is first asked for.

"Send" calls the target straight from the page, and shows the status, the time and the body of the answer. Where the call goes and what it carries is the **Connection**, asked from the sidebar: a target, a token sent as a Bearer, and any other headers. A call that changes data on a host that is not this machine asks a second time, naming the host. A system that refuses calls from a page it did not serve does not answer: "Copy as curl" always works.

| What is secret | Where it is, and is not |
| --- | --- |
| The token and the value of each header | Kept until the tab closes (`sessionStorage`), sent with a call, and nowhere else: a copied command says `$TOKEN`, and a variable named after each header. The target alone is kept in the browser. |
| A field of the input named `password`, `passwd` or `secret` | A password field, as elo-form makes of those names. The JSON side is then not shown, and a copied command says `$PASSWORD`. A specification cannot say a field is secret otherwise yet. |

A page that is served, and whose Connection names no target, sends the call through the server instead: "Send" says who calls (an actor of the suite that may perform the operation, chosen beside it, or none when the world has none) and the server signs them in and calls the system the suite runs against. The page says so, and the host it goes to; the Connection's token and headers are never sent to the server. Once the Connection names a target, calls go straight from the page. A call that changes data on another machine asks a second time here too.

#### Running a case

A ▶ ends each row that is about a case: the examples and counterexamples of an operation's page, and the rows of the tests. It opens a panel under the row, and ▶ again closes it. The buttons of a row are ƒ, ▶ and ✎, in the order of the parts of the script that add them.

A page that is not served (opened as a file) cannot run anything. The panel says so, and gives the command that runs this one case, to copy: `O=<operation> CASE='<when>' ROBUST=<no|only|generated> [FAST=yes] <runner>`. `ROBUST` is `no` for an example, `only` for a counterexample and `generated` for one a condition gives; `FAST=yes` is there when the last run was the fast one, or there has been none. The operation, the `when` and the kind come from the index, and the runner from `#meta`.

A page that is served runs the case on the server. Before it does, the panel says which Background the run starts from, that the seed of that Background **replaces what the database holds**, and which mode runs. A system on another machine asks a second time, naming its host. The panel then tells the result (a glyph and a word: `✓ passed`, `✗ failed`, `✗ could not be run`) with its time and its mode, the status and the body of what the system answered, each clause that did not hold (a link to it, and what it says), and the whole log, folded. A refusal is shown as its sentence. One run at a time: while one is under way, another ▶ says so.

#### Served with `--api`

A file cannot run a suite. Served with `--api`, the explorer is also the runner, asked from its page: it meets the system as [`config.ts`](#the-configuration-configts) says, and reads the suite afresh at each asking ([`src/explorer/api.ts`](src/explorer/api.ts), [`src/explorer/server.ts`](src/explorer/server.ts)).

| Endpoint | Takes | Answers |
| --- | --- | --- |
| `GET /api/health` | nothing | `{name, version, target, protected, modes, mode}`: the specification, the origin of the system, whether its database is somebody's, the runs that can be made, and the one a run takes when none is asked: that of the last run, the fast one when there was none. |
| `POST /api/run` | `{case, mode}`: the anchor of a case, `case-CreateBoard-examples-1`; `mode` may be left out | `{result, mode, seconds, background, request, answer, failed, log}`: `passed`, `failed` or `error`; the Background whose seed was installed; the call of the case and what it was answered; each thing that did not hold as `{ref, says}`, `ref` being the anchor of the clause it is said of, when it is said of one; and the whole log of the run, a line each, as the runner writes it at `LOG_LEVEL=TRACE`. |
| `POST /api/call` | `{operation, input, actor}`: the anchor of an operation, `op-CreateBoard`; `actor` may be left out, and is then the first of the world who is its agent | `{status, seconds, body, actor}`: the operation called once, by that actor signed in, the route filled from the input. No Background is set. |
| `PUT /api/review` | the review, as Markdown | `{path}`: the file written, `review.md` beside `specification/`, which holds nothing it does not read. |

A refusal is `{refused}`, a sentence saying why, whatever its status.

- **A run empties a database.** Running a case sets its Background. Where the configuration does not say the database may be emptied (`protected`), no case is run, and only what is entered by `GET` is called.
- **On this machine, for its own page.** `--api` is refused with a `--host` that is not this machine. A request that names another host or comes from another origin is refused, and so is a body that is not JSON said as such: a page of another site cannot start a run.
- **One run at a time.** A second one asked meanwhile is refused.
- **Nothing told holds what an actor signs in with.** A sign-in is in the log as a line with its status, and nowhere else.

What a page is told of what did not hold is the runner's sentence, and the clause it names: the values a formaldef compared are not told, since the runner does not keep them.

What writes the explorer reads the suite's files and the report, and nothing else: no database, no stack, no front door. The page reaches a system only when its reader sends a call or runs a case. The report is what `--report=` writes: each case with what did not hold and its time. It keeps nothing of the wire, since a sign-in is sent with a password. The world is shown by its names only, and an actor without what they sign in with, since those values can be tokens. What a case sends is shown as its file writes it.

The image runs the server as well: `docker run -v <suite>:/suite:ro -p 8080:8080 <image> node /opt/opspicy/src/explorer/serve.ts /suite --host=0.0.0.0`, with the report mounted beside it.

### The image

`FROM` the image of this directory, copy the suite, and run `node /opt/opspicy/src/main.ts <its directory>`.

## Depends on

| | |
| --- | --- |
| Node.js 22.18 or later | It runs the TypeScript files directly: nothing is compiled. |
| `@enspirit/elo` | What a formaldef is written in, and the types. |
| `highlight.js`, `@enspirit/highlightjs-elo` | Elo as the explorer shows it: the grammar is Elo's own, applied when the document is written, so the page carries neither. |
| elo-form | The form an operation is called with, in the explorer: carried as two files ([`src/explorer/elo-form/`](src/explorer/elo-form/)), not installed. |
| `yaml`, `pg` | Reading the files; reading the relations. |
| `playwright-core` (development) | Drives the installed Chrome in the browser tests; downloads no browser. |

## Must not

1. **Know the system it runs against.** No route, no name of a variable, no shape of an answer but what the configuration tells it. Nothing of this repository is imported: [`tests/harness`](../../tests/harness/) holds it.
2. **Act on the system but through its front door**, and through what the configuration gives it to set a Background.
3. **Write the database.** It is opened to read and nothing else.
4. **Make a precondition hold.** A case that does not start where it says it does is a finding, not something to arrange.
5. **Pass what it did not check.** A sentence with no formaldef is reported as told; a precondition nothing violates and an operation nothing shows are reported as gaps.

## Harness

`emb run opspicy:test`: what reads ([`src/notation.ts`](src/notation.ts), [`src/citizens.ts`](src/citizens.ts), [`src/modelling.ts`](src/modelling.ts) and [`src/words.ts`](src/words.ts) for what a suite says of itself, [`src/lines.ts`](src/lines.ts) for where it is written, [`src/reading.ts`](src/reading.ts) for an operation, and [`src/files.ts`](src/files.ts) on a directory made for the test), names ([`src/naming.ts`](src/naming.ts)), plans ([`src/planning.ts`](src/planning.ts)), chooses what is run ([`src/selecting.ts`](src/selecting.ts)), judges ([`src/judging.ts`](src/judging.ts)), tells ([`src/report.ts`](src/report.ts), [`src/report-file.ts`](src/report-file.ts)) and shows ([`src/explorer/`](src/explorer/)) is pure, and held by tables of cases with no server and no mock. So is what the page's script decides (what a search finds and in what order, [`src/explorer/script/ranking.js`](src/explorer/script/ranking.js); the review file, [`src/explorer/script/markdown.js`](src/explorer/script/markdown.js); what a call sends and the command that says it, [`src/explorer/script/calling.js`](src/explorer/script/calling.js)), read by its test as the page reads it; what it does to the page (the search, the filter, the formaldef at a click, the card, the notes and the review, the theme, the page without its script, no sideways scroll, a case's command and its panel, a call made by hand; and, served with its API against the system of [`test/system.ts`](test/system.ts), a case run, a call as an actor and the review written) is held by `emb run opspicy:test:browser`: [`test/browser/`](test/browser/), `node:test` files that drive a headless Chrome with `playwright-core` on the one document of a suite made on disk for the test, opened by `file://` as the explorer is used. They are apart from `opspicy:test`, which needs no browser: they use the Chrome that is installed, or the executable `CHROME` names, and **fail** with a sentence saying so when there is none, never pass unchecked. `emb run opspicy:lint` type-checks it all. What sets a Background, calls and observes ([`src/world.ts`](src/world.ts), [`src/running.ts`](src/running.ts)) is held by the suite that uses it, and here by the API of the served explorer ([`test/api.test.ts`](test/api.test.ts)), which runs cases over the wire against a system of the test's own process ([`test/system.ts`](test/system.ts)): a small real server, and the suite that specifies it.

## Status

> **In flight:** nothing.

One suite uses it: [`tests/operations`](../../tests/operations/).

What the notation cannot say yet:

- **One call per case.** That a new password opens the account, that a link is good once: each is shown by what the one call left in the state, or told.
- **One precondition violated per counterexample**, so the order of two refusals is said nowhere.
- **What is answered is its status and its body.** A cookie cleared, a header set, a file that is neither JSON nor text: told only.
- **A member is checked where a type says what there is.** Elo's checker reads a formaldef under the types of the suite, and only a member that no type has is told: what may be `null` and is read as if it were not is left to the run. What a function is given has no type, so `withId(boards, 1).nam` is read, and gives nothing.
- **A predicate or a function is said in Elo, which decides and does not ask.** What a formaldef reads was observed before it is decided: neither can call the system.
- **What an area says is known to every area**: a condition by its sentence, a predicate, a function and a type by their name. The directory says where a word is at home, not who may say it. The same words written elsewhere with a formaldef of their own make that file unreadable, and the same words written with none take the formaldef silently.
- **A trigger is told.** `ReqTrig` says when an operation is performed without being asked, and one call shows nothing of it.
- **An agent is who calls.** What performs an operation without being asked (the server on its clock, say) has no entry to call, and is not an agent of `agents.yml`.
- **An operation with no example gets no counterexample from a condition.**
- **Elo has no pattern**: "is an address" is approximated.
- **A Background is a seed of the database.** What else the world holds (a mail server, say) is not put back between cases.
- **`atRest` looks at the database.** Work a system starts without leaving a trace there is not waited for.
