# A suite

What a suite of specifications is made of: its files, the notation they are written in, and how it meets the system it specifies. What runs it, and how a case runs, is in the [README](../README.md).

A suite is a directory. What it says is in its `specification/`, apart from how it is run, and by area: what an area says is beside its operations.

```
config.ts                       how the suite meets the system
specification/
  system.yml                    what the specified system is called, and is
  objects.yml                   the objects of its domain: what each is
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

Each of the four files of an area may be absent, and so may `operations/` and `observations/`: an area may hold words that others say, and nothing of its own. Every directory of `specification/` is an area, which `areas.yml` describes: one with none of the six keeps the suite from being read, and so does a file that is none of these, in an area or among its operations and its observations (a `.yaml`, a note), since it would be there and not read. What else a suite needs to run (how its Backgrounds are arrived at, its image) is beside `specification/`, and is not read.

An area is a place to find things, not a model of its own: [what an area says is known to every area](../README.md#status).

## The metamodel: citizens

Everything a specification says is a **citizen**: it has a **name** and a **description**, and some have a formal definition, their **formaldef**. Every citizen is written the same way, in its long form, then with what its kind adds:

```yaml
- name: board(id)
  description: The board of this number.
  formaldef: find(boards, b ~> b.id == id)
```

A citizen also knows where it is written: its file, from the specification, and its line (`boards/conditions.yml:12`). A type is at its declaration, a clause at its item in the operation that says it, and a counterexample generated from a condition at the condition. Nothing the runner does depends on it.

| Citizen | Written in | Its formaldef | Its kind adds |
| --- | --- | --- | --- |
| **object** | `objects.yml`, under `objects` | | `type`: the type of its shape |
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
| **clause** | in its operation: `DomPre`, `DomPost`, `ReqPre`, `ReqPost`, `ReqTrig`, and the `and` of an example | an expression in Elo | |
| **example**, **counterexample** | in its operation | | `when`, `given`, `input`, `then`, `for`, `and` |

A description is required of every citizen: a file that leaves one out is not read.

**A sentence is its own description.** A clause, a condition and a case are known by what they say, so their long form needs no name: one is named after where it stands, `CreateBoard/ReqPre/2`, `boards/conditions/1`, `CreateBoard/examples/1`. One that says a name says one that gives it an address no other case, or no other clause, of the suite has: `a b` and `a-b` are one address. A case says its sentence as `when`. A clause and a condition also have shorter forms, which say the same and nothing more:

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

## An operation: `specification/<area>/operations/<Operation>.yml`, and an observation beside it

A route that only reads is an observation: specified the same way, with the same keys, in the `observations/` of its area. Filed there, it is checked to change nothing after every example, whatever the method it is entered by.

```yaml
name: CreateBoard
description: A member makes a board, a named view of emails.
agent: Member              # an agent of agents.yml
entry: POST /api/boards
input: BoardGiven          # a type of a types.elo
output: Board

DomPre:
  - ( ) the board is not made yet                       # told: nothing names it before the call
DomPost:
  - (x) the board is made: board(output.id) != null
ReqPre:
  - (x) the requester is signed in                      # a condition: its formaldef is in a conditions.yml
  - (x) it has a name: "!isBlank(input.name | '')"      # its formaldef is its own
ReqPost:
  - (x) the member has one more board, with this name: >-
      count(boards) == count(old.boards) + 1 && board(output.id).name == input.name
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
| `entry` | The method and the route. A `:name` in the route is taken from the input, and left out of what is sent. What is left is the body, as JSON, or the query of a `GET`. An input that is not a record (a list, a text, a number) gives the route nothing and is sent whole, as the body. A part of the route given as `.` or `..` would lead to another route: nothing is called. `GET`, `POST`, `PUT` and `DELETE` are the methods read. |
| `input`, `output` | The names of their types. An operation cannot choose who calls it, so it may be sent anything, and refuses what is not of its input's type, with a refusal a human or a program understands: a precondition every operation has, and none says, since the type says it whole. The input of every example and of every counterexample for a precondition, and the answer to an example, are checked against them; an operation that names no `output` has its answer checked for its status alone. A type is not dressed into: where it says a number or true or false, a text that reads as one (`"12"`) is not one. A text is a date, a moment or a duration where the type says so, since JSON has no other way to say them. |
| `DomPre`, `DomPost` | The transition the operation makes, every rule aside: what was not there is, or what was there is no more. One of each, nearly always. An operation that says none is told as a gap; an observation makes none. [Dom and Req](#dom-and-req-the-transition-and-the-rules) says what goes where. |
| `ReqPre`, `ReqPost` | What the rules demand of it: every constraint on what it is given and the state it starts from, every constraint on what it answers and the state it makes. |
| `DomPre`, `DomPost`, `ReqPre`, `ReqPost` | Its clauses, shown in that order whatever the order of the file: a list of sentences, each in one of [its forms](#the-metamodel-citizens). A key that holds something else than a list (a dash forgotten) keeps the file from being read, here as for `examples`, `counterexamples`, `and`, and the files of an area. A sentence that is a [condition](#what-an-area-says-predicatesyml-functionsyml-conditionsyml-typeselo) takes its formaldef there. One with none is told and not checked, and the report says so. |
| `ReqTrig` | When it is performed without being asked: sentences, told. One call shows nothing of a trigger, so one that is given a formaldef is not read. |
| `(x)`, `(+)`, `( )` | Before a sentence, in its short forms: `(x)` says its formaldef decides it, `(+)` that it does in the complete run only, `( )` that it is told and has none. Said, it must be true: `(x)` or `(+)` on a sentence nothing gives a formaldef, or `( )` on one that has one, here or as a condition, and the file is not read. Neither is it where a sentence starts with what looks like a mark and is none: `(X)`, `[x]`, `()`, or `(x)` with no space after it. A sentence with no mark may be checked or told, never `(+)`: a clause that reads the database, itself or through a predicate or a function, and however it comes to it (`db.boards`, `fetch(db, 'boards')`, a `let`), says `(+)`, on a clause as on the `and` of an example. The long form says no mark: what the sentence is, is its mark. |
| `examples`, `counterexamples` | A case starts with `when`, and an empty line sets it apart from the one before: a file with none is not read. `when`, in a sentence that no other case of its kind says · `given: <Background>, as <actor>`, each named in its file · `input`: data, or a text holding an Elo expression that gives it, from the state the call starts from · `then: <status>`, and of a counterexample `then: <status> <code>`: a status of 400 or more, and the code of the refusal, both said. |
| `for` | Of a counterexample: the precondition it violates, in the operation's own words. A `ReqPre` that no counterexample violates is a gap; the `DomPre` may be shown refused (the expense removed is unknown), and need not. Or the type of the input, by its name, `for: ExpenseGiven`: its input is then not one, on purpose, and that is checked; every precondition the operation says holds of it. No type needs one, and one is written to show that the system refuses well what it is not to take, or to point at a case that matters: an amount of nothing. |
| `and` | Of an example: what it alone also shows, as clauses. |

An example is called by an actor who is the agent of the operation, or one who is that too: where an Administrator `is` a Member, an administrator may show what a member does. A counterexample is called by whoever violates what it is for.

### Dom and Req: the transition, and the rules

What an operation is and what the rules demand of it are said apart, and the one is easily taken for the other. Five rules decide where a sentence goes.

1. **The transition first.** `DomPre` and `DomPost` are written, and shown, before `ReqPre`, `ReqPost` and `ReqTrig`.
2. **`DomPre` and `DomPost` are the natural transition**, as the domain has it and whatever the system: something does not exist, then it does (a board is made), or the opposite (an expense is removed), or a thing that was one way is the other (a board that had another name has the name given). They say nothing of who may, of what is given, or of what else holds.
3. **One `DomPre`, one `DomPost`**, in nearly every operation. A second is most often a rule that slipped in: the rule of thumb is not enforced, and is worth asking about.
4. **Every constraint on the input, or on the state before, is a `ReqPre`**: who may (signed in), what the input must be beyond its type (a name that is not blank), what the state must be (the expense was paid by the requester, the payer owes at least that much). What the input's type already says, by its structure or by a constraint of Elo (`Int(a | a > 0)`), is not said again: refusing what is not of its type is a precondition of every operation, which the type says whole. A counterexample may still show it refused: it is then `for` the type.
5. **Every constraint on the answer, or on the state after, is a `ReqPost`**: what is made is as it was given, nothing else moved, an invariant still holds (the balances still sum to zero). What the output's type already says is not said again.

| Said | Is not | But |
| --- | --- | --- |
| `DomPre: it has a name` | a transition: a constraint on the input | `DomPre: ( ) the board is not made yet`, and `ReqPre: it has a name` |
| `DomPost: there is one more board, of this name` | the transition alone: two constraints on the state after | `DomPost: the board is made`, and `ReqPost: it is one board more, of this name` |
| `DomPre: the amount is above zero`, `DomPre: it is shared among the group` | one `DomPre`, nor a transition | the type, `amount: Int(a \| a > 0)`, and a counterexample `for: ExpenseGiven` to show it refused; `ReqPre: it is shared among the group`, which reads the state |

A `DomPre` often cannot be checked: before the call, nothing names what is not made yet. It is then told, `( )`, and the `DomPost` that says it is made is checked. An observation makes no transition and says neither: what it tells is its `ReqPost`.

## A formaldef

Of a clause, a condition, a predicate or a function: an expression in [Elo](https://elo-lang.org), over the names of the moment it is said at. That of a clause is true or false. A precondition speaks of the state the call starts from, a postcondition of the state it reaches: the state has no prefix, and a postcondition reads what there was through `old`.

| | |
| --- | --- |
| `input`, `output` | What the operation is given, and what it answers. |
| `<state>` | The state at the moment of the clause, as the requester is told it by a route of `state.yml`; `null` where the route refuses them. A route that fails (500 and above) tells no state: the case could not be run. |
| `<predicate>`, `<function>(…)` | A predicate or a function of the suite, said of the state at that moment: `signedIn`, `seesBoard(input.id)`, `board(output.id).name`. |
| `old.<state>`, `old.<function>(…)` | In a postcondition: the same, before the call. |
| `seenBy.<actor>.<state>`, `seenBy.<actor>.<function>(…)` | The same through somebody else's eyes; `old.seenBy.…` before the call. Naming an actor so signs them in for the case. |
| `db.<relation>` | A table of the database, as a list of rows: its key and the attributes `state.yml` names. Behind the front door, so it moves when the schema does: the clause that reads it is marked `(+)`, and the fast run does not check it. Elo's parser says whether an expression names `db`, not a pattern; what is handed `_` whole (`fetch(_, 'after')`) is not followed. |
| `world` | What the runner knows: what `world.yml` says, `actors` among it (what each signs in with, by name), and `requester`: the name the world gives who calls in the case, and what they sign in with (its `name` is that name, even of somebody who signs in with a `name`). |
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

## The files at the root: one file, one section

Each file at the root of `specification/` is the home of one section of [the explorer](explorer.md), under the same name, and the section takes its own words from that file alone. Each says, as its `description`, what its section is about **in the words of the domain**: what the system is, who uses it, what it keeps. Then it lists its citizens, under a key of the same name. Nothing a description says is checked, and nothing is run from it; each is optional, in Markdown.

| File | Says | Its list | Section of the explorer |
| --- | --- | --- | --- |
| `system.yml` | the `name` of the system, and its `description`: what it is, what it is for, how it goes | | **The system**: Overview, named after it |
| `areas.yml` | `description` | `areas` | The system: Overview, its areas |
| `objects.yml` | `description` | `objects` | The system: Objects, and a page each |
| `agents.yml` | `description` | `agents` | The system: Agents |
| `state.yml` | `description` | `state`, `relations` | The system: State |
| `world.yml` | `description` | `actors`, and what else the runner knows | **Testing**: World |
| `backgrounds.yml` | `description` | `backgrounds` | Testing: Backgrounds |

The directories are the areas, a page each: **The specification**, what the software must do, apart from **the system**, the domain it acts in, as KAOS sets them apart. Two sections of the explorer are no file's: **Words** and **Types** are indexes, of the predicates, the functions, the conditions and the types every area declares. They say nothing of their own, and each of their rows leads to where the citizen is at home, in its area: what a type means is said by the comment above it, `# An amount, in cents, above zero.`.

Who writes a specification and who reads it go by the same structure. The explorer only sets its sections in two chapters for its two readers, as the files are: **The system**, what anybody reading about the software wants, and **Testing**, what the runner needs and who runs it reads, apart.

```yaml
# system.yml
name: Splitter
description: |
  A group's shared expenses, and who owes whom.

  Friends on a trip, flatmates, a team at lunch: somebody pays for some of the group, and the
  others owe them a share. […]

  - Whoever pays [adds an expense](#op-AddExpense): an amount, and who shares it.
```

```yaml
# agents.yml
description: |
  The members of a group, who sign in with their name.
agents:
  - name: Member
    description: One of the group, signed in.
```

A description is Markdown: paragraphs, lists, headings, `code`, **strong**, *emphasis*, and links to a page of the explorer, `[adds an expense](#op-AddExpense)`, or to the web. Anything else is shown as text, and no HTML of the file reaches the page. Its first paragraph leads its section, and the search tells the section by it; that of `system.yml` names nothing else: the system is its `name`, shown as the name of the explorer and, when it is given none (`--name=`), of the specification, under which the notes of a reader are kept.

A file that is a list alone is not read: that was the form of opspicy 0.2, which [`opspicy upgrade`](../CHANGELOG.md) rewrites.

### What each lists

| | |
| --- | --- |
| `areas` | The **areas**: every directory of the specification, and no other. `_shared` among them. |
| `objects` | The **objects** of the domain, the object model of KAOS as far as what each is: a name, what it is in the words of the domain, and the `type` of its shape, one of a `types.elo`, which says what it is made of. A verb is no object: it is an operation. |
| `agents` | The **agents**: who performs the operations. One may say it `is` another, and then performs whatever the other does: `is: Member` of an Administrator. |
| `backgrounds` | The **Backgrounds**: the states a case starts from, each by the name the configuration sets it by. |

### Objects, state and types

Three files speak of the same things, each of one side of them:

| | Says | Of the Splitter's expenses |
| --- | --- | --- |
| `objects.yml` | **what** the domain is made of, in its words | An expense is what one member paid for some of the group. |
| `state.yml` | **how** it is observed, through the front door, before and after an operation | `expenses`, told by `GET /api/expenses -> Expenses` |
| `types.elo` | the **shape** of what is exchanged | `Expense = { id: Int, label: String, amount: Cents, … }` |

They are linked by the types, and nothing more is written: an object is observed by a state that tells its type or a list of it (`Expenses = [Expense]`); a predicate or a function reads it when it reads such a state, itself or through another; an operation is about it when its `DomPre` or its `DomPost` reads it, and says something else of it when another of its clauses does. The page of an object in the explorer says all of it. So does the Types index of each type: the shape of an object (an object type), what an operation exchanges and nothing else (a message type), or other data.

`state.yml` says what is observed:

| | |
| --- | --- |
| `state` | The **state**: each a name, a description, and as its formaldef the `GET` route that tells it: `GET /api/boards`. `-> Boards` after the route says the type of what it tells, one of a `types.elo`, and a formaldef that misspells a member of it is then not read. |
| `relations` | The **relations**: each a name, a description, and the `table`, its `key` and the `attributes` read of it. |

`world.yml` says what the runner knows, and is what a formaldef reads as `world`, its description aside:

| | |
| --- | --- |
| `actors` | The **actors**: who may call. Each a name, a description, the agent they are (`is`), and what they sign in with (`with`): whatever the configuration's `signIn` uses. One with nothing is not signed in. |
| anything else | What the system told once and the runner is to know: a token a seed planted. `requester` is not for the file to say: it is who calls, in each case; nor `description`, which is the file's. |

## What an area says: `predicates.yml`, `functions.yml`, `conditions.yml`, `types.elo`

| | |
| --- | --- |
| `predicates.yml` | A **predicate** is a name for something true or false of the state at one moment, said once and read by name in every formaldef: `seesBoard(id)`, whose formaldef is `any(boards, b ~> b.id == id)`, or with nothing to give it `administrator`, `me.role == 'admin'`. A list of citizens. |
| `functions.yml` | A **function** is a name for something read of the state, or of what it is given: `board(id)`, `find(boards, b ~> b.id == id)`; `ids(things)`, `map(things, thing ~> thing.id)`; or with nothing to give it `administrators`. A list of citizens. |
| `conditions.yml` | A **condition** is a sentence several operations say in the same words, with its formaldef, and for some `violated: as <actor> -> <status> <code>`, the status 400 or more and the code both said. Every operation that says the sentence then gets a counterexample: its first example, called by that actor. A list of sentences, each said once in the suite. |
| `types.elo` | The data exchanged, in the client's own types, each with its description in a comment right above it. A schema is closed: an attribute it does not name is a finding. A type is declared before it is used: `_shared/types.elo` is read first, then the areas in the order of their names. |

A predicate or a function reads the state, `db`, `world`, and other predicates and functions: never the input, the answer or `old`, which the formaldef that names it gives it. So one definition serves `board(id)`, `old.board(id)` and `seenBy.admin.board(id)`. Each has a name of its own, whichever of the two it is.

The two are told apart by what they give, and the suite is not read where Elo knows better than the file: a predicate that gives something else than true or false, a function that is true or false. Where Elo cannot tell, which is of what nothing gives a type (`among(these, those)`), the file is believed.

## The configuration: `config.ts`

What is the system's own and not the notation's. The file imports a type and nothing else: what it needs at run time it is handed ([`src/configuration.ts`](../src/configuration.ts)). Node drops the import when it runs the file, so the file is run wherever opspicy is, whichever of the two it names:

| The type is imported from | And is checked |
| --- | --- |
| `/opt/opspicy/src/configuration.ts`, where the image has it | By `tsc`, in the image: [`example/suite/`](../example/suite/) has the `tsconfig.json` that does. |
| `@enspirit/opspicy`, where the package is installed beside the suite | By the suite's own `tsc`: the package declares the type, and brings no compiler. |

```ts
import type { Configure } from '/opt/opspicy/src/configuration.ts';   // where the image has it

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
| `mayEmptyTheDatabase` | Setting a Background empties the database: nothing is run where this is not `true`, the value itself and nothing that passes for it (`'no'` is a text, and is not). |
| `background` | Sets the Background of a case, by its name in `backgrounds.yml`. `dbagent(url)` asks [dbagent](https://github.com/enspirit/dbagent) to install the seed of that name. |
| `signIn` | Signs an actor in, on their browser, with what `world.yml` says they sign in `with`; throws when they cannot. What it throws is told nowhere, since it may hold what they sign in with: the case says that they could not be signed in. |
| `refusal` | The type every refusal has, and the code it carries. |
| `database` | Optional: where the relations are read, and never written. |
| `originHeader` | Optional: the header a proxy tells the origin of a call by. Given one, each case calls from an origin of its own. |
| `atRest` | Optional: whether the system has nothing under way, asked of the database. `noKeyHeld` is true when no advisory lock is held. Waited for before a Background is set, and after a call that changed something. |
