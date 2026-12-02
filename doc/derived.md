# What opspicy derives

A suite says things; opspicy also **computes** some things from what it says. This page lists every category that is computed rather than written: what it is, what it is computed from, the rule, where it shows, and the code that holds the rule. A rule that is not on this page is not a rule opspicy follows: whoever adds one adds it here, with the test that holds it.

Nothing here is guessed: each rule reads only what a file says, and where what is said does not decide, it says so rather than choose.

| | Derived | Shown |
| --- | --- | --- |
| [Reading the suite](#reading-the-suite) | [operation or observation](#operation-or-observation), [the address of a sentence](#the-address-of-a-sentence), [predicate or function](#predicate-or-function), [what reads the database](#what-reads-the-database), [what an agent performs](#what-an-agent-performs), [what a formaldef reads](#what-a-formaldef-reads), [what a case reads](#what-a-case-reads), [the name of the specification](#the-name-of-the-specification), [the case a step is](#the-case-a-step-is) | the explorer, and the problems a suite is told |
| [Planning a run](#planning-a-run) | [counterexamples a condition gives](#counterexamples-a-condition-gives), [counterexamples a type gives](#counterexamples-a-type-gives), [who looks on](#who-looks-on), [what a case observes](#what-a-case-observes), [the fast run](#the-fast-run), [gaps](#gaps), [the scenarios a run takes](#the-scenarios-a-run-takes), [what a step observes](#what-a-step-observes) | the run, its report, the explorer |
| [Judging a case](#judging-a-case) | [which preconditions are asked](#which-preconditions-are-asked), [a counterexample for the type of the input](#a-counterexample-for-the-type-of-the-input), [a step of a scenario](#a-step-of-a-scenario), [what holds eventually](#what-holds-eventually) | the findings of a case, and of a step |
| [The explorer](#the-explorer) | [the kind of a type](#the-kind-of-a-type), [what a module depends on](#what-a-module-depends-on), [the order of the modules](#the-order-of-the-modules), [the result of a case and of an operation](#the-result-of-a-case-and-of-an-operation), [the result of a scenario and of a step](#the-result-of-a-scenario-and-of-a-step), [the lead of a section](#the-lead-of-a-section), [what is masked](#what-is-masked), [the order of what the search finds](#the-order-of-what-the-search-finds) | the explorer |

## Reading the suite

### Operation or observation

- **From:** where its file is: `<module>/operations/` or `<module>/observations/`.
- **Rule:** a file under `observations/` specifies an observation, any other an operation. Nothing in the file says it.
- **Shown:** the kind of the operation, everywhere.
- **Code:** `observes` in [`src/files.ts`](../src/files.ts).

### The address of a sentence

- **From:** where a clause, a condition or a case stands, unless it says a `name`.
- **Rule:** it is named after its place: `CreateBoard/ReqPre/2` (the second `ReqPre` of CreateBoard), `boards/conditions/1`, `CreateBoard/examples/1`, `CreateBoard/examples/1/and/1`; a counterexample a condition gives, `CreateBoard/ReqPre/1/violated`; a step of a scenario, `<the name of the scenario>/steps/2`, and what it says, `…/steps/2/and/1`, `…/steps/2/eventually/1`. Its address in the explorer is that name made safe for an anchor, `clause-CreateBoard-ReqPre-2`, and two that would share one keep the suite from being read: `a b` and `a-b` are one address.
- **Shown:** every anchor of the explorer, the review file, the report.
- **Code:** [`src/reading.ts`](../src/reading.ts), [`src/addresses.ts`](../src/addresses.ts).

### Predicate or function

- **From:** the file it is said in (`predicates.yml` or `functions.yml`), and the type Elo gives its formaldef.
- **Rule:** the file decides, unless Elo knows better: a predicate whose formaldef Elo types as something else than true or false, or a function Elo types as true or false, keeps the suite from being read. Where Elo cannot tell (what nothing gives a type), the file is believed.
- **Code:** `decides` in [`src/meaning.ts`](../src/meaning.ts), its use in [`src/files.ts`](../src/files.ts).

### What reads the database

- **From:** the formaldef of a clause, and of the predicates and functions it names.
- **Rule:** an expression reads the database when Elo's parser finds the name `db` where the expression does not bind it itself, or `old.db`, `_.before.db`, `_.after.db`, or `fetch(old, 'db')`: never a member `.db` of something else, a text or a comment. A clause that reads it, itself or through a word, is checked in the complete run only: in its long form it is so of itself, and a sentence alone, which a condition decides, must say `(+)`. What it reads is a state variable all the same, which the fast run does not read.
- **Shown:** the mark of a clause; which clauses the fast run leaves out.
- **Code:** [`src/behind.ts`](../src/behind.ts).

### What an agent performs

- **From:** `is` in `agents.yml`, and the `agent` of each operation.
- **Rule:** an agent performs the operations that name it, and those that name an agent it also is, following `is` as far as it goes: an Administrator that `is` a Member performs what a Member does. An example is called by an actor who is the agent of its operation, in that sense.
- **Shown:** the page of each agent, its count of operations.
- **Code:** `isA` in [`src/suite.ts`](../src/suite.ts).

### What a formaldef reads

- **From:** the formaldef, as Elo's parser reads it, the [state variables](suite.md#state-variables) the modules say, and the formaldefs of the predicates and the functions it names.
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
- **Shown:** what a case reads, and what a case observes.
- **Code:** `readsOf` in [`src/reach.ts`](../src/reach.ts), and `unparsed` in [`src/variables.ts`](../src/variables.ts), which writes a key.

### What a case reads

- **From:** the formaldefs alone: the clauses of its operation, except what triggers it; the clauses of its `and`; and its input when it is an Elo expression. What they name is followed as [what a formaldef reads](#what-a-formaldef-reads) says, through the predicates and the functions they name. Nothing else is: no annotation of the file, no list of the operation, and no mark decides what is read. A mark decides only whether the fast run gives a clause at all, as [the fast run](#the-fast-run) says.
- **Rule:** the variables that those formaldefs read, each as narrowly as its expression says, through the eyes it reads them with (who calls, somebody who looks on, the database). A precondition is read before the call; a postcondition after it, and what it reads through `old` before it; the `and` of a case as a postcondition is. What triggers the operation is no part of what a case reads, since no case checks it. The result is the same for the complete run and the fast run, save that the fast run is given no `(+)` clause, which reads nothing. Where a formaldef reads what was observed whole (`nothingChanged`, `_` handed on), the case reads whole, and says so: no variable is named for it.
- **Shown:** as [what a case observes](#what-a-case-observes), the variables each case looks at, before and after the call.
- **Code:** `readByClauses` and `readByCase` in [`src/reach.ts`](../src/reach.ts), which read each formaldef with `readsOf`.

### The name of the specification

- **From:** `--name=`, the `name` of `system.yml`, the directory of the suite.
- **Rule:** the first of those three that is said. The explorer itself goes by the system's name when `system.yml` says one, and by the specification's otherwise. The served page and its API compute it the same way: the notes of a reader are kept under it.
- **Code:** `nameOf` in [`src/explorer/site.ts`](../src/explorer/site.ts), and in [`src/explorer/document.ts`](../src/explorer/document.ts).

### The case a step is

- **From:** the journey of a scenario, its `steps`, and the conditions of the suite.
- **Rule:** each `When` of the journey is a step, and so is an `And` or a `But` right after one. It is the entry of `steps` that says its sentence as its `when`, and the case that entry says: an example, or a counterexample when it says what it is `for`, whose Background is the scenario's. A `When` no entry says keeps the suite from being read: a case of an operation that says the same sentence is not taken for it.
  Each `Then` after it, and each `And` or `But` after one, is what the step shows: right after its call, or a moment later when it says `eventually`. It takes its formaldef from the entry of `steps` that says its sentence as its `then`, and says no `when`, otherwise from the condition that does, as a clause in its short form; with neither, it is told. The entries are found by their sentence, in whatever order they are written.
- **Shown:** the problems a suite is told; the page of a scenario.
- **Code:** `journeyOf`, `formalOf`, `calledBy`, `checkOf` and `stepOf` in [`src/scenarios.ts`](../src/scenarios.ts).

## Planning a run

### Counterexamples a condition gives

- **From:** the conditions of `conditions.yml` that say `violated: as <actor> -> <status> <code>`, and the operations that say their sentence.
- **Rule:** an operation that says such a condition gets one counterexample for it: its first example, called by that actor, expected to be refused with that status and code. It gets none when it has no example, or when its first example is already called by that actor.
- **Shown:** "[from a condition]" in the run and the explorer.
- **Code:** `generated` and `casesOf` in [`src/planning.ts`](../src/planning.ts).

### Counterexamples a type gives

- **From:** the type of an operation's `input`, as its `types.elo` declares it; an example of the operation; its entry; and how the configuration says what is not of its type is refused, `refusal.notOfItsType`. Only when the run asks for them: `--fuzzed`, `FUZZED=yes` or `ROBUST=fuzzed`.
- **Rule:** the example is the first that says its input as data, or else the first. Its input is changed in one way, so that it misses the type by that and by nothing else, once for each way the type gives:

  | The change | Where | Told as |
  | --- | --- | --- |
  | An attribute that is required is left out. | Each one a record's type requires, but one that fills a part of the route. | `.amount: left out` |
  | An attribute is added that the type does not name. | The input itself, when it is a record that is closed. | `.extra: an attribute the type does not name` |
  | A value of another kind is given: the first of those tried that the type refuses, a text for a number or for true or false, a list for a text, a text for a list or a record. | Every place the type speaks of. | `.shared: a text for a Bool` |
  | A constraint is broken, and no other: the first value tried, around the numbers the constraint names, that the type refuses and that it takes without that constraint. An empty or a blank text, a text of a length, a number, an empty list, and the list given twice over. | Every place whose type says a constraint. One that none of the values tried breaks alone gives no case. | `.amount: 0`, `.name: an empty text (boards.nameRequired)`, `.sharedBy: a list that repeats itself` |

  A place is one where the input has something, an attribute that may be absent and the first item of a list among them, when the input is said as data: each change is then checked to make it one the type refuses, and is left out otherwise. Of an input the state gives, known when the case runs, it is one where the type says something must be: no item of a list, and no list given twice. What the entry takes in its route, or as the query of a `GET`, is a text there: it is given a text and nothing of another kind, is not left out of a route, and nothing is changed inside it.

  Each is a counterexample `for` the type, with the Background and the actor of its example, expected to be refused with the status and the code the configuration says, or with the label of the constraint it breaks as its code, where the type gives it one. It holds the operation to that and to nothing else: no clause is decided of an input that is not of its type, so none is read, nobody looks on, and the state is observed only for an input it gives.
- **Shown:** "[from the type]" in the run, with the change as the sentence of the case. They are no part of what the explorer shows of an operation, nor of its gaps.
- **Code:** `mutationsOf` and `fuzzedOf` in [`src/fuzzing.ts`](../src/fuzzing.ts); `heldBy` in [`src/running.ts`](../src/running.ts).

### Who looks on

- **From:** the formaldefs of an operation's clauses and of the `and` of a case, and an input that is an Elo expression.
- **Rule:** every actor named as `seenBy.<actor>`, but in what triggers the operation, which is told, is signed in for the case, and the state is observed through their eyes too, before and after.
- **Code:** `witnessesOf` in [`src/planning.ts`](../src/planning.ts).

### What a case observes

- **From:** [what the case reads](#what-a-case-reads), and the mode of the run: the complete run reads the database, the fast run does not.
- **Rule:** each state variable the case reads is looked at, before the call and after it, through the eyes it is read with: who calls, somebody who looks on, or the database where the run reads it. A variable is looked at **whole**, unless every reference to it names an item, by a key: then **those items alone**. A key is decided for the case, from what the operation is given, answers and knows of the world; one that gives a list names each of them. One that gives nothing at that moment (before the call, the answer; after a refusal, what the answer would have named) names no item to look at; one that cannot be decided has its variable looked at whole. A case that reads what was observed whole (`nothingChanged`, `_` handed on) looks at every variable, whole, through the front door, and in the database when the run reads it.

  Each mechanism shows an item its own way. The front door tells one by the route its state says for it, `GET /api/boards/:id`, asked once per item, and the variable whole where no such route is said; a route is asked once however many variables it tells. The database selects the rows of those keys.

  An input the state gives is known once the state is: what it reads is looked at first, then what the case reads of what it is given.
- **Shown:** what a run asks of the system, at `LOG_LEVEL=TRACE`; how long it is.
- **Code:** `readByCase` in [`src/reach.ts`](../src/reach.ts), `itemsNamed` in [`src/variables.ts`](../src/variables.ts), `planOf`, `throughTheFrontDoor`, `selecting` and `inTheDatabase` in [`src/observing.ts`](../src/observing.ts), their use in [`src/running.ts`](../src/running.ts).

### The fast run

- **From:** the marks of the clauses, and the mode of the run.
- **Rule:** there are two runs. The complete run checks every clause that has a formaldef, `(+)` included, and reads the database. The fast run gives each operation without its `(+)` clauses, as if they had no formaldef, so they are told and not checked, and each step of a scenario without its `(+)` sentences; every other clause is checked as in the complete run, and nothing is read behind the front door. In both, each case observes [what it reads](#what-a-case-observes), as narrowly as it is named, rather than every state: a run is as long as what its cases touch, and not as the whole system. What `nothingChanged` says is then said of what was looked at, before and after the call.
- **Code:** `mustOnly` and `mustOnlySteps` in [`src/planning.ts`](../src/planning.ts), `asking` in [`src/world.ts`](../src/world.ts), `planOf` in [`src/observing.ts`](../src/observing.ts).

### Gaps

- **From:** the clauses and the cases of an operation, those conditions give included.
- **Rule:** in this order, an operation has a gap
  1. when it says no `DomPre`, or no `DomPost` (an observation is asked neither);
  2. when it has no example;
  3. for each `ReqPre` no counterexample is `for` (a `DomPre` need not be shown refused).
- **Shown:** under the operation in the run, in the report, on the page of the operation, and counted in the last line of a run. A gap is told, and never fails a run.
- **Code:** `gapsOf` in [`src/planning.ts`](../src/planning.ts).

### The scenarios a run takes

- **From:** what the run was asked.
- **Rule:** a run of the whole suite takes every scenario, after its cases. `--scenarios` takes them alone, and `SCENARIO=<text>` those whose name or file holds that text, alone too. A run narrowed to some cases (`O=`, `METHOD=`, `CASE=`, `ROBUST=`) takes none. A scenario signs in, once, whoever calls one of its steps and whoever looks on in one.
- **Shown:** the run, after the cases; its last lines; its report.
- **Code:** `scenariosAsked` and `casesRun` in [`src/selecting.ts`](../src/selecting.ts), `actorsOf` in [`src/chaining.ts`](../src/chaining.ts).

### What a step observes

- **From:** the formaldefs of the clauses of the operation it calls, of its `and` and its `eventually`, of what triggers it, and an input that is an Elo expression.
- **Rule:** as [a case observes](#what-a-case-observes) what it reads, before and after its call: what holds `eventually` is observed with what the step shows right after its call, since it reads the same state, later. What is observed again, while it is waited for, is what the `eventually` sentences read, and nothing else.
- **Shown:** what a run asks of the system, at `LOG_LEVEL=TRACE`.
- **Code:** `stepped` and `eventually` in [`src/chaining.ts`](../src/chaining.ts), `readByCase` and `readByClauses` in [`src/reach.ts`](../src/reach.ts).

## Judging a case

### Which preconditions are asked

- **From:** the kind of the case, what it is `for`, and whether a condition gave it.
- **Rule:** of an example, every precondition must hold. Of a counterexample, the one it is `for` must not hold, and every other must; of one a condition gave, only the one it is for is asked, since who violates a condition (somebody not signed in) violates more.
- **Code:** `preconditions` in [`src/judging.ts`](../src/judging.ts).

### A counterexample for the type of the input

- **From:** `for` of a counterexample, and the `input` of its operation.
- **Rule:** a counterexample whose `for` is the name of the operation's input type is for the type: its input must *not* be of that type, and every precondition the operation says must hold, of one the suite writes; of one [the type gives](#counterexamples-a-type-gives), none is asked. Any other case's input must be of the type: an example's, and a counterexample's for a precondition, which otherwise violates more than what it is for.
- **Code:** `isForType` in [`src/suite.ts`](../src/suite.ts), `inputMisfit` in [`src/judging.ts`](../src/judging.ts).

### A step of a scenario

- **From:** the step, the operation it calls, and the state the steps before it left.
- **Rule:** a step is judged as the case it is, of the state right before and right after its own call: `old` is the state the step before left, and never the Background. What triggers its operation, when it says so, is asked first, of the state before the call: where it does not hold the operation is not called, and the step fails. A step reads the state, and nothing else of the steps before it: what one made is found there, by an `input` that is an Elo expression or by the formaldef of a `Then`. A scenario stops at its first step that fails, and those after it are not run.
- **Shown:** the findings of a step; "(not run)".
- **Code:** `stepped` and `runScenario` in [`src/chaining.ts`](../src/chaining.ts), `judge` in [`src/judging.ts`](../src/judging.ts).

### What holds eventually

- **From:** the `eventually` of a step, its `within`, and that of the configuration.
- **Rule:** once a step has passed as a case, what its sentences read is observed again: 25 ms later, then at an interval that doubles up to a second. They hold when they all hold of one same observation. When the time they are given has passed (the step's `within`, the configuration's `eventually.within`, 10 seconds), those that do not hold of the last observation are told, with what was last seen.
- **Shown:** "eventually, after 840 ms" beside a step that passed; the findings of one that did not.
- **Code:** `eventually` and `WITHIN` in [`src/chaining.ts`](../src/chaining.ts), `withinOf` in [`src/scenarios.ts`](../src/scenarios.ts).

## The explorer

### The kind of a type

- **From:** the states (the type each says it tells) and the operations (their `input` and `output`).
- **Rule:** each type of a `types.elo` is, the first that applies:
  1. a **state type**: a state says its route tells it, whole or one item alone, or tells a list of it (`Expense`, when a state tells `Expenses = [Expense]`);
  2. a **message type**: an operation is given it or answers it;
  3. **other data**.

  A type that is both a state type and what an operation answers is a state type. No file says a type's kind: a message type no operation uses yet is other data.
- **Shown:** the three tables of the Types index, and of the page of each module, for its own types.
- **Code:** `typeKindsOf` in [`src/explorer/wiki.ts`](../src/explorer/wiki.ts).

### What a module depends on

- **From:** every formaldef, as Elo's parser reads its names ([`src/explorer/elo-refs.ts`](../src/explorer/elo-refs.ts)), and where each citizen is at home: a state in the module whose `state.yml` says it, as a word in the module that says it. No file says that a module depends on another.
- **Rule:** a citizen depends on one that is at home in another module, in one of four ways:

  | Through | When |
  | --- | --- |
  | a name | its formaldef names a predicate or a function of the other module. An operation says its own formaldefs: those of its clauses, where no condition gives them. Its cases say none of them: what an example alone also shows, and the input a case computes, are of a test of the operation, and make nothing depend. |
  | a condition | it is an operation, and a condition of the other module gives one of its clauses its formaldef. One that only an example says, as what it also shows, does not. |
  | a type | it is an operation that exchanges a type the other module declares, a type made of one, or a state told as one, which is of the module that holds it. |
  | a state | its formaldef names a state the other module holds, with no name in between. |

  The same four, between two citizens of one module, are **uses** that make no module depend: the explorer tells both where a citizen is used.

  A module depends on another when one of its citizens does. What the formaldef of a condition names, the condition depends on: an operation that says the condition **reaches** it, which is told apart and makes no dependency of its own.
- **Shown:** the page of each module, which draws the module with those it is joined to, in the order of all of them, and in detail every citizen that depends with what it depends on; and the Dependency analysis page: an arc between two modules, with how many citizens of the one depend on the other, dashed when all do by a state; "Each dependency", which says who and on what; the drawing of names, which joins an operation to each predicate and function of another module that its own formaldefs name; "Each name", which also tells who reaches it through a condition; "Who holds a state", which says of each state the module that says it, and who reads it from another.
- **Code:** `dependenciesOf` in [`src/explorer/depending.ts`](../src/explorer/depending.ts), drawn by [`src/explorer/diagrams.ts`](../src/explorer/diagrams.ts).

### The order of the modules

- **From:** [what each module depends on](#what-a-module-depends-on).
- **Rule:** the modules are in a row, a module above those it depends on: the further from one that depends on nothing, the higher, and by name among those as far. Modules that depend on each other in a circle are kept together, in the order that leaves the fewest citizens depending upwards: every order is tried for seven modules or fewer; more are put where most depends downwards, then each is moved wherever that leaves fewer, until no move does. A dependency that still goes up **closes a cycle**. It is not the order `system.yml` lists the modules in, which is the suite's, and the one they are read in: this one is drawn, from what depends on what. Where two orders leave as few, the first tried stands: which dependency of a cycle is told as closing it is then one of several that could be.
- **Shown:** the order of the modules on the Dependency analysis page and on the page of each module, and which arcs are drawn at the left.
- **Code:** `orderOf` in [`src/explorer/depending.ts`](../src/explorer/depending.ts).

### The result of a case and of an operation

- **From:** the cases of the specification, and those of a report.
- **Rule:** each case of the specification is joined to the first case of the report not joined yet with the same kind, the same `when` and the same origin (written, or given by a condition). A case with no report is *not run*; one with findings *failed*, otherwise *passed*. An operation failed when one of its cases did, passed when every case run passed, and was not run when none was.
- **Code:** `joined` and `resultOf` in [`src/explorer/wiki.ts`](../src/explorer/wiki.ts).

### The result of a scenario and of a step

- **From:** the scenarios of the specification, and those of a report.
- **Rule:** a scenario is joined to the one the report has for its file, when that one has as many steps, each saying the same sentence and calling the same operation as the step at its place: a scenario rewritten since the run is *not run*. A step the run did not call is *not run*, one with findings *failed*, otherwise *passed*; a scenario failed when it could not start or one of its steps failed.
- **Code:** `scenarioView` in [`src/explorer/wiki.ts`](../src/explorer/wiki.ts).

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
