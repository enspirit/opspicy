# What opspicy derives

A suite says things; opspicy also **computes** some things from what it says. This page lists every category that is computed rather than written: what it is, what it is computed from, the rule, where it shows, and the code that holds the rule. A rule that is not on this page is not a rule opspicy follows: whoever adds one adds it here, with the test that holds it.

Nothing here is guessed: each rule reads only what a file says, and where what is said does not decide, it says so rather than choose.

| | Derived | Shown |
| --- | --- | --- |
| [Reading the suite](#reading-the-suite) | [operation or observation](#operation-or-observation), [the address of a sentence](#the-address-of-a-sentence), [predicate or function](#predicate-or-function), [what reads the database](#what-reads-the-database), [what an agent performs](#what-an-agent-performs), [what a formaldef reads](#what-a-formaldef-reads), [what an operation monitors and controls](#what-an-operation-monitors-and-controls), [the name of the specification](#the-name-of-the-specification) | the explorer, and the problems a suite is told |
| [Planning a run](#planning-a-run) | [counterexamples a condition gives](#counterexamples-a-condition-gives), [who looks on](#who-looks-on), [what a case observes](#what-a-case-observes), [the fast run](#the-fast-run), [gaps](#gaps) | the run, its report, the explorer |
| [Judging a case](#judging-a-case) | [which preconditions are asked](#which-preconditions-are-asked), [a counterexample for the type of the input](#a-counterexample-for-the-type-of-the-input), [what changed](#what-changed), [what an operation may change](#what-an-operation-may-change) | the findings of a case |
| [The explorer](#the-explorer) | [the kind of a type](#the-kind-of-a-type), [the result of a case and of an operation](#the-result-of-a-case-and-of-an-operation), [the lead of a section](#the-lead-of-a-section), [what is masked](#what-is-masked), [the order of what the search finds](#the-order-of-what-the-search-finds) | the explorer |

## Reading the suite

### Operation or observation

- **From:** where its file is: `<area>/operations/` or `<area>/observations/`.
- **Rule:** a file under `observations/` specifies an observation, any other an operation. Nothing in the file says it.
- **Shown:** the kind of the operation, everywhere; an observation is checked to change nothing after every example.
- **Code:** `observes` in [`src/files.ts`](../src/files.ts).

### The address of a sentence

- **From:** where a clause, a condition or a case stands, unless it says a `name`.
- **Rule:** it is named after its place: `CreateBoard/ReqPre/2` (the second `ReqPre` of CreateBoard), `boards/conditions/1`, `CreateBoard/examples/1`, `CreateBoard/examples/1/and/1`; a counterexample a condition gives, `CreateBoard/ReqPre/1/violated`. Its address in the explorer is that name made safe for an anchor, `clause-CreateBoard-ReqPre-2`, and two that would share one keep the suite from being read: `a b` and `a-b` are one address.
- **Shown:** every anchor of the explorer, the review file, the report.
- **Code:** [`src/reading.ts`](../src/reading.ts), [`src/addresses.ts`](../src/addresses.ts).

### Predicate or function

- **From:** the file it is said in (`predicates.yml` or `functions.yml`), and the type Elo gives its formaldef.
- **Rule:** the file decides, unless Elo knows better: a predicate whose formaldef Elo types as something else than true or false, or a function Elo types as true or false, keeps the suite from being read. Where Elo cannot tell (what nothing gives a type), the file is believed.
- **Code:** `decides` in [`src/meaning.ts`](../src/meaning.ts), its use in [`src/files.ts`](../src/files.ts).

### What reads the database

- **From:** the formaldef of a clause, and of the predicates and functions it names.
- **Rule:** an expression reads the database when Elo's parser finds the name `db` where the expression does not bind it itself, or `old.db`, `_.before.db`, `_.after.db`, or `fetch(old, 'db')`: never a member `.db` of something else, a text or a comment. A clause that reads it, itself or through a word, must be marked `(+)`: what it reads is a state variable all the same, which its operation monitors and controls.
- **Shown:** the mark of a clause; which clauses the fast run leaves out.
- **Code:** [`src/behind.ts`](../src/behind.ts).

### What an agent performs

- **From:** `is` in `agents.yml`, and the `agent` of each operation.
- **Rule:** an agent performs the operations that name it, and those that name an agent it also is, following `is` as far as it goes: an Administrator that `is` a Member performs what a Member does. An example is called by an actor who is the agent of its operation, in that sense.
- **Shown:** the page of each agent, its count of operations.
- **Code:** `isA` in [`src/suite.ts`](../src/suite.ts).

### What a formaldef reads

- **From:** the formaldef, as Elo's parser reads it, the [state variables](suite.md#state-variables) of `state.yml`, and the formaldefs of the predicates and the functions it names.
- **Rule:** the expression is followed as Elo would apply it, with what each name stands for in place of a value: a collection, one item of it, a variable that is no collection, or something of what the operation is given. A variable is read **as narrowly as the expression says**, the first that applies:

  | The expression | Reads |
  | --- | --- |
  | `count(boards)`, `boards == null`, `boards != null` | the collection: `boards` |
  | `board(input.id).name`, or the same of an item a `let` names | one attribute of one item: `board(input.id).name` |
  | `board(input.id)`, used any other way: compared, handed on | the item: `board(input.id)` |
  | `map`, `all`, `any`, `filter` or `find` over the collection: what the lambda reads of each item, `b ~> b.count`, and of what `find` gives | one attribute of every item: `boards(*).count`; the item used whole, every item: `boards(*)` |
  | `find(boards, b ~> b.id == input.id)`: a lambda that says the key of the item, and nothing else | that item, as `board(input.id)` is read |
  | `count(filter(boards, …))` | what the lambda reads, and the collection |
  | `boards`, used any other way: compared, handed to another function of Elo | all of it: `boards` and `boards(*)` |
  | `me.language`; `me`, used any other way | one attribute of a variable that is no collection; the variable |

  **A key** is what an item is given, when it reads no state: something of `input`, `output` or `world`, a plain value, a function of Elo of those, or a predicate or a function of the suite that reads no state, said by its name (`balance(me)`). What a lambda names of a list that is given is **each of that list**, where `map`, `all`, `any`, `filter` or `find` applies it: `all(input.ids, id ~> board(id) != null)` reads `board(input.ids)`, every board the list names. A key that the state gives (`board(first(boards).id)`), that is made of what a lambda names (`board(id + 1)`, `owed(share.who)`) or of each of a list the state gives, or that names the answer where the item is read before the call (`old.board(output.id)`), is no key: the item is any of them, `boards(*)`.

  **A predicate or a function** reads what its formaldef reads, of what it is given: `owed(input.to)`, said as `balance(who).balance`, reads `balance(input.to).balance`; `ids(boards)`, said as `map(things, thing ~> thing.id)`, reads `boards(*).id`.

  **When**: before the call, in a precondition and in what triggers the operation (`ReqTrig`), after `old.` in a postcondition, after `_.before.`, and in the input of a case that is an Elo expression; after the call, bare in a postcondition or in what an example alone also shows, and after `_.after.`. What a predicate or a function reads, it reads at the moment of what names it; what it is given is read where it is written (`old.owed(me)`).

  **Through what**: the front door, as who calls; as somebody else after `seenBy.<actor>.`; the database after `db.`. A member, a name a lambda or a `let` binds, and a text are no state. `nothingChanged`, and `_`, `old` or `db` handed whole to something, read what was observed whole, which no variable says.
- **Shown:** what an operation monitors and controls; what a case observes.
- **Code:** `readsOf` in [`src/reach.ts`](../src/reach.ts), and `unparsed` in [`src/variables.ts`](../src/variables.ts), which writes a key.

### What an operation monitors and controls

- **From:** `monitors` and `controls` in the operation's file, when it says them; otherwise [what the formaldefs of its clauses read](#what-a-formaldef-reads): its `DomPre`, `DomPost`, `ReqPre`, `ReqPost` and `ReqTrig`, the conditions among them. Nothing a case says: neither what an example alone also shows, nor an input the state gives.
- **Rule:** an operation **monitors** the state variables it must read to meet its clauses, and **controls** those it may change, as an agent does in KAOS, whatever mechanism shows them: a variable read through somebody else's eyes, or in the database, is the same variable. What its file says is its own, each list apart. What it does not say is derived:

  Derived, an operation **controls** what a postcondition reads after the call: it *may* change it, since a postcondition that reads a variable after the call may as well say it is unchanged (`boards == old.boards`); an observation controls nothing. It **monitors** what it reads before the call, and what it reads after it and does not control. Each list names a variable once, by the widest that is read: `board(input.id)` and not also `board(input.id).name`.

  One reference [covers another](suite.md#state-variables): every item covers each, an item its attributes, and the collection nothing of what an item is. Said, its lists must name state variables as a link does, an observation must control none, and when it says what it monitors, everything its clauses read must be covered by what it monitors or controls.
- **Shown:** on the page of the operation, *derived* where its file says nothing; on the State page, the operations that monitor and control each state; on the page of an agent, what the operations it performs monitor and control, each variable by the widest that one of them names.
- **Code:** `readByClauses`, `reachOf`, `refsSaid` and `reachProblems` in [`src/reach.ts`](../src/reach.ts), `refOf`, `covers` and `narrowed` in [`src/variables.ts`](../src/variables.ts).

### The name of the specification

- **From:** `--name=`, the `name` of `system.yml`, the directory of the suite.
- **Rule:** the first of those three that is said. The explorer itself goes by the system's name when `system.yml` says one, and by the specification's otherwise. The served page and its API compute it the same way: the notes of a reader are kept under it.
- **Code:** `nameOf` in [`src/explorer/site.ts`](../src/explorer/site.ts), and in [`src/explorer/document.ts`](../src/explorer/document.ts).

## Planning a run

### Counterexamples a condition gives

- **From:** the conditions of `conditions.yml` that say `violated: as <actor> -> <status> <code>`, and the operations that say their sentence.
- **Rule:** an operation that says such a condition gets one counterexample for it: its first example, called by that actor, expected to be refused with that status and code. It gets none when it has no example, or when its first example is already called by that actor.
- **Shown:** "[from a condition]" in the run and the explorer.
- **Code:** `generated` and `casesOf` in [`src/planning.ts`](../src/planning.ts).

### Who looks on

- **From:** the formaldefs of an operation's clauses and of the `and` of a case, and an input that is an Elo expression.
- **Rule:** every actor named as `seenBy.<actor>`, but in what triggers the operation, which is told, is signed in for the case, and the state is observed through their eyes too, before and after.
- **Code:** `witnessesOf` in [`src/planning.ts`](../src/planning.ts).

### What a case observes

- **From:** [what the case reads](#what-a-formaldef-reads): the clauses of its operation that the run checks (what triggers it is none of them), what the case alone also shows, and its input when the state gives it; what its operation [controls](#what-an-operation-monitors-and-controls); and the mechanisms of the run.
- **Rule:** the complete run observes every state variable, whole, by every mechanism that shows it: through the front door as who calls and as each who looks on, and in the database. So does any case that reads what was observed whole (`nothingChanged`), through the mechanisms of its run.

  Any other case observes, before the call and after it:
  - each variable it reads, through the eyes it reads it with: who calls, somebody who looks on, the database where the run reads it;
  - each variable its operation controls, as who calls is told it, so that a call that is refused is seen to have left it as it was.

  A variable is looked at **whole**, unless every reference to it names an item, by a key: then **those items alone**. A key is decided for the case, from what the operation is given, answers and knows of the world; one that gives a list names each of them. One that gives nothing at that moment (before the call, the answer; after a refusal, what the answer would have named) names no item to look at; one that cannot be decided has its variable looked at whole.

  Each mechanism shows an item its own way. The front door tells one by the route `state.yml` says for it, `GET /api/boards/:id`, asked once per item, and the variable whole where no such route is said; a route is asked once however many variables it tells. The database selects the rows of those keys.

  An input the state gives is known once the state is: what it reads is looked at first, then what the case reads of what it is given.
- **Shown:** what a run asks of the system, at `LOG_LEVEL=TRACE`; how long it is.
- **Code:** `readByCase` in [`src/reach.ts`](../src/reach.ts), `itemsNamed` in [`src/variables.ts`](../src/variables.ts), `planOf`, `throughTheFrontDoor`, `selecting` and `inTheDatabase` in [`src/observing.ts`](../src/observing.ts), their use in [`src/running.ts`](../src/running.ts).

### The fast run

- **From:** the marks of the clauses.
- **Rule:** in the fast run, a clause marked `(+)` is told and not checked, as if it had no formaldef; every other clause is checked as in the complete run. Nothing is read behind the front door, and each case observes [what it reads and what its operation controls](#what-a-case-observes), as narrowly as they are named, rather than every state. So "nothing changed" and [what it may change](#what-an-operation-may-change) are said, in the fast run, of what was looked at both before and after the call: a run is as long as what each case touches, and not as the whole system.
- **Code:** `mustOnly` in [`src/planning.ts`](../src/planning.ts), `asking` in [`src/world.ts`](../src/world.ts), `seenTwice` in [`src/observing.ts`](../src/observing.ts).

### Gaps

- **From:** the clauses and the cases of an operation, those conditions give included.
- **Rule:** in this order, an operation has a gap
  1. when it says no `DomPre`, or no `DomPost` (an observation is asked neither);
  2. when it has no example;
  3. for each `ReqPre` no counterexample is `for` (a `DomPre` need not be shown refused).
- **Shown:** under the operation in the run, in the report, on the page of the operation, and counted in the last line of a run. A gap is told, and never fails a run.
- **Code:** `gapsOf` in [`src/planning.ts`](../src/planning.ts).

## Judging a case

### Which preconditions are asked

- **From:** the kind of the case, what it is `for`, and whether a condition gave it.
- **Rule:** of an example, every precondition must hold. Of a counterexample, the one it is `for` must not hold, and every other must; of one a condition gave, only the one it is for is asked, since who violates a condition (somebody not signed in) violates more.
- **Code:** `preconditions` in [`src/judging.ts`](../src/judging.ts).

### A counterexample for the type of the input

- **From:** `for` of a counterexample, and the `input` of its operation.
- **Rule:** a counterexample whose `for` is the name of the operation's input type is for the type: its input must *not* be of that type, and every precondition the operation says must hold. Any other case's input must be of the type: an example's, and a counterexample's for a precondition, which otherwise violates more than what it is for.
- **Code:** `isForType` in [`src/suite.ts`](../src/suite.ts), `inputMisfit` in [`src/judging.ts`](../src/judging.ts).

### What changed

- **From:** the state observed before and after the call: each state variable as who calls is told it, as whoever looks on is, and as the database shows it; and, where the case did not look at everything, what it saw both times.
- **Rule:** two values are the same when their JSON is. What differs is named as a [state variable](suite.md#state-variables) is, as narrowly as it is seen:
  - of a collection, whose items are known by their key (in the database, by the columns that hold it): an item that is there and was not, or was and is no more, `board(7)`; an attribute of an item that stayed, `board(1).name`; and the order of those that stayed, `boards`, which an item that comes or goes does not change;
  - of a variable that is no collection: an attribute of it when it is a record, `me.language`; the variable otherwise;
  - of what has no parts to be named by (a collection told to nobody, items with no key or two of one key): the variable, whole.

  A column of the database that `state.yml` says is an attribute (`filter_json: filter`) is named as that attribute. Where a case looked at some items of a collection, what changed is said of those. It is one state, so what changed is named the same whoever saw it; "nothing changed" also says who did: `seenBy.admin.board(7)`, `db.board(7)`. A counterexample, an observation, and an operation entered by `GET` must change nothing.
- **Code:** `changed` in [`src/judging.ts`](../src/judging.ts), `changeText` in [`src/variables.ts`](../src/variables.ts).

### What an operation may change

- **From:** [what changed](#what-changed) in an example, and [what the operation controls](#what-an-operation-monitors-and-controls), each key decided from what the operation was given and answered.
- **Rule:** after an example of an operation that is no observation and not entered by `GET`, everything that changed must be covered by what it controls; what is not is a finding, `"board(7).name" changed, which RenameBoard does not control`. Whoever saw it change: who calls, somebody who looks on, the database. The collection covers an item that came or went, and the order; an item covers itself, coming and going included, and its attributes; every item covers each. An attribute is one whatever shows it: a column of the database is named by the attribute `state.yml` says it is (`filter_json: filter`), and by its own name otherwise. A key that gives a list names each of them, one that gives nothing names no item, and a key is the same as its text: the row of number `7` is the item one mechanism knows as `'7'`. A variable that was told to nobody before or after the call, read as nothing, did not change for who looks: what changed is whether they see it, as a sign-in does. More than eight are told as eight, and how many more.
- **Code:** `uncontrolled` and `controlled` in [`src/judging.ts`](../src/judging.ts), `allows` in [`src/variables.ts`](../src/variables.ts).

## The explorer

### The kind of a type

- **From:** `state.yml` (the type each state says it tells) and the operations (their `input` and `output`).
- **Rule:** each type of a `types.elo` is, the first that applies:
  1. a **state type**: a state says its route tells it, whole or one item alone, or tells a list of it (`Expense`, when a state tells `Expenses = [Expense]`);
  2. a **message type**: an operation is given it or answers it;
  3. **other data**.

  A type that is both a state type and what an operation answers is a state type. No file says a type's kind: a message type no operation uses yet is other data.
- **Shown:** the three tables of the Types index.
- **Code:** `typeKindsOf` in [`src/explorer/wiki.ts`](../src/explorer/wiki.ts).

### The result of a case and of an operation

- **From:** the cases of the specification, and those of a report.
- **Rule:** each case of the specification is joined to the first case of the report not joined yet with the same kind, the same `when` and the same origin (written, or given by a condition). A case with no report is *not run*; one with findings *failed*, otherwise *passed*. An operation failed when one of its cases did, passed when every case run passed, and was not run when none was.
- **Code:** `joined` and `resultOf` in [`src/explorer/wiki.ts`](../src/explorer/wiki.ts).

### The lead of a section

- **From:** the `description` of the file a section is the home of.
- **Rule:** its first paragraph, up to the first empty line, leads the section and is what the search tells it by; the rest follows it. Without a description, how opspicy reads the section leads.
- **Code:** `described` in [`src/explorer/html.ts`](../src/explorer/html.ts), `homePage` in [`src/explorer/pages.ts`](../src/explorer/pages.ts).

### What is masked

- **From:** what the world holds: what each actor signs in with, and every other value of `world.yml`, at any depth.
- **Rule:** a text that is one of those values is shown as `•••`, and so is the part of a longer text that is one of eight characters or more. A shorter one is hidden where it stands alone, and left inside a sentence: it is a name as often as a secret.
- **Code:** [`src/explorer/masking.ts`](../src/explorer/masking.ts).

### The order of what the search finds

- **Rule:** [the explorer's reference](explorer.md) says it: by kind, in a fixed order, the best first; a word is worth most in a name, least in a formaldef.
- **Code:** [`src/explorer/script/ranking.js`](../src/explorer/script/ranking.js).
