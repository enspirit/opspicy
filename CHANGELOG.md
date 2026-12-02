# Changelog

What changed from one version of opspicy to the next, and what a suite written for the one before has to do. Each version is tagged `v<version>`, and is the package `@enspirit/opspicy` and the image `enspirit/opspicy` of that number.

## 0.9.0, 2026-12-02: scenarios, the journeys of a user; and what is not of its type, refused in every way the type gives, and told before a run

**A suite says scenarios**: user journeys, what somebody does with the system, call after call, and what they find. A chain of operations from one Background, each called from the state the one before left, a file each in `specification/scenarios/`. A case is one call, and what takes several had no place: that what is made is there to be read, that what was refused once is taken the second time, that what was asked is done a moment later. A scenario is written for somebody to say whether the journey is the right one: it says it first, in words alone, a line each, `When …` then `Then …`, and after it what each line is, formally.

That what is given is of the type of its `input` is a precondition of every operation, which the type says whole and no clause says. Two things follow from it that a suite had to do by hand.

**The counterexamples a type gives are made by opspicy, when a run asks**: `--fuzzed`. An example of the operation, its input changed in one way so that it misses the type by that alone, once for each way the type can be missed, and held to be refused as the system refuses what is not of its type.

**A case whose input is not what its operation takes is a problem of the suite**, told when the suite is read: by `--check`, which needs no system, and before a run calls anything. It was found by a run alone, at its first call.

A suite whose cases pass has nothing to change, and a run that does not ask for them makes no case more than it did. A suite that holds a case which could not pass is no longer read, and says which.

### Added

- **Scenarios: `specification/scenarios/<name>.yml`**, which is no module and which `system.yml` does not list. A scenario says its `name`, its `description`, the Background it is `given`, set once, and its `journey`: a text, a line each. `When <sentence>` is a step, an operation called; `Then <sentence>` what is found right after it; `Then eventually <sentence>` what is found a moment later; `And` and `But` carry on with the line before. [`doc/suite.md`](doc/suite.md#a-scenario-specificationscenariosnameyml) is its reference.
- **`steps`, the formal part of a journey**: one list, an entry for a line, found by its sentence, as a clause finds its condition, and usually written in the order of the journey. Of a `When`, the `when` it is the formal part of, the operation it calls, `call`, who calls, `as`, and its `input`, `then` and `for`, as a case says them: every `When` has one, and a case of an operation that says the same sentence is not taken for it. Of a `Then`, an entry that says `then`, its sentence, and no `when`, with its `formaldef`; a `Then` no entry says is decided by the condition that says it, or told.
- **A step is a case, where the journey has arrived**: its input is of its type, every precondition holds before its call, its answer and every postcondition after it, and `old` is the state right before that step's call. One that says what it is `for` is a counterexample in the state the journey has reached, and a `Then` after it says so in words, told. A scenario stops at its first step that fails, and those after it are told as not run.
- **A step reads the state, and nothing else of the steps before it**: what one made is found where the journey has arrived, by an `input` that is an Elo expression, as that of a case may be, or by the formaldef of a `Then`. A step has no name.
- **`Then eventually`, and `within`**: what is found a moment after the call of a step. The state is observed again and again, at an interval that grows from 25 ms to a second, until every such sentence holds of one same observation or the time has passed: the step's `within` (`15s`, `500ms`, `2m`), the configuration's `eventually: { within: '30s' }`, or 10 seconds. What was last seen is told of what never held.
- **`triggered by`**: a `ReqTrig` of the operation a step calls, which says its formaldef, checked of the state the step before left. Where it does not hold the operation is not called, and the step fails. A trigger was read and never checked.
- **`--scenarios`, `SCENARIO=<text>`**: the scenarios alone, all of them or those whose name or file holds that text. A run of the whole suite takes them after its cases; one narrowed to some cases (`O=`, `METHOD=`, `CASE=`, `ROBUST=`) takes none. `--fast` leaves out their `(+)` sentences, `FAILFAST=yes` stops at the first that fails, and a step that fails is a run that fails.
- **`--check` reads the scenarios**, and says how many there are: a line that is none of a journey, a `When` no entry says, an entry the journey does not say, a step that names no operation, an input said as data that is not of its type, a `triggered by` that is no trigger of the operation.
- **The report keeps the scenarios**, `scenarios`: each with its file, its name, what kept it from starting, and its steps, each with its sentence, the operation it called, whether it ran, what did not hold and its time. A report written before has none, and is read as before.
- **The explorer has the scenarios, under The tests**: a page that lists them, and a page each, which is its journey as it is said, a row each line (`Given`, `When`, `Then`), with what the last run decided of each step, and whether a `Then` is checked in a column of its own. What a line is, formally, is under it, folded as a formaldef is. The page of an operation leads to the scenarios that call it. A suite that says none shows nothing more. Scenarios are run by the command, not from the page.
- **The example says one**: [the group spends, then settles](example/suite/specification/scenarios/the-group-spends-then-settles.yml).
- **`--fuzzed`, `FUZZED=yes`: the counterexamples made from the type of each input**, run with the cases the suite says; `ROBUST=fuzzed` runs those alone. For each operation that says its `input` and has an example: an attribute that is required left out, one the type does not name added, a value of another kind (a text for an `Int`, a list for a text), each constraint broken alone (a blank text, a number past its bound, a list that repeats itself), a part of the route among them, `DELETE /api/boards/x`. Each is told `[from the type]`, by what it changes: `.shared: a text for a Bool`. Never made by default: they are many, and a run stays the size the suite says. [`doc/suite.md`](doc/suite.md#the-counterexamples-a-type-gives), and [the rule](doc/derived.md#counterexamples-a-type-gives).
- **`refusal.notOfItsType`, in `config.ts`**: how the system refuses what is not of the type of an input, a status, and a code only if it is to be checked: `'400'`, or `'400 request.invalid'`. Such a case is held to it, and to the label of the constraint it breaks as its code where the type gives it one: `String(s | 'boards.nameRequired': !isBlank(s))` is refused as `400 boards.nameRequired`. Optional: a run that asks for these cases where it is not said is not started, and no other run misses it.
- **An input the state gives is changed too**, once the case knows it: where the type says something must be, since what a list holds is not known before.

### Changed, and breaking: the suite

- **An input said as data is held to the type of its operation's `input`**, as a run holds it, and in the same words: that of an example is of it, `example "a board is removed": the input is not a BoardId: .id: expected Int, got "first"`; so is that of a counterexample for a precondition, which otherwise violates more than what it is for; and that of a counterexample `for` the type is not of it, on purpose. A file with a case that says otherwise is not read. [`doc/suite.md`](doc/suite.md#an-operation-specificationmoduleoperationsoperationyml-and-an-observation-beside-it).
- **A directory `specification/scenarios/` is no module**: a module called so is renamed.
- **An input the state gives is known when the case runs**, as before: an expression in Elo is read for what it names, and what it gives is held to the type once the Background is set.

### Changed, and breaking nothing

- **`eventually` under a case of an operation is told as what it is**: said in a scenario alone, since a case is of the state right after its call. The file was not read before either, the key being none a case says.
- **`opspicy upgrade` still tells such a case in its own words**, with what to do of it, where the suite it rewrote holds one: it is not told as a suite that cannot be read.

## 0.8.0, 2026-12-02: a formaldef is said in the long form

A sentence said its formaldef in two forms, after it as `- (x) it has a name: "!isBlank(input.name)"`, or in its long form. **The first is no longer read**: a formaldef of its own is said in the long form, as `description` and `formaldef`, and nowhere else. A sentence that has none, which a condition decides or that is told, is still said alone, with its mark.

A suite of 0.7 is not read as it is where a sentence says its formaldef after it, and is rewritten by `opspicy upgrade`: [how to upgrade from 0.7](#how-to-upgrade-from-07) is below. Who runs a suite has nothing else to change, and neither has who reads its explorer: a clause is shown as it was.

### Changed, and breaking: the suite

- **`sentence: formaldef` is no longer read**, under `DomPre`, `DomPost`, `ReqPre`, `ReqPost` and `ReqTrig`, under the `and` of a case, and in a `conditions.yml`. A file that still says one is told so, with the sentence, and names `opspicy upgrade`. [`doc/suite.md`](doc/suite.md#the-forms-of-a-sentence) says every form a sentence is written in, with a mark and without, and what each makes of it.

  ```yaml
  ReqPre:
    - (x) the requester is signed in         # a condition decides it: the sentence alone, with its mark
    - description: it has a name             # was: - (x) it has a name: "!isBlank(input.name | '')"
      formaldef: "!isBlank(input.name | '')"
  ```

- **The long form says no mark, as before, and one at the start of its description is now told**: `description: (x) it has a name` keeps the file from being read. It was read as a sentence that starts with `(x)`, which no condition decides and no counterexample can be for, so that what was meant to be checked was told, and nothing said so.
- **A mark is said before a sentence alone only**, so `(x)` and `(+)` say that a condition decides the sentence, and `( )` that nothing does. What the long form is, is derived as it was: checked when it has a formaldef, its own or a condition's, in the complete run only when that reads the database, and told when it has none.
- **`(+)` can no longer be chosen for a formaldef said beside its sentence.** In 0.7, `- (+) others see it: seenBy.admin.me != null` kept for the complete run a clause that reads no database. In its long form that clause is checked in the fast run too. To keep it for the complete run, its formaldef is said as a condition, and the sentence alone with `(+)`.

### How to upgrade from 0.7

`opspicy upgrade` rewrites a suite of 0.7 in place, and says what it did:

- **Each sentence that says its formaldef after it says it in its long form**, in the operations and the observations of every module, their cases included, and in its `conditions.yml`. The formaldef is kept as it was written, in a line or in a block, with its quotes and the comment after it, and so is the rest of the file. A sentence alone is left as it is.
- **Its mark goes.** `(x)` said what the long form is of itself. A `(+)` whose formaldef reads the database too. **One whose formaldef reads no database is told**, with its file: it is now checked in the fast run too, and is the suite's to say as a condition if it is to be kept for the complete run.

Commit before, and read the difference after. Run again, it finds nothing to do.

## 0.7.2, 2026-12-01: the dependencies of a specification of some size

On a specification of some size, a drawing of every citizen that depends is too much to read whole, and the question most asked of it is a narrower one: where is this type, this predicate, this function used?

Nothing of a suite changes.

### Added: the explorer

- **A drawing of citizens hides the kinds that are not ticked.** In the menu of the heading over it (⋯), a box for each part it has: State, Predicates, Functions, Conditions, Types, Operations. A kind that is not ticked is hidden with every wire that ends at it, and what is left is placed again. The choice is that of every drawing, and is remembered. [`doc/explorer.md`](doc/explorer.md#the-kinds-a-drawing-shows).
- **The Dependency analysis page has the switch "In detail"**, as the page of a module has: every citizen that depends, of all the modules, joined to what it depends on, with the same boxes to tick. The drawing by name has them too.
- **What a drawing shows is chosen in the menu of its heading** (⋯): the switch "In detail" is there, with the boxes under it, and takes no room on the page. It opens with no script.
- **⇄ at the end of a row says where its citizen is used, and what it uses**, in a dialog: in every module, its own among them, by kind, each name leading to its citizen. A condition is listed with the operations that say it. The document says every use as `#uses`. [`doc/explorer.md`](doc/explorer.md#where-a-citizen-is-used).

### Changed, and breaking nothing

- **The dependencies are explained in one sentence.** The page of a module no longer says, under Dependencies, how its drawing is read, nor does the Dependency analysis page under each of its headings: the drawings and their legends tell it, and [`doc/derived.md`](doc/derived.md#what-a-module-depends-on) how it is derived.

## 0.7.1, 2026-12-01: the explorer's API, from a container, when the operator says so

A container must listen on every address for its port to be published, and the explorer's API refused any address that is not this machine, since a run empties the database the suite's `config.ts` points at. So `--api` could not be served from a container. **`--allow-api-on-any-host`** is the operator's word that the stack may be emptied, and with it `--api` is accepted on any address, `--host=0.0.0.0` for one.

Nothing of a suite changes, and nothing changes without the flag: `opspicy serve --api` on a laptop is refused a host that is not this machine, as before, and the refusal now names the flag.

### Changed, and breaking nothing

- **The flag lifts the machine check only.** With it, a request's host is this machine, or an address (IPv4 or IPv6), never another name: a name of another site can be made to lead to any address (DNS rebinding). The origin of a request is still the page's own, so a page of another site is refused, and so is every request from another origin. [`doc/explorer.md`](doc/explorer.md#served-with---api).

## 0.7.0, 2026-12-01: the modules of a system, in its order, each with its state

What a specification is divided in is the **modules** of the system, no longer areas: `system.yml` lists them, and **they are read in the order it lists them**, which is the suite's to choose. Each says **the state it keeps**, in a `state.yml` of its own, as it says its predicates, its functions, its conditions and its types. There is no `areas.yml`, no `state.yml` at the root, and no `_shared`: nothing a suite says is said outside a module, and no module has a standing of its own.

The explorer follows: its menu has **five chapters**, a page is titled and addressed as the menu names it, and says where it is down to itself.

A suite of 0.6 is not read as it is, and is rewritten by `opspicy upgrade`: [how to upgrade](#how-to-upgrade) is below. Who runs a suite has nothing else to change: the runner and the report it writes are what they were, but for the order the operations are run in. Who calls the explorer's API, or keeps addresses of it, has: a module is called a module there too, and five pages have another address.

### Changed, and breaking: the suite

- **`system.yml` lists the modules, as its `modules`**: each a name, that of its directory, and a description, as `areas.yml` said its areas. Every directory of the specification is a module it lists, and nothing else is one. `areas.yml` is no longer read, and a suite that still has one is told so. What it said as its `description` has no page any more: the Overview says what the system does of itself. [`doc/suite.md`](doc/suite.md#the-files-at-the-root-one-file-one-section).
- **The modules are read in the order `system.yml` lists them**, no longer by name. A type is declared before it is used, so a type is at home in the module it belongs to, which is listed before those that use it, wherever its name falls: in the example, `Who` is back in `members`, listed before `expenses`. The operations are run, and the modules shown, in that order too.
- **A state is said by the module that keeps it, in `<module>/state.yml`**: a list of state variables, each written as it was. Every module still reads every state by its name; where a state is said is where it is at home, in the explorer and in what depends on what. A state is said once in the suite. The `state.yml` of the root is no longer read, and its `description` has no page: the States page is an index, as Types is. [`doc/suite.md`](doc/suite.md#state-variables).
- **`_shared` is a module as any other.** It is listed where it is to be read, is not read first unless it is listed first, and is shown under its own name. What many modules say is at home in the module it belongs to, or in one the suite names as it likes.

### Changed, and breaking: the explorer

- **The explorer says module where it said area**, in its pages, in its addresses (`#module-boards` was `#area-boards`) and in its API: `POST /api/runs` takes `{module, mode}` where it took `{area, mode}`. A note a reader took on the page of an area is told, in a review, at an address that is no more.
- **The menu of the explorer has five chapters**, and a page is titled, and addressed, as the menu names it. The system: Overview, Agents. The specification: its modules. The tests: Connection, World, Backgrounds, Runs. The process: Dependency analysis, Review comments. The reference: States, Types, Formal mapping. The connection and the review are in the chapter they belong to, no longer under "Your work", and are still not offered without the script. An address kept from 0.6 leads nowhere where its page was renamed:

  | Page | Was | Is |
  | --- | --- | --- |
  | States | State, `#state` | `#states` |
  | Formal mapping | Formal definitions, `#definitions` | `#formal-mapping` |
  | Dependency analysis | Dependencies, `#dependencies` | `#dependency-analysis` |
  | Runs | Tests, "Last run" in the menu, `#tests`, `#test-area-boards`, `#test-CreateBoard` | `#runs`, `#runs-module-boards`, `#runs-CreateBoard` |
  | Review comments | Review, `#review` | `#review-comments` |

  The address of a citizen is what it was but for a row of an index, which begins with that of its page: `#formal-mapping-predicate-seesBoard`.
- **A state is at home on the page of its module**, under State, before its operations; the States page lists the states of every module, each leading there. The search tells a state by its module.

### Changed, and breaking nothing

- **Who holds a state is no longer derived**: it is the module that says it. A formaldef of another module that reads it with no name in between depends on that module, always: a state that the words of two modules read made neither depend, and now makes the one that does not hold it depend on the one that does. [`doc/derived.md`](doc/derived.md#what-a-module-depends-on).
- **The cases of an operation make nothing depend.** What an example alone also shows (`and`), and the input a case computes, are of a test of the operation, and no part of what it is said to be: the dependency analysis reads the clauses of an operation, and the conditions they say. In the example, `SignIn` and `SignOut` no longer depend on `seesBalances`, which only an example of each named.
- **Every page says where it is, above its title**: its chapter of the menu, the pages above it, each a link, and the page itself, last. `The specification › Members › SignIn`, `The tests › Runs › Members › SignIn`. The first of them was "Specification", a link to the Overview, and the page was not among them.
- **The name of a citizen is a link in every table**, to its own address: a state, a predicate, a function, a condition and a type on the page of their module, an actor, a Background, as an operation already was. A click on it leads to the row and opens its formaldef; a click beside it still folds the row.
- **The theme is one button at the top right of every page**, at the end of the bar of tools: a moon where the page is light, a sun where it is dark, each the theme a click gives. It was a list of three at the foot of the sidebar; the system's theme is still followed until the other is chosen, and again once it is chosen back. Beside it, **the mark of GitHub leads to opspicy's repository**.
- **The page of a module sets its types apart** as the Types index does: state types, message types, other data.

### How to upgrade

`opspicy upgrade` rewrites a suite of 0.6 in place, and says what it did:

- **The areas of `areas.yml` become the `modules` of `system.yml`, in the order 0.6 read them**, `_shared` first and the others by name, each as it was written: every type is declared before it is used, as it was. `areas.yml` is removed. Then put them in the order the system has them, and each type where it belongs.
- **Each state of `state.yml` goes to the `state.yml` of the module that keeps it**: the one module whose predicates and functions read it, by its name or by that of its item; where none does, the one whose operations and conditions do. A state that several read, or none, is put in the first module, and told: it is the suite's to move. `state.yml` is removed.
- What `areas.yml` and `state.yml` said as their `description` is kept as a comment, above `modules` and above the first state, and told: nothing reads it.

Commit before, and read the difference after. Run again, it finds nothing to do.

## 0.6.0, 2026-12-01: what the areas depend on

The explorer **draws what each area depends on**, of the others: the names it says that are at home elsewhere, the conditions, the types, and the states it reads with no name in between. It is drawn for all the areas on a Dependencies page, and for each area on its own page. Nothing of it is written in a suite: who holds a state, what depends on what and the order of the areas are [derived](doc/derived.md#what-a-module-depends-on).

A suite written for 0.5 has nothing to change, and neither has who runs it: install 0.6.0 as you installed the one before. The runner, the suite it reads and the report it writes are what they were.

### Added

- **A Dependencies page, under Index**, with two drawings and the same as tables. Between areas: the areas in a row, those that depend on others first, each with the states it holds and an arc to each area it depends on; an arc is dashed where the area only reads a state of the other with no name in between, and is set apart where it closes a cycle. By name: each operation joined to the predicates and the functions of another area that its own formaldefs name. Then who holds each state, and who reads it from elsewhere. The page reads without its script; with it, what is pointed at shows what it is joined to.
- **The page of an area draws what is around it**, before what the area holds: the areas that depend on it, above it, and those it depends on, under it. One switch, "In detail", shows in its place every citizen that depends, joined to what it depends on, whatever the dependency goes through. The switch needs no script; with it, the choice is that of every area, and is remembered.
- **An area is one box**, by name and in detail, in parts as that of an object diagram: State, Predicates, Functions, Conditions, Types, Operations, those it has.

### Changed, and breaking nothing

- **The example has two areas, and no `_shared`.** The conditions on who is signed in are at home in `members`, and `Who` in `expenses`: the types of an area are read after those of the areas before it by name. The two areas depend on each other, and the Dependencies page of the example says so.

## 0.5.0, 2026-11-30: the suite is run from the explorer

Served with `--api`, the explorer ran one case at a time. It now **runs the suite**: all of it, an area, an operation or one case, each case told as it is run. Its Tests page is one table of every case, under its operation and its area, where a run shows on the rows themselves and a case opens on its log.

A suite written for 0.4 has nothing to change, and neither has who runs it: install 0.5.0 as you installed the one before. The runner, the suite it reads and the report it writes are what they were.

### Changed, and breaking nothing

- **The Tests page is one table of every case, under its operation and its area, and runs from its rows.** A row that holds others says how its cases went, in a bar and in counts; an operation is folded unless a case of it failed. Served, every row has a ▶ that runs what it names, the rows say where the run is as it goes (`queued`, `running…`, `✓ passed`), and it can be stopped. A case that was run opens on what did not hold, its call, its answer and its whole log. The list of what failed and the table of the areas that page had are in that table. [`doc/explorer.md`](doc/explorer.md#running-every-case).
- **A run from the explorer of less than the suite is put into the report there was**, where the explorer was given one, `--report=`: its cases take the place of what the report told of them, and the rest of it stands. One case run again loses nothing of what is known of the others.
- **The explorer can be served under a path.** Its page asks its API beside itself (`api/health`), not at the root of the site (`/api/health`): behind something that strips a path, `/spec/`, it asks its own server there. Served at the root, as `opspicy serve` does, nothing changes.

### Added

- **Every case is run from the explorer, of the suite, of an area or of an operation, or one alone, and told as it is run.** `POST /api/runs` takes `{area, mode}`, `{operation, mode}` or `{case, mode}`, an anchor or none for the whole suite, and answers a line of JSON for each message while the run is under way: what is to be run, each case before and after, and the counts. The server keeps what each case told, its log among it, and `GET /api/ran?case=` tells it. A run that ended is written to the report the explorer was given, `--report=`: the whole suite as the runner writes it, less than that in place of what the report told of the same cases. [`doc/explorer.md`](doc/explorer.md#served-with---api).
- **The example is whole at one address**, in the repository: `npm run training` serves the splitter with the page it gives at its front door under `/app/`, the app as a user has it and what an analyst reads beside it, and the explorer of its suite under `/spec/`, whose cases are run against a splitter of their own. Its suite specifies signing in and out, and a group that spent nothing. [`example/README.md`](example/README.md).

## 0.4.0, 2026-11-29: state variables, and what a case reads

The state of a system is its **state variables**, whatever shows them: a route of the front door and a table of the database observe the same state, and are two mechanisms, no longer two lists. A collection says its item, and a variable is then named as narrowly as a formaldef reads it: the collection, one item by its key, one attribute of it, an attribute of every item. A suite of 0.3 is rewritten for it by `opspicy upgrade`.

What a case reads is **derived from the formaldefs of its clauses alone**, before and after the call, following the predicates and the functions they name. Nothing says what an operation reads or changes: `monitors` and `controls` are removed, and a spec that still has one is refused. The judge checks the clauses of a case and its answer, and nothing else: a change that no clause speaks of is not told, and a refused call that changes the state is not checked. A formaldef that means a frame says it itself, as `_.after.boards == _.before.boards` or `nothingChanged` does.

```yaml
# state.yml
state:
  - name: boards
    description: The boards who looks sees.
    item: board(id)                               # a collection: each is known by its id
    web:
      boards: GET /api/boards -> Boards           # the front door tells them all
      board(id): GET /api/boards/:id -> Board     # and one alone
    db: { table: boards, attributes: [name] }     # the database shows them: db.boards, db.board(1)
```

```yaml
# RenameBoard.yml
ReqPost:
  - (x) the board is renamed: board(input.id).name == input.name
  - (+) the row says so: db.board(input.id).name == input.name   # checked in the complete run only
```

### Breaking: what a suite, or who runs it, has to change

| What changed | What to do | `opspicy upgrade` |
| --- | --- | --- |
| **`state.yml` is one list of state variables**, each with what observes it: its route as `web`, no longer as `formaldef`; its table as `db`, no longer an entry of `relations`, which is gone. A relation of the name of a state is that state, as the database shows it; any other is a state the database alone shows. The form of 0.3 is not read. | Nothing by hand. | Rewrites it: each relation becomes the `db` of the state of its name, or a state of its own. |
| **A collection says its item**, `item: board(id)`, and a formaldef reads one by it: `board(1)`, `old.board(1)`, `seenBy.admin.board(1)`, `db.board(1)`. A predicate or a function is not called as an item is. A state with a `db` says its item: its rows are known by its key. | Give a state that is a collection its item; take away the function that read one. | Makes the item of a state from the function that finds one by its key (`find(boards, b ~> b.id == id)`), and takes that function away. It names after its state the item of one the database shows and that no function reads so, and says which: rename them. |
| **`monitors` and `controls` are removed.** An operation says neither, and a spec that does is refused, "is removed". Nothing says what an operation reads or changes. | Take the keys out, and any note that justified them. | Takes them out: the line of each, and the lines of its list alone. Says so. |
| **A state the database alone shows is read as `db.<state>`**, as it was; one the front door does not tell is not read without `db.`, and one the database does not show not with it: each is told, and the file is not read. | Nothing, in a suite that read. | Nothing. |
| **A state page has no relation**: an address `#relation-<name>` of the explorer is `#state-<name>`, and the search has no kind `Relation`. A note taken on a relation is kept, and told under what it was about. | Nothing. | Nothing. |

### Upgrading from 0.3

Install 0.4.0 as you installed the one before, then:

```sh
git commit -am 'before opspicy upgrade'    # so that the difference is there to read
opspicy upgrade path/to/suite              # rewrites state.yml and the functions that read one item; removes monitors and controls; says what is left
git diff                                   # a state per relation, an item per collection
opspicy path/to/suite --check              # reads it
opspicy path/to/suite                      # runs it
```

`opspicy upgrade` keeps each file as it was written, but `state.yml`, whose folded texts it folds again. It takes a function away with the comment right above it. A clause that only said that nothing else moved may go: nothing checks that any more.

### Changed, and breaking nothing

- **Two runs.** The complete run checks every clause, `(+)` included, and reads what they read, and the database. The fast run (`--fast`) gives each operation without its `(+)` clauses, as if they had no formaldef, and reads nothing behind the front door. `(x)` is checked in both, `( )` is told in both.
- **The fast run asks for what its cases touch.** Each case observes what its formaldefs read, through the eyes they read it with: a variable whole, or the items its references name, each by the route `state.yml` says tells one. A case that renames a board asks for that board, and not for every board of everybody who looks on. A route that tells two states is asked once. [What a case observes](doc/derived.md#what-a-case-observes).
- **What a case alone reads is observed for that case**: what an example also shows, and an input the state gives, are looked at by the case that says them, and by no other case of the operation.

### Added

- **[State variables](doc/suite.md#state-variables)**: the six ways one is named, `boards`, `boards(*)`, `boards(*).count`, `board(input.id)`, `board(input.id).name`, `me.language`; and a key, said in Elo of what the operation is given, answers and knows of the world: one item, or each of a list, `balance(input.sharedBy).balance`.
- **Keys compare by their text**: a row of number 7 and an item of key `'7'` are one item, as Elo reads `7 == '7'`. What somebody sees, and what the database shows, compare whole as data: an item is bound where a formaldef names it, and there only.
- **The mechanisms of a state**, `web` and `db`, each with its way to show one item: `board(id): GET /api/boards/:id -> Board`, and a row selected by its key. A route may tell a state as a member of what it answers, `-> EmailsOfBox.emails`, so that two states are told by one route.
- **`db.<item>(key)`**: one row of the database by its key, `db.board(input.id).name`, checked against the columns `state.yml` reads, as `db.<state>` is. A column says the attribute it is where the table calls it otherwise, `attributes: [name, filter_json: filter]`: a row that changed is named as the item the front door tells.
- **[What a formaldef reads](doc/derived.md#what-a-case-reads)**, as narrowly as it says, through the predicates and the functions it names, each given what it is given: `owed(input.to)` reads `balance(input.to).balance`.
- **What triggers an operation may say its formaldef**, of the state before the operation is performed: `ReqTrig: - the mailbox was not fetched since: mailbox(input.id).lastSyncAt == null`. It is read as a precondition is, and nothing checks a trigger. In 0.3 a `ReqTrig` with a formaldef kept the file from being read.
- **`Browser.cookie(name, value)`**, in the configuration's type: a browser is given a cookie as if a call had been answered with it, so that somebody whose session the Background holds is signed in without a call. A suite signs in who calls and whoever looks on before every case, and one whose sign-in checks a password spent more time there than in what it specifies: [signing in without a call](doc/suite.md#signing-in-without-a-call).

## 0.3.2, 2026-11-29: a browser signs in by any scheme

A browser holds headers as well as cookies: `browser.header(name, value)` sends one with every call it makes, replacing one of the same name. A system that signs some actors in by a token (its software, say, which no session serves) signs them in with `authorization: Bearer …` in `signIn`, and their cookies stay as they are. A header is never told of by a run: what a call was signed with is not in the report.

### Added

- `Browser.header(name, value)`, in the configuration's type. A suite of 0.3.1 runs as it is: nothing it does calls for a header.

## 0.3.1, 2026-11-28

A fix of 0.3.0: a suite of 0.3.0 runs as it is.

### Fixed

- **A state that is a record, seen by another, is named whole when it changes**: `me`, not `me.language`. 0.3.0 named it by the part that changed, which no operation can control, so that an operation was told it changed what it does control: `"me.language" changed, which ChooseLanguage does not control`.

## 0.3.0, 2026-11-28

A specification says what its system is, in its own words, and the explorer is organised as KAOS sets things apart: the system, its specification, and what tests them. An operation monitors and controls states, and a run holds it to what it controls. A suite of 0.1 or 0.2 is rewritten for it by `opspicy upgrade`.

### Breaking: what a suite, or who runs it, has to change

| What changed | What to do | `opspicy upgrade` |
| --- | --- | --- |
| **`areas.yml`, `agents.yml` and `backgrounds.yml` are maps**, no longer lists: their list is under a key of the same name, beside the `description` the file may say. A list alone is not read. | Nothing by hand. | Rewrites them. |
| **The input of a counterexample is checked against the type of its operation's input**, as that of an example always was. One that is not of the type violates more than the precondition it is `for`, and fails. | Correct its input; or, where sending what is not of the type is what it shows, say `for: <the type>`. | Finds each one whose input is written as data, and says which. |
| **In `world.yml`, `description` is the text of the World page**, no longer a value of the world that a formaldef reads as `world.description`. | Rename it, if a formaldef reads it. | Finds it, and says so. |
| **After an example, every state that changed must be one the operation controls**: one it does not is a finding, `"<state>" changed, which <Operation> does not control`. What an operation controls is derived from its postconditions where its file does not say it, generously, so this fails only an operation that changes a state none of its postconditions speaks of. | Say what the operation controls (`controls: [...]`), or a postcondition of that state. | Says it: only a run shows it. |
| **`opspicy` alone says how it is used**, and no longer runs the suite of the directory it is in. With options only, `opspicy --check`, it still reads that one. | A script that ran `opspicy` with no argument runs `opspicy .`. | Says it: no file shows it. |
| **The explorer goes by the name `system.yml` gives the system**, and so does the specification when it is given none. The notes of a reader are kept, in their browser, under the name of the specification: a suite that names its system starts with no note. Some addresses moved: the page `#words` is `#definitions`, its rows `definitions-…`; the actors are under `#world`, the Backgrounds under `#backgrounds`. | To find earlier notes, give the name they were taken under, `--name=<the directory>`. A note on an address that moved is kept, and told under what it was about. | Says it. |

### Upgrading from 0.1 or 0.2

The suites of 0.1 and 0.2 are written alike. Install 0.3.0 as you installed the one before (`npm install -g @enspirit/opspicy@0.3.0`, `npx @enspirit/opspicy@0.3.0`, the image `enspirit/opspicy:0.3.0`, or a checkout of `v0.3.0`), then:

```sh
git commit -am 'before opspicy upgrade'    # so that the difference is there to read
opspicy upgrade path/to/suite              # rewrites what is in the earlier form, and says what is left to you
git diff                                   # each list now under its key: nothing else moved
opspicy path/to/suite --check              # reads it
opspicy path/to/suite                      # runs it: an operation that changes what it does not control is told
```

With the image: `docker run --rm -v "$PWD":/suite enspirit/opspicy:0.3.0 opspicy upgrade`, without `:ro`, since it writes the suite.

`opspicy upgrade` keeps each file as it was written (its comments, its order, its quotes) and says which it rewrote. Then it says what it found and cannot decide, and, that once, what changed that no file shows: the table above. Run again, it rewrites nothing, and tells again what is still to look at.

### Changed, and breaking nothing

- **The fast run observes, for each case, only the states its operation monitors and controls**, rather than every state: its length follows what the operations touch, and not the size of the system. "Nothing changed" and what an operation may change are said, in the fast run, of those states. The complete run still observes every state, for every case.
- **An operation that says no `DomPre` or no `DomPost` is told as a gap**, and a `DomPre` need not be shown refused. A gap is told, and fails nothing.
- **The clauses of an operation are shown** `DomPre`, `DomPost`, then `ReqPre`, `ReqPost`, `ReqTrig`, whatever the order of its file.

### Added

- **What the system is, in its own words.** Each file at the root of the specification is the home of one section of the explorer, and says what that section is about as its `description`, in Markdown: [one file, one section](doc/suite.md#the-files-at-the-root-one-file-one-section). `system.yml`, new, names the system and says what it is.
- **The explorer goes by the name of the system**, and leads each section with its file's description, then how opspicy reads it. Its sections are in chapters, as the files are: The system (Overview, Agents, State), The specification (its areas, and their operations), an Index (Formal definitions, Types: state types, message types, other data), and Testing (World, Backgrounds, the last run). The actors are under World, the Backgrounds on a page of their own. The page that was Words is Formal definitions, and the button that shows every formaldef is Formaldefs.
- **A counterexample may be for the type of the operation's input**, `for: ExpenseGiven`: its input is not one, on purpose, and that is checked. Refusing what is not of its type is a precondition of every operation, which the type says whole.
- **[Dom and Req](doc/suite.md#dom-and-req-the-transition-and-the-rules)**: what goes in a `DomPre` and a `DomPost` (the transition the operation makes), and what in a `ReqPre` and a `ReqPost` (every constraint on what it is given and what it makes).
- **`opspicy --help`**, `-h` or `help`, and the help of each sub-command, `opspicy serve --help`; `opspicy --version`.
- **`opspicy upgrade [<suite>]`**: rewrites a suite of an earlier opspicy in the form this one reads, and says what is left to do.
- **Monitor and control.** An operation says the states it `monitors` and `controls`, as an agent does in KAOS, or they are derived from its formaldefs: what it reads before the call, and what a postcondition reads after it. The explorer shows them on the page of each operation, of each state, and of each agent, as the union of what it performs; a run holds an operation to what it controls.
- **[What opspicy derives](doc/derived.md)**: every category opspicy computes from a suite rather than reads in it (the counterexamples a condition gives, the gaps, the fast run, the kind of a type, the result of an operation, what is masked…), each with its rule and its code. A test holds the page to the code.
- **The example is a splitter of a group's shared expenses**, whose balances always sum to zero: four specifications that say more than what one call changes, and a fault a run finds only on an amount that does not split evenly. The keeper of boards stays what opspicy's own tests run against, in `test/boards/`.

## 0.2.0

The version that is also a package on npm, `@enspirit/opspicy`: its command, and the type a `config.ts` imports.

## 0.1.0

The first: the runner, the explorer, and the image `enspirit/opspicy`.
