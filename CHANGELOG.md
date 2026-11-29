# Changelog

What changed from one version of opspicy to the next, and what a suite written for the one before has to do. Each version is tagged `v<version>`, and is the package `@enspirit/opspicy` and the image `enspirit/opspicy` of that number.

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
