# Status

> **In flight:** nothing.

One suite uses it: [the operations of saras](https://github.com/enspirit/saras/tree/main/tests/operations).

What the notation cannot say yet:

- **One call per case, and a chain of them per [scenario](suite.md#a-scenario-specificationscenariosnameyml).** A scenario says its journey in sentences of its own, each with a formal part of its own: no sentence takes a parameter, none is taken from a case of an operation, and a sentence is a line. A step is a call: nothing is found with no call before it. And what is found `eventually` holds at the end of a wait: that something holds all along one is not said.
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
