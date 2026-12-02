# A suite

What a suite of specifications is made of: its files, the notation they are written in, and how it meets the system it specifies. What runs it, and how a case runs, is in the [README](../README.md); what opspicy computes from what a suite says, rather than reads in it, is in [What opspicy derives](derived.md).

A suite is a directory. What it says is in its `specification/`, apart from how it is run, and by module: what a module says is beside its operations, the state it keeps among it.

```
config.ts                       how the suite meets the system
specification/
  system.yml                    what the specified system is called, and is, and its modules, in order
  agents.yml                    who performs the operations
  backgrounds.yml               where a case starts
  world.yml                     what the runner knows: who calls, and what they hold
  <module>/                     what one module says
    state.yml                       what it keeps: its state variables, and what observes each
    predicates.yml  functions.yml  conditions.yml  types.elo
    operations/<Operation>.yml      what changes the state
    observations/<Observation>.yml  what only reads it
  scenarios/<name>.yml            user journeys: chains of operations, each from the state the one before left
```

Each of the five files of a module may be absent, and so may `operations/` and `observations/`: a module may hold words that others say, and nothing of its own. Every directory of `specification/` but `scenarios/`, which holds [the scenarios](#a-scenario-specificationscenariosnameyml) and is none, is a module, which `system.yml` lists: one with none of the seven keeps the suite from being read, and so does a file that is none of these, in a module or among its operations and its observations (a `.yaml`, a note), since it would be there and not read. What else a suite needs to run (how its Backgrounds are arrived at, its image) is beside `specification/`, and is not read.

A module is a part of the system, and a place to find things, not a model of its own: [what a module says is known to every module](../README.md#status). **The modules are read in the order `system.yml` lists them**, and shown in it: that order is the suite's to choose, so that what many modules say (a refusal, who is signed in) is at home in the module it belongs to, listed before those that say it too. No module has a standing of its own: there is no `_shared`.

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
| **module** | `system.yml`, under `modules` | | |
| **agent** | `agents.yml` | | `is`: another agent it also is |
| **Background** | `backgrounds.yml` | | |
| **actor** | `world.yml`, under `actors` | | `is`: the agent they are · `with`: what they sign in with |
| **state** | `<module>/state.yml` | | `item`: what one of a collection is read by · `web`, `db`: what observes it |
| **predicate**, **function** | `<module>/predicates.yml`, `functions.yml` | an expression in Elo | what it is given, in its name: `board(id)` |
| **condition** | `<module>/conditions.yml` | an expression in Elo | `violated` |
| **type** | `<module>/types.elo` | what follows `=` | |
| **operation**, **observation** | a file of its own | | `agent`, `entry`, `input`, `output`, its clauses and its cases |
| **clause** | in its operation: `DomPre`, `DomPost`, `ReqPre`, `ReqPost`, `ReqTrig`, and the `and` of an example | an expression in Elo | |
| **example**, **counterexample** | in its operation | | `when`, `given`, `input`, `then`, `for`, `and` |

A description is required of every citizen: a file that leaves one out is not read.

**A sentence is its own description.** A clause, a condition and a case are known by what they say, so their long form needs no name: one is named after where it stands, `CreateBoard/ReqPre/2`, `boards/conditions/1`, `CreateBoard/examples/1`. One that says a name says one that gives it an address no other case, or no other clause, of the suite has: `a b` and `a-b` are one address. A case says its sentence as `when`. A clause that says no formaldef of its own also has a short form, the sentence alone, which may say a [mark](#the-forms-of-a-sentence):

```yaml
- the filter is kept reduced to the attributes we know     # the short form: the sentence alone
- (x) the requester is signed in                           # with a mark: a condition decides it
- description: it has a name                               # the long form: a formaldef is said here,
  formaldef: "!isBlank(input.name | '')"                   # and nowhere else
```

### The forms of a sentence

A sentence is written in one of two forms, wherever one is written: under `DomPre`, `DomPost`, `ReqPre`, `ReqPost` and `ReqTrig`, and under the `and` of a case. **A formaldef of its own is said in the long form, and nowhere else.** The short form is for a sentence that has none: one a [condition](#what-a-module-says-stateyml-predicatesyml-functionsyml-conditionsyml-typeselo) decides, said in the same words, or one that is told and that nothing decides.

| Written | Its formaldef | It is |
| --- | --- | --- |
| `- <sentence>` | A condition's, when one says the same sentence. | Checked when a condition says it, told when none does. Not read when the condition reads the database: it then says `(+)`. |
| `- (x) <sentence>` | A condition's. | Checked, in both runs. Not read when no condition says the sentence, or when the condition reads the database. |
| `- (+) <sentence>` | A condition's. | Checked in the complete run only, whether the condition reads the database or not. Not read when no condition says the sentence. |
| `- ( ) <sentence>` | None. | Told, and not checked. Not read when a condition says the sentence. |
| `- description: <sentence>` | A condition's, when one says the same sentence. | As its formaldef makes it: checked, in the complete run only when the condition reads the database, and told when no condition says it. |
| `- description: <sentence>`<br>`  formaldef: <Elo>` | Its own. | Checked, and in the complete run only when its formaldef reads the database. Not read when a condition says the sentence too: one of the two is kept. |

**Only the short form says a mark**, and what it says must be true, so that a formaldef that went missing or a condition that was reworded is told, and not silently left unchecked. **The long form says none**: it is what its formaldef makes of it, and a description that starts with a mark, `description: (x) it has a name`, keeps the file from being read. The long form may also say a `name`, which gives the sentence its address.

Three things follow, of what a mark alone can say:

- A sentence of one operation that is to be kept for the complete run, and whose formaldef reads no database, is said as a condition, and by `(+)` before the sentence alone: a long form with such a formaldef is checked in the fast run too.
- In the long form nothing says that a sentence is meant to be checked: one whose `formaldef` is left out, and that no condition says, is told. `(x)` before a sentence alone says it.
- What triggers an operation, `ReqTrig`, is told in every form, with a formaldef or without, and says neither `(x)` nor `(+)`.

A `conditions.yml` lists its sentences in the long form, each with its formaldef, and none says a mark: the clause that says the sentence does. The `for` of a counterexample says the precondition it violates in its words, with its mark or without.

A sentence that says its formaldef after it, `- (x) it has a name: "!isBlank(input.name | '')"`, is not read: that was a form of opspicy 0.7, which [`opspicy upgrade`](../CHANGELOG.md) rewrites.

**A type is written in Elo**, where the same three are: the comment right above a declaration is its description, what it declares its name, and what follows `=` its formaldef.

```elo
# A board as a member sees it.
Board = { id: Int, name: String }
```

## An operation: `specification/<module>/operations/<Operation>.yml`, and an observation beside it

A route that only reads is an observation: specified the same way, with the same keys, in the `observations/` of its module. Filed there, it is an observation: the kind is shown, and its clauses are checked as those of any operation, whatever the method it is entered by.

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
  - description: the board is made
    formaldef: board(output.id) != null
ReqPre:
  - (x) the requester is signed in                      # a condition: its formaldef is in a conditions.yml
  - description: it has a name                          # its formaldef is its own: the long form
    formaldef: "!isBlank(input.name | '')"
ReqPost:
  - description: the member has one more board, with this name
    formaldef: >-
      count(boards) == count(old.boards) + 1 && board(output.id).name == input.name
  - ( ) the filter is kept reduced to the attributes we know   # told, not checked
  - description: no other board is made, for anybody    # in the complete run only: it reads the database
    formaldef: count(db.boards) == count(old.db.boards) + 1

examples:
  - when: a member makes a personal board
    given: test/base, as member
    input: { name: Invoices, shared: false, filter: {} }
    then: 201
    and:
      - description: it is theirs alone
        formaldef: "!output.shared && !seenBy.admin.seesBoard(output.id)"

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
| `input`, `output` | The names of their types. An operation cannot choose who calls it, so it may be sent anything, and refuses what is not of its input's type, with a refusal a human or a program understands: a precondition every operation has, and none says, since the type says it whole. The input of every example and of every counterexample for a precondition, and the answer to an example, are checked against them; an operation that names no `output` has its answer checked for its status alone. An input said as data is held to its type when the suite is read, with no system, so by `--check` too: an example given `{ id: first }` where an `Int` is said keeps its file from being read, since the case could only fail. One the state gives, an expression in Elo, is known when the case runs. A type is not dressed into: where it says a number or true or false, a text that reads as one (`"12"`) is not one. A text is a date, a moment or a duration where the type says so, since JSON has no other way to say them. |
| `DomPre`, `DomPost` | The transition the operation makes, every rule aside: what was not there is, or what was there is no more. One of each, nearly always. An operation that says none is told as a gap; an observation makes none. [Dom and Req](#dom-and-req-the-transition-and-the-rules) says what goes where. |
| `ReqPre`, `ReqPost` | What the rules demand of it: every constraint on what it is given and the state it starts from, every constraint on what it answers and the state it makes. |
| `DomPre`, `DomPost`, `ReqPre`, `ReqPost` | Its clauses, shown in that order whatever the order of the file: a list of sentences, each in one of [its forms](#the-forms-of-a-sentence). A key that holds something else than a list (a dash forgotten) keeps the file from being read, here as for `examples`, `counterexamples`, `and`, and the files of a module. A sentence that is a [condition](#what-a-module-says-stateyml-predicatesyml-functionsyml-conditionsyml-typeselo) takes its formaldef there. One with none is told and not checked, and the report says so. |
| `ReqTrig` | When it is performed without being asked: sentences, told, since one call shows nothing of a trigger. One may say its formaldef, in its long form, of the state before the operation is performed, as a precondition does: it is read, so that a name it misspells is told; no case checks it, and [a step of a scenario](#a-scenario-specificationscenariosnameyml) that says it is `triggered by` it does. It is how a trigger is said in the state variables another operation's postcondition leaves it in, `mailbox(input.id).lastSyncAt == null`: that the one implies the other is then there to read. It says no `(x)` nor `(+)`. |
| `(x)`, `(+)`, `( )` | Before a sentence alone, [its short form](#the-forms-of-a-sentence): `(x)` says a condition decides it, `(+)` that one does in the complete run only, `( )` that it is told and that nothing decides it. Said, it must be true: `(x)` or `(+)` on a sentence no condition gives a formaldef, or `( )` on one a condition does, and the file is not read. Neither is it where a sentence starts with what looks like a mark and is none: `(X)`, `[x]`, `()`, or `(x)` with no space after it. A sentence alone with no mark may be checked or told, never `(+)`: one whose condition reads the database, itself or through a predicate or a function, and however it comes to it (`db.boards`, `fetch(db, 'boards')`, a `let`), says `(+)`, on a clause as on the `and` of an example. The long form says no mark: what the sentence is, is its mark. |
| `examples`, `counterexamples` | A case starts with `when`, and an empty line sets it apart from the one before: a file with none is not read. `when`, in a sentence that no other case of its kind says · `given: <Background>, as <actor>`, each named in its file · `input`: data, or a text holding an Elo expression that gives it, from the state the call starts from · `then: <status>`, and of a counterexample `then: <status> <code>`: a status of 400 or more, and the code of the refusal, both said. |
| `for` | Of a counterexample: the precondition it violates, in the operation's own words. A `ReqPre` that no counterexample violates is a gap; the `DomPre` may be shown refused (the expense removed is unknown), and need not. Or the type of the input, by its name, `for: ExpenseGiven`: its input is then not one, on purpose, and that is checked, when the suite is read where the input is said as data; every precondition the operation says holds of it. No type needs one, and one is written to show that the system refuses well what it is not to take, or to point at a case that matters: an amount of nothing. The rest of what a type refuses is [made from the type](#the-counterexamples-a-type-gives), when a run asks. |
| `and` | Of an example: what it alone also shows, as clauses. |

An example is called by an actor who is the agent of the operation, or one who is that too: where an Administrator `is` a Member, an administrator may show what a member does. A counterexample is called by whoever violates what it is for.

**What an operation changes is not written down.** There is no `monitors` nor `controls`, and a spec that still has one is refused: "is removed". What a case reads, and so what the fast run loads before and after the call, is derived from the formaldefs of its clauses alone, as [What opspicy derives](derived.md#what-a-case-reads) says. Nothing else is checked: the judge checks the clauses of a case and its answer, and no frame. An operation that changes something no clause mentions is not a finding; a clause that must say it says so, as `nothingChanged` does.

**Two runs.** The complete run checks every clause, and those marked `(+)` too, and reads the database. The fast run (`--fast`) gives each operation without its `(+)` clauses, as if they had no formaldef, and reads nothing behind the front door. The marks in the table above say which clauses each run checks.

### The counterexamples a type gives

What is given is of the type of the operation's `input`: a precondition of every operation, which the type says whole and no clause says. A counterexample `for` the type shows one way of missing it refused, where that way matters. **Every other way is made by opspicy, from the type, when a run asks for it**: `--fuzzed`, `FUZZED=yes`, or `ROBUST=fuzzed` for those alone. Never by default: they are many, and a run stays the size the suite says.

Each is an example of the operation, with its Background and its actor, and its input changed in one way, so that it misses the type by that alone:

```
AddExpense — Member · POST /api/expenses · expenses/operations/AddExpense.yml
  ✓ counterexample: .label: left out  — for its type, ExpenseGiven  [from the type]
  ✓ counterexample: .amount: a text for a Cents  — for its type, ExpenseGiven  [from the type]
  ✓ counterexample: .amount: 0  — for its type, ExpenseGiven  [from the type]
  ✓ counterexample: .sharedBy: a list that repeats itself  — for its type, ExpenseGiven  [from the type]
  ✓ counterexample: .extra: an attribute the type does not name  — for its type, ExpenseGiven  [from the type]
```

An attribute that is required is left out; one the type does not name is added; a value of another kind is given, a text for a number, a list for a text; a constraint is broken, a blank text, a number past its bound, a list that repeats itself. A part of the route is changed too: `DELETE /api/boards/x`, where the type says an `Int`. [The rule](derived.md#counterexamples-a-type-gives) says each, and where it is made.

**What is checked is that it is refused as what is not of its type is**, which the configuration says once for the system: `refusal: { …, notOfItsType: '400' }`, a status, as the `then` of a counterexample; or `'400 request.invalid'` to say the code too. Where the constraint that is broken says a label, the label is the code: `Label = String(s | 'expenses.labelRequired': length(trim(s)) > 0)` is refused as `400 expenses.labelRequired`, as the counterexample a suite would write for it. Nothing else is asked of such a case: no clause is decided of an input that is not of its type. A run that asks for them, of a suite whose configuration does not say `notOfItsType`, is not started.

### Dom and Req: the transition, and the rules

What an operation is and what the rules demand of it are said apart, and the one is easily taken for the other. Five rules decide where a sentence goes.

1. **The transition first.** `DomPre` and `DomPost` are written, and shown, before `ReqPre`, `ReqPost` and `ReqTrig`.
2. **`DomPre` and `DomPost` are the natural transition**, as the domain has it and whatever the system: something does not exist, then it does (a board is made), or the opposite (an expense is removed), or a thing that was one way is the other (a board that had another name has the name given). They say nothing of who may, of what is given, or of what else holds.
3. **One `DomPre`, one `DomPost`**, in nearly every operation. A second is most often a rule that slipped in: the rule of thumb is not enforced, and is worth asking about.
4. **Every constraint on the input, or on the state before, is a `ReqPre`**: who may (signed in), what the input must be beyond its type (a name that is not blank), what the state must be (the expense was paid by the requester, the payer owes at least that much). What the input's type already says, by its structure or by a constraint of Elo (`Int(a | a > 0)`), is not said again: refusing what is not of its type is a precondition of every operation, which the type says whole. A counterexample may still show it refused: it is then `for` the type.
5. **Every constraint on the answer, or on the state after, is a `ReqPost`**: what is made is as it was given, an invariant still holds (the balances still sum to zero). What the output's type already says is not said again.

| Said | Is not | But |
| --- | --- | --- |
| `DomPre: it has a name` | a transition: a constraint on the input | `DomPre: ( ) the board is not made yet`, and `ReqPre: it has a name` |
| `DomPost: there is one more board, of this name` | the transition alone: two constraints on the state after | `DomPost: the board is made`, and `ReqPost: it is one board more, of this name` |
| `DomPre: the amount is above zero`, `DomPre: it is shared among the group` | one `DomPre`, nor a transition | the type, `amount: Int(a \| a > 0)`, and a counterexample `for: ExpenseGiven` to show it refused; `ReqPre: it is shared among the group`, which reads the state |

A `DomPre` often cannot be checked: before the call, nothing names what is not made yet. It is then told, `( )`, and the `DomPost` that says it is made is checked. An observation makes no transition and says neither: what it tells is its `ReqPost`.

## A scenario: `specification/scenarios/<name>.yml`

A case is one call, from a Background. **A scenario is a user journey**: what somebody does with the system, call after call, and what they find. That what a member makes is there to be read, that a link is good once, that what was asked is done a moment later. It is a chain of operations from one Background, each called from the state the one before left. A file each, in `specification/scenarios/`, which is no module and which `system.yml` does not list.

A scenario is written for somebody to say whether the journey is the right one, so **it says the journey first, in words alone**, a line each, and what each line is, formally, after it:

```yaml
name: A mailbox is connected, then synchronised
description: Connecting a mailbox answers at once. Its emails are fetched a moment later, without being asked.
given: test/base                        # a Background, set once

journey: |
  When a member connects a mailbox
  Then it was never synchronised
  Then eventually its emails are fetched

  When the mailbox is synchronised again, on the clock
  And a member connects the same mailbox again
  Then the member is refused: a mailbox is connected once

# The formal part: what each line is, usually in the order of the journey.
steps:
  - when: a member connects a mailbox
    as: member
    call: ConnectMailbox
    input: { address: ann@example.org }
    then: 201
    within: 15s                         # how long what holds eventually is waited for

  - then: it was never synchronised
    formaldef: mailbox(output.id).lastSyncAt == null

  - then: its emails are fetched
    formaldef: mailbox(output.id).lastSyncAt != null

  - when: the mailbox is synchronised again, on the clock
    as: member
    call: SyncMailbox
    triggered by: it was synchronised long ago    # a ReqTrig of SyncMailbox: checked of the state before the call
    input: "{ id: first(mailboxes).id }"          # Elo, of the state the journey has reached
    then: 200

  - when: a member connects the same mailbox again
    as: member
    call: ConnectMailbox
    for: the mailbox is not connected yet         # refused: a counterexample, where the journey has arrived
    input: { address: ann@example.org }
    then: 409 mailboxes.alreadyConnected
```

| Key | Says |
| --- | --- |
| `name`, `description` | Its name, which no other scenario has, and the journey it is, in a few words. |
| `given` | The Background it starts from, by its name in `backgrounds.yml`: set once, before the first step. Whoever calls or looks on in one of its steps is signed in then, once. |
| `journey` | The journey, a text written under `journey: \|`, [a line each](#the-lines-of-a-journey). |
| `steps` | The formal part of the journey: what each of its lines is, an entry each, in one list. An entry that says `when` is what a `When` is, [a step](#a-step): the operation called, and with what, and its `then` is what is answered. An entry that says `then` and no `when` is what a `Then` is: its sentence, and its `formaldef`. They are usually written in the order of the journey, which reads the two side by side, and need not be: a line finds its entry by its sentence. |

#### The lines of a journey

| A line | Says |
| --- | --- |
| `When <sentence>` | A step: somebody does something, which is an operation called. |
| `Then <sentence>` | What is found right after the step before it: a sentence of the state after its call, as the `and` of an example. |
| `Then eventually <sentence>` | What is found a moment later. The state is observed again and again, at an interval that grows from 25 ms to a second, until every such sentence of the step holds of one same observation, or the time they are given has passed: what was last seen is then told. |
| `And <sentence>`, `But <sentence>` | Carries on with what the line before it is: another step after a `When`, another thing found after a `Then`. `And eventually <sentence>`, after a `Then`, is found a moment later. |

An empty line and a line that starts with `#` say nothing, and set the steps apart for whoever reads. A journey starts with `When`: where it starts from is its Background, which `given` names, and nothing is found before somebody did something.

**A line finds its formal part by its words**, as a clause finds the condition that says its sentence:

- **A `When`** is the entry of `steps` that says the same `when`. Every `When` has one: what somebody does is an operation called, and the entry says which, by whom and with what. A sentence a case of an operation says is not that case: a scenario says its own steps.
- **A `Then`** takes its formaldef from the entry that says the same `then`, and no `when`. Where none does, it is a sentence in [its short form](#the-forms-of-a-sentence), as under the `and` of an example: decided by the condition that says it, with `(x)` or `(+)` before it or without, or told and not checked.

Every entry of `steps` is said by a line of the journey, and no two say the same `When`, nor the same `Then`: one the journey does not say, or that two say, keeps the file from being read. A sentence may be said by several lines, which are then the same step called again, or the same thing found after another step.

#### A step

| Key | Says |
| --- | --- |
| `when` | The sentence of the `When` it is the formal part of. |
| `call`, `as` | The operation called, by its name, and who calls it: an actor of the world, who is its agent, as [of a case](#an-operation-specificationmoduleoperationsoperationyml-and-an-observation-beside-it). |
| `input`, `then`, `for` | As of a case: what is given, as data or as a text holding an Elo expression; the status answered, and the code of a refusal; the precondition a refused step violates. |
| `triggered by` | What has the operation performed without being asked: a `ReqTrig` of the operation called, in its words, which says its formaldef. **It is checked of the state the step before left.** Where it does not hold, the operation is not called and the step fails: nothing triggers it there. |
| `within` | How long what is found `eventually` is waited for: `15s`, `500ms`, `2m`. The configuration's otherwise, `eventually: { within: '30s' }`, and 10 seconds where neither says. |

**A step is a case, where the journey has arrived.** Everything a case checks is checked of it: its input is of the type of the operation, every precondition holds before its call, its answer has the status and the type said, every `DomPost` and `ReqPost` holds after it, and what the journey says is found. `old` is the state right before that step's call, not the Background. A step that says what it is `for` is a counterexample there: the precondition does not hold in the state the journey has reached, every other does, and it is refused with the status and the code said. A refusal changes nothing: a `Then` after such a step says it in words, `Then the member is refused`, and is told; it has no formaldef, and nothing is found `eventually`. What a scenario says is read with the suite, by `--check` too: a line that is none of a journey, a `When` no entry says, a step that names no operation, an input said as data that is not of its type.

**A step reads the state, and nothing else of the steps before it.** What it needs of what was made earlier, the number a mailbox was given, it finds where the journey has arrived: its `input` is then an Elo expression, `"{ id: first(mailboxes).id }"`, as that of a case may be, and the formaldef of a `Then` reads the state as any clause does. A step has no name, and what one answered is said by the `Then` right after it.

**A scenario stops at its first step that fails**: those after it would start from a state nobody said, and are told as not run.

```
A mailbox is connected, then synchronised — a scenario · from test/base · scenarios/a-mailbox-is-connected.yml
  ✓ step: a member connects a mailbox  — member · ConnectMailbox  eventually, after 840 ms
  ✗ step: the mailbox is synchronised again, on the clock  — member · SyncMailbox, triggered
      ReqTrig "it was synchronised long ago" does not hold before the call: nothing triggers SyncMailbox in the state the scenario has reached
  · step: a member connects the same mailbox again  (not run)

1 scenarios: 0 pass, 1 fail; 3 steps, 1 pass, 1 fail, 1 not run, in 1 s
```

**A run takes the scenarios after the cases**, or alone: `--scenarios` runs them and no case, `SCENARIO=<text>` those whose name or file holds that text. A run narrowed to some cases (`O=`, `METHOD=`, `CASE=`, `ROBUST=`) runs none. The fast run leaves out their `(+)` sentences, as it does those of a case; `FAILFAST=yes` stops at the first scenario that fails; `LOG_LEVEL=DEBUG` shows under each step what it sent and was answered. A step that fails is a run that fails, and the report keeps what each step decided. [The explorer](explorer.md) shows a scenario as its journey says it, a line each, with the formal part of each line under it, folded.

**What is found `eventually` is said in a scenario alone.** A case is of the state right after its call, and waits for nothing: under an example of an operation, the key keeps its file from being read.

## A formaldef

Of a clause, a condition, a predicate or a function: an expression in [Elo](https://elo-lang.org), over the names of the moment it is said at. That of a clause is true or false. A precondition speaks of the state the call starts from, a postcondition of the state it reaches: the state has no prefix, and a postcondition reads what there was through `old`.

| | |
| --- | --- |
| `input`, `output` | What the operation is given, and what it answers. |
| `<state>` | A state variable at the moment of the clause, as the requester is told it by its route; `null` where the route refuses them. A route that fails (500 and above) tells no state: the case could not be run. |
| `<item>(key)` | One item of a collection, by what its state says it is known by: `board(input.id)`, `board(output.id).name`; `null` when it is not there, for who looks. |
| `<predicate>`, `<function>(…)` | A predicate or a function of the suite, said of the state at that moment: `signedIn`, `seesBoard(input.id)`, `board(output.id).name`. |
| `old.<state>`, `old.<item>(key)`, `old.<function>(…)` | In a postcondition: the same, before the call. |
| `seenBy.<actor>.<state>`, `seenBy.<actor>.<item>(key)`, `seenBy.<actor>.<function>(…)` | The same through somebody else's eyes; `old.seenBy.…` before the call. Naming an actor so signs them in for the case. |
| `db.<state>`, `db.<item>(key)` | The same state variable as the database shows it: its table as a list of rows, each its key and the attributes its state names, and one row by its key. Behind the front door, so it moves when the schema does: the clause that reads it is marked `(+)`, and the fast run does not check it. Elo's parser says whether an expression names `db`, not a pattern; what is handed `_` whole (`fetch(_, 'after')`) is not followed. |
| `world` | What the runner knows: what `world.yml` says, `actors` among it (what each signs in with, by name), and `requester`: the name the world gives who calls in the case, and what they sign in with (its `name` is that name, even of somebody who signs in with a `name`). |
| `nothingChanged` | In a postcondition: everything observed is as it was before the call, for the requester and for whoever looks on. In the complete run, in the database too. A case that says it looks at every state, whole. |
| `_` | What was observed, whole: `_.input`, `_.output`, `_.before.<state>`, `_.after.<state>`, `_.world`. |

| Said | Reads |
| --- | --- |
| as a precondition, or as what triggers the operation | `input`, `world`, and the state before. Neither `output` nor `old`. |
| as a postcondition, or the `and` of an example | Everything. |
| as the `input` of a case | `world`, and the state before. |
| in a scenario | As the `input` of a step, what the `input` of a case reads; as the formaldef of a `Then`, what the `and` of an example reads. What is found `eventually` reads the state observed last, and `old` the one before the call. |

A name that names nothing at its moment keeps the file from being read: a state misspelt, `output` in a precondition, a predicate or a function nobody said, a member of `old` or of `db` the suite does not have, a state the database alone shows read without `db.`.

So does a member that no type has, where the suite says the type: of `input` and `output`, which are of the types the operation names; of a state that says its type, and of an item of it; of a row of `db`, which has the columns its state reads. `board(output.id).nam`, `old.me.rol` and `any(seenBy.admin.members, m ~> m.emial == …)` are not read. What has no type is not checked: a state without one, `world`, what a function is given (`withId(boards, 1).nam` is read).

A member of something absent is `null`, not an error. `fetch(record, 'key')` reads a key that is not a name, and `fetch(record, [key])` one that is only known when the expression is applied.

## The files at the root: one file, one section

Each file at the root of `specification/` is the home of one section of [the explorer](explorer.md), under the same name, and the section takes its own words from that file alone. Each says, as its `description`, what its section is about **in the words of the domain**: what the system is, who uses it, what it keeps. Then it lists its citizens, under a key of the same name. Nothing a description says is checked, and nothing is run from it; each is optional, in Markdown.

| File | Says | Its list | Section of the explorer |
| --- | --- | --- | --- |
| `system.yml` | the `name` of the system, and its `description`: what it is, what it is for, how it goes | `modules` | **The system**: Overview, named after it; **The specification**: its modules, listed on the Overview |
| `agents.yml` | `description` | `agents` | The system: Agents |
| `world.yml` | `description` | `actors`, and what else the runner knows | **The tests**: World |
| `backgrounds.yml` | `description` | `backgrounds` | The tests: Backgrounds |

The directories are the modules, a page each, with their operations: **The specification**, what the software must do, apart from **The system**, the domain it acts in, as KAOS sets them apart. Four sections of the explorer are no file's. **States**, **Types** and **Formal mapping**, under The reference, are indexes, of the state every module keeps, and of the predicates, the functions, the conditions and the types every module declares; **Dependency analysis**, under The process, draws [what each module depends on](derived.md#what-a-module-depends-on), of the others. They say nothing of their own, and each of their rows leads to where the citizen is at home, in its module: what a type means is said by the comment above it, `# An amount, in cents, above zero.`. The Types index sets state types, message types and other data apart, by what the states and the operations say of each type: [the rule](derived.md#the-kind-of-a-type) is with every other that opspicy derives.

Who writes a specification and who reads it go by the same structure. The explorer only sets its sections in chapters for its readers, as the files are: **The system**, what anybody reading about the software wants, and **The tests**, what the runner needs and who runs it reads, apart. Two more chapters are no file's: **The process**, what is worked out of the specification and said of it, and **The reference**, its indexes.

```yaml
# system.yml
name: Splitter
description: |
  A group's shared expenses, and who owes whom.

  Friends on a trip, flatmates, a team at lunch: somebody pays for some of the group, and the
  others owe them a share. […]

  - Whoever pays [adds an expense](#op-AddExpense): an amount, and who shares it.
modules:
  - name: members
    description: Who is of the group, and who is signed in, and so may do the rest.
  - name: expenses
    description: What the group spends, and who owes whom.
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
| `modules` | The **modules**, of `system.yml`: every directory of the specification, and no other, in the order they are read and shown. A type is declared before it is used, so a module is listed after those whose types its own are made of. |
| `agents` | The **agents**: who performs the operations. One may say it `is` another, and then performs whatever the other does: `is: Member` of an Administrator. |
| `backgrounds` | The **Backgrounds**: the states a case starts from, each by the name the configuration sets it by. |

`world.yml` says what the runner knows, and is what a formaldef reads as `world`, its description aside:

| | |
| --- | --- |
| `actors` | The **actors**: who may call. Each a name, a description, the agent they are (`is`), and what they sign in with (`with`): whatever the configuration's `signIn` uses. One with nothing is not signed in. |
| anything else | What the system told once and the runner is to know: a token a seed planted. `requester` is not for the file to say: it is who calls, in each case; nor `description`, which is the file's. |

## State variables

The state of a system is made of **variables**: what it keeps, and what an agent can observe of it. Each is said once, whatever shows it, by the module that keeps it: in its `state.yml`, a list of them, as its predicates and its functions are. Every module reads the state of every other, by its name: where a state is said decides where it is at home, and [what depends on what](derived.md#what-a-module-depends-on). A variable that holds many things of a kind is a **collection**, and says what one of them is read by, its `item`, and known by, its key: an expression then reads all of them, `boards`, or one, `board(input.id)`.

```yaml
# boards/state.yml
- name: boards
  description: The boards who looks sees.
  item: board(id)                               # a collection: each board is known by its id
  web:                                          # the front door tells it
    boards: GET /api/boards -> Boards           #   all of them
    board(id): GET /api/boards/:id -> Board     #   and one alone, by its key
  db:                                           # the database shows it
    table: boards
    attributes: [name, shared]
```

```yaml
# members/state.yml
- name: me
  description: What who looks is told about themselves.
  web: GET /api/me -> Profile                   # no collection: read whole, or one attribute of it

- name: sessions
  description: The sessions open, by whose they are.
  item: session(id)
  db: { table: sessions, attributes: [user_id] }   # what the database alone shows: db.sessions
```

A state is said once in the suite, and so is the name of its item: two modules that say the same state keep the suite from being read.

A state variable is named by the formaldefs that read it, as narrowly as they say:

| | Names | Is read by |
| --- | --- | --- |
| `boards` | The collection: which boards there are, and in what order. | `count(boards)`, `boards != null` |
| `board(input.id)` | One item, by its key: whether it is there, and everything of it. | `board(input.id) != null`, `board(input.id) == output` |
| `board(input.id).name` | One attribute of one item. | `board(input.id).name == input.name` |
| `boards(*)` | Every item: each as `board(id)` is. With the collection, all of it. | `boards == old.boards`, which reads `boards` and `boards(*)` |
| `boards(*).count` | One attribute, of every item. | `all(boards, b ~> b.count >= 0)` |
| `me`, `me.language` | A variable that is no collection, whole; one attribute of it. | `me != null`, `me.language == 'fr'` |

`boards(*)` is not written in a formaldef, which is Elo: an expression reads every item by what it does with the collection. It is written in a link, and by a run.

**A key is said of what the operation is given**, in Elo: of `input`, of `output`, of `world`, and of a predicate or a function that reads no state, `balance(me)`. One that gives a list names each of them: `balance(input.sharedBy)` is the balance of each who shares, and of a key of several parts, `share(input.boards, input.members)`, each board with each member. It is decided when a case runs, never from the state: an item a formaldef reads by a key the state gives (`board(first(boards).id)`) is any of them, `boards(*)`. A key that names the answer is not known before the call: `old.board(output.id)` reads every board there was.

**One covers another**: `boards(*)` covers every `board(…)`, an item covers its attributes, `boards(*).name` the `name` of each. The collection itself, `boards`, covers that an item comes or goes and the order of those that stay, and nothing of what an item is. Two items are the same when their keys are said in the same words: `board(input.id)` covers `board(input.id).name`, not `board(output.id).name`.

### What observes a state: `web`, `db`

A **mechanism** observes the state: the front door tells it to somebody, the database shows it to nobody in particular. It is the same state, so a variable says each mechanism that shows it, and a formaldef reads the variable whatever shows it.

| | |
| --- | --- |
| `item` | Of a collection: `board(id)`, the name one item is read by and the attribute it is known by; several, `share(board, member)`, when it takes several to know one. No predicate, function or state has that name. |
| `web` | The route that tells it whole: `GET /api/boards`, a `GET` with nothing to fill in. `-> Boards` after it says the type of what is told, one of a `types.elo`, and a formaldef that misspells a member of it is then not read. `-> EmailsOfBox.emails` says that the state is that member of what the route tells: two states of one route are asked of it once. Or a map, of that route under the name of the state and, under its item, of the route that tells **one item alone**, by its key: `board(id): GET /api/boards/:id -> Board`. A case that reads only items is then told only those. One the route does not tell (a `404`, a refusal) is not there, for who looks. |
| `db` | The `table` that shows it, and the `attributes` read of it: each a column, said with the attribute it is where the state calls it otherwise than the table does, `attributes: [name, filter_json: filter]`. Its rows are known by the key of the item: `key` says the columns that hold it, in its order, when they are called otherwise (`key: [board_id]`). A formaldef reads it as `db.boards`, and one row as `db.board(1)`: what a row has is the columns of the table, by their own names, not what the front door tells. A column is read as the attribute it is called, so that `board(input.id).filter` is the row's `filter_json`, as it is what the front door tells. A state with a `db` says its `item`. |

A state says one of the two at least. One the database alone shows is read as `db.sessions`, never as `sessions`. Whoever looks on (`seenBy.<actor>.`) is told through the front door, as who calls is.

## What a module says: `state.yml`, `predicates.yml`, `functions.yml`, `conditions.yml`, `types.elo`

| | |
| --- | --- |
| `state.yml` | The [state variables](#state-variables) the module keeps. A list of citizens. |
| `predicates.yml` | A **predicate** is a name for something true or false of the state at one moment, said once and read by name in every formaldef: `seesBoard(id)`, whose formaldef is `any(boards, b ~> b.id == id)`, or with nothing to give it `administrator`, `me.role == 'admin'`. A list of citizens. |
| `functions.yml` | A **function** is a name for something read of the state, or of what it is given: `board(id)`, `find(boards, b ~> b.id == id)`; `ids(things)`, `map(things, thing ~> thing.id)`; or with nothing to give it `administrators`. A list of citizens. |
| `conditions.yml` | A **condition** is a sentence several operations say in the same words, with its formaldef, and for some `violated: as <actor> -> <status> <code>`, the status 400 or more and the code both said. Every operation that says the sentence then gets a counterexample: its first example, called by that actor. A list of sentences in [their long form](#the-forms-of-a-sentence), each said once in the suite. |
| `types.elo` | The data exchanged, in the client's own types, each with its description in a comment right above it. A schema is closed: an attribute it does not name is a finding. A type is declared before it is used: the `types.elo` of the modules are read in the order `system.yml` lists the modules. |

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
| `background` | Sets the Background of a case, by its name in `backgrounds.yml`: everything the case starts from. `dbagent(url)` asks [dbagent](https://github.com/enspirit/dbagent) to install the seed of that name, which is the database; a suite whose system meets something else that keeps what it is handed (a mail server, say) has it put back in the same function, `async (seed) => { await mailboxPutBack(); await seeded(seed); }`. |
| `signIn` | Signs an actor in, on their browser, with what `world.yml` says they sign in `with`; throws when they cannot. A scheme is either the cookies a `browser.call` gets (a session), a cookie the browser is given (`browser.cookie('sid', …)`), or a header the browser holds (`browser.header('authorization', 'Bearer …')`, sent with every call it makes: a token of software, say). Every case signs in who calls and whoever looks on, so a sign-in that costs a call costs one per browser per case: [signing in without a call](#signing-in-without-a-call) says how a suite does without. What it throws is told nowhere, since it may hold what they sign in with: the case says that they could not be signed in. |
| `refusal` | The type every refusal has, and the code it carries. And `notOfItsType`, optional: how what is not of the type of an input is refused, a status, and a code if it is to be checked, `'400'` or `'400 request.invalid'`, which [the counterexamples a type gives](#the-counterexamples-a-type-gives) are held to. |
| `eventually` | Optional: `{ within: '30s' }`, how long what [a scenario](#a-scenario-specificationscenariosnameyml) says is found `eventually` is waited for, where its step does not say: 10 seconds otherwise. |
| `database` | Optional: where what the database shows of the state is read, and never written. |
| `originHeader` | Optional: the header a proxy tells the origin of a call by. Given one, each case calls from an origin of its own. |
| `atRest` | Optional: whether the system has nothing under way, asked of the database. `noKeyHeld` is true when no advisory lock is held. Waited for before a Background is set, and after a call that changed something. |

### Signing in without a call

A case sets its Background, then signs in who calls and whoever looks on: where a sign-in is a call that checks a password, a suite spends more time signing in than calling what it specifies. Two ways to do without, both the configuration's.

**A session the Background holds.** The seed holds, for each actor, a session under a token the suite knows, and `world.yml` tells it: the actor signs in `with: { session: the-session-of-ann }`, and `signIn` gives their browser the cookie, with no call. It is the one way where a session is a row of the database, which setting a Background empties.

```ts
signIn: async (browser, { session }) => { browser.cookie('sid', String(session)); },
```

**A token asked once.** Where what signs somebody in outlives a Background (a token the system checks without keeping it, say), the configuration asks for it at the first case, and holds it for the others.

```ts
const tokens = new Map<string, string>();
// …
signIn: async (browser, actor, name) => {
  if (!tokens.has(name)) tokens.set(name, tokenOf((await browser.call('POST', '/login', actor)).body));
  browser.header('authorization', `Bearer ${tokens.get(name)}`);
},
```

Either way a case that specifies the sign-in itself still makes the call, as its operation: what is saved is the sign-in around every other case. Somebody who is to be signed in twice (on another browser, which the operation closes or leaves open) is two actors of `world.yml`, each with a session of their own.
