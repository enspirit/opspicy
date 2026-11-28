# Changelog

What changed from one version of opspicy to the next, and what a suite written for the one before has to do. Each version is tagged `v<version>`, and is the package `@enspirit/opspicy` and the image `enspirit/opspicy` of that number.

## Unreleased

### Breaking: what a suite has to change

- **`areas.yml`, `agents.yml` and `backgrounds.yml` are maps**, no longer lists: their list is under a key of the same name, beside the `description` the file may say. A suite of 0.2 is not read until it is rewritten, which `opspicy upgrade` does: see below.
- **The input of a counterexample is checked against the type of the operation's input**, as that of an example always was. One that is not of the type violates more than the precondition it is `for`, and fails; a counterexample that sends what is not of the type on purpose says so, `for: <the type>` (see below).
- **`opspicy` alone says how it is used**, and no longer runs the suite of the directory it is in: `opspicy .` does. With options only, `opspicy --check`, it still reads that one.
- **After an example, every state that changed must be one the operation controls**: one it does not is a finding. What an operation controls is derived from its postconditions where its file does not say it, generously (what a postcondition reads after the call), so a suite that passed still does, but for an operation that changes a state none of its postconditions speaks of.

### Upgrading from 0.2

```sh
git commit -am 'before opspicy upgrade'    # so that the difference is there to read
opspicy upgrade path/to/suite              # rewrites, in place, what is in the form of 0.2
git diff                                   # each list now under its key: nothing else moved
opspicy path/to/suite --check
```

`opspicy upgrade` keeps each file as it was written (its comments, its order, its quotes) and says which it rewrote; run again, it finds nothing to do. Then, where a counterexample now fails as violating more than what it is for, its input is not of the operation's type: correct the input, or, when that is what it shows, say `for: <the type>`.

### Added

- **What the system is, in its own words.** Each file at the root of the specification is the home of one section of the explorer, and says what that section is about as its `description`, in Markdown: [one file, one section](doc/suite.md#the-files-at-the-root-one-file-one-section). `system.yml`, new, names the system and says what it is.
- **The explorer goes by the name of the system**, and leads each section with its file's description, then how opspicy reads it. Its sections are in chapters, as the files are: The system (Overview, Agents, State), The specification (its areas, and their operations), an Index (Formal definitions, Types: state types, message types, other data), and Testing (World, Backgrounds, the last run). The actors are under World, the Backgrounds on a page of their own. The page that was Words is Formal definitions, and the button that shows every formaldef is Formaldefs.
- **A counterexample may be for the type of the operation's input**, `for: ExpenseGiven`: its input is not one, on purpose, and that is checked. Refusing what is not of its type is a precondition of every operation, which the type says whole.
- **The transition of an operation is shown first** (`DomPre`, `DomPost`, then `ReqPre`, `ReqPost`, `ReqTrig`), and an operation that says no `DomPre` or no `DomPost` is told as a gap. A `DomPre` need not be shown refused: a `ReqPre` no counterexample violates is a gap, as before. [Dom and Req](doc/suite.md#dom-and-req-the-transition-and-the-rules) says what goes where.
- **`opspicy --help`**, `-h` or `help`, and the help of each sub-command, `opspicy serve --help`; `opspicy --version`.
- **`opspicy upgrade [<suite>]`**: rewrites a suite of an earlier opspicy in the form this one reads.
- **Monitor and control.** An operation says the states it `monitors` and `controls`, as an agent does in KAOS, or they are derived from its formaldefs: what it reads before the call, and what a postcondition reads after it. The explorer shows them on the page of each operation, of each state, and of each agent, as the union of what it performs; a run holds an operation to what it controls. The fast run observes, for each case, only the states its operation monitors and controls, rather than every state: its length follows what the operations touch, and not the size of the system; the complete run still observes everything.
- **[What opspicy derives](doc/derived.md)**: every category opspicy computes from a suite rather than reads in it (the counterexamples a condition gives, the gaps, the fast run, the kind of a type, the result of an operation, what is masked…), each with its rule and its code. A test holds the page to the code.
- **The example is a splitter of a group's shared expenses**, whose balances always sum to zero: four specifications that say more than what one call changes, and a fault a run finds only on an amount that does not split evenly. The keeper of boards stays what opspicy's own tests run against, in `test/boards/`.

## 0.2.0

The version that is also a package on npm, `@enspirit/opspicy`: its command, and the type a `config.ts` imports.

## 0.1.0

The first: the runner, the explorer, and the image `enspirit/opspicy`.
