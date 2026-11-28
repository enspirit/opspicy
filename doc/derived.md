# What opspicy derives

A suite says things; opspicy also **computes** some things from what it says. This page lists every category that is computed rather than written: what it is, what it is computed from, the rule, where it shows, and the code that holds the rule. A rule that is not on this page is not a rule opspicy follows: whoever adds one adds it here, with the test that holds it.

Nothing here is guessed: each rule reads only what a file says, and where what is said does not decide, it says so rather than choose.

| | Derived | Shown |
| --- | --- | --- |
| [Reading the suite](#reading-the-suite) | [operation or observation](#operation-or-observation), [the address of a sentence](#the-address-of-a-sentence), [predicate or function](#predicate-or-function), [what reads the database](#what-reads-the-database), [what an agent performs](#what-an-agent-performs), [what an operation monitors and controls](#what-an-operation-monitors-and-controls), [the name of the specification](#the-name-of-the-specification) | the explorer, and the problems a suite is told |
| [Planning a run](#planning-a-run) | [counterexamples a condition gives](#counterexamples-a-condition-gives), [who looks on](#who-looks-on), [the fast run](#the-fast-run), [gaps](#gaps) | the run, its report, the explorer |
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
- **Rule:** an expression reads the database when Elo's parser finds the name `db` where the expression does not bind it itself, or `old.db`, `_.before.db`, `_.after.db`, or `fetch(old, 'db')`: never a member `.db` of something else, a text or a comment. A clause that reads it, itself or through a word, must be marked `(+)`.
- **Shown:** the mark of a clause; which clauses the fast run leaves out.
- **Code:** [`src/behind.ts`](../src/behind.ts).

### What an agent performs

- **From:** `is` in `agents.yml`, and the `agent` of each operation.
- **Rule:** an agent performs the operations that name it, and those that name an agent it also is, following `is` as far as it goes: an Administrator that `is` a Member performs what a Member does. An example is called by an actor who is the agent of its operation, in that sense.
- **Shown:** the page of each agent, its count of operations.
- **Code:** `isA` in [`src/suite.ts`](../src/suite.ts).

### What an operation monitors and controls

- **From:** `monitors` and `controls` in the operation's file, when it says them; its formaldefs otherwise, and those of the predicates and the functions they name.
- **Rule:** an operation **monitors** the states it must read to meet its clauses, and **controls** those it may change, as an agent does in KAOS. What its file says is its own, each list apart. What it does not say is derived from when each formaldef reads a state, as Elo's parser reads it:
  - *before the call*: a precondition; after `old.` in a postcondition (`old.expenses`, `old.owed(me)`, `old.seenBy.cy.balances`), or `_.before.`; the input of a case, when it is an Elo expression;
  - *after the call*: bare, in a postcondition or what an example alone also shows (`count(expenses)`), and after `_.after.`.

  A predicate or a function reads what its formaldef reads, at the moment of what names it; what it is given is read where it is written (`old.owed(me)` reads the balances before the call, and `me` after it). A state seen through another actor, `seenBy.cy.balances`, is the same state. A member, a name a lambda or a `let` binds, a text and `db` are no state.

  Derived, an operation **controls** every state a postcondition reads after the call: it *may* change them, since a postcondition that reads a state after the call may as well say it is unchanged (`expenses == old.expenses`); an observation controls nothing. It **monitors** what it reads before the call, and what it reads after it and does not control. Said, its lists must name states, an observation must control none, and when it says what it monitors, every state its formaldefs read must be one it monitors or controls.
- **Shown:** on the page of the operation, *derived* where its file says nothing; on the State page, the operations that monitor and control each state; on the page of an agent, what the operations it performs monitor and control.
- **Code:** `statesRead`, `readBy`, `reachOf` and `reachProblems` in [`src/reach.ts`](../src/reach.ts), and `statesSaid` in [`src/reading.ts`](../src/reading.ts).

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
- **Rule:** every actor named as `seenBy.<actor>` is signed in for the case, and the state is observed through their eyes too, before and after.
- **Code:** `witnessesOf` in [`src/planning.ts`](../src/planning.ts).

### The fast run

- **From:** the marks of the clauses.
- **Rule:** in the fast run, a clause marked `(+)` is told and not checked, as if it had no formaldef; every other clause is checked as in the complete run. No relation is read, so "nothing changed" is said of the routes of the state alone. And each case observes, before and after the call, only the states [its operation monitors and controls](#what-an-operation-monitors-and-controls), which hold every state its formaldefs read: every state, when one of them reads what was observed whole (`nothingChanged`, or `_` handed on to something). So "nothing changed" and [what it may change](#what-an-operation-may-change) are said, in the fast run, of those states alone: a run is as long as what each operation touches, and not as the whole system. The complete run observes every state, for every case.
- **Code:** `mustOnly` in [`src/planning.ts`](../src/planning.ts), `observedIn` in [`src/reach.ts`](../src/reach.ts), its use in [`src/running.ts`](../src/running.ts).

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

- **From:** the state observed before and after the call: the routes of `state.yml`, as the requester and whoever looks on see them, and the relations.
- **Rule:** two values are the same when their JSON is. What differs is named by its state (`balances`), and inside `db` and `seenBy` by its relation or its actor's state (`db.users`, `seenBy.admin.boards`). A counterexample, an observation, and an operation entered by `GET` must change nothing.
- **Code:** `changed` in [`src/judging.ts`](../src/judging.ts).

### What an operation may change

- **From:** [what changed](#what-changed) in an example, and [what the operation controls](#what-an-operation-monitors-and-controls).
- **Rule:** after an example of an operation that is no observation and not entered by `GET`, every state that changed must be one it controls; one that did not is a finding, `"expenses" changed, which SettleUp does not control`. A state is named whoever saw it change (`seenBy.admin.boards` is `boards`); a relation is no state; a state that was refused before or after the call, read as nothing, did not change for who looks: what changed is whether they see it, as a sign-in does.
- **Code:** `uncontrolled` in [`src/judging.ts`](../src/judging.ts).

## The explorer

### The kind of a type

- **From:** `state.yml` (the type each state says it tells) and the operations (their `input` and `output`).
- **Rule:** each type of a `types.elo` is, the first that applies:
  1. a **state type**: a state says it tells it, or tells a list of it (`Expense`, when a state tells `Expenses = [Expense]`);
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
