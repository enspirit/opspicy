# Usage

The command, its options, the ways to have it, and what it depends on. The [README](../README.md) says what opspicy is.

## The command

```sh
opspicy                              # says how it is used; so do --help, -h, and `help [explorer|serve]`
opspicy <suite>                      # runs the suite of that directory: `opspicy .` runs this one
opspicy [<suite>] --check            # reads it, and says what cannot be read, a case whose input is not of its type among it: no system needed
opspicy [<suite>] --fast             # the fast run
opspicy [<suite>] --fuzzed           # also the counterexamples made from the type of each input
opspicy [<suite>] --scenarios        # the scenarios alone: user journeys, each step from the state the one before left
opspicy [<suite>] --report=<file>    # also writes what the run decided, as JSON, for the explorer
opspicy explorer [<suite>] [--report=<file>] [--out=explorer.html] [--name=<name>] [--version=<version>] [--runner=<command>]
                                     # the wiki of the suite, one standalone HTML file, offline
opspicy serve [<suite>] [--report=<file>] [--name=<name>] [--version=<version>] [--runner=<command>] [--host=127.0.0.1] [--port=8080]
                                     # the same wiki, served read-only, re-read when the suite changes
opspicy serve [<suite>] --api …      # the same, and it runs what its page asks: on this machine only
  … --allow-api-on-any-host          # with --api, on any address too: for a container, whose database is meant to be emptied
opspicy upgrade [<suite>]            # rewrites a suite of an earlier opspicy, in place: CHANGELOG.md says what changed
opspicy --version                    # the version, and so does -v
```

Given options only, the suite is the directory it is run in: `opspicy --check` reads that one. Each sub-command says how it is used, `opspicy serve --help`.

It answers 0 when every case that was run passes, and every step of every scenario, 1 when one does not, and 2 when nothing could be run, with a sentence saying why and before any case is: the suite cannot be read; it has no `config.ts`, or one that fails; the configuration does not say the database may be emptied; the report cannot be written where it is asked; the database or the system does not answer. The system is asked once for that, `GET` on its front door, whatever it answers.

A system that stops answering during the run is not that: each case then could not be run, which is a case that does not pass.

## Environment

What of the suite is run, and how much of it is told, is asked through the environment:

| | |
| --- | --- |
| `O=expenses` | Only the operations whose name, file or route holds that text: `O=AddExpense`, `O=expenses/`, `O=/api/expenses`. |
| `METHOD=DELETE` | Only those entered by that method. |
| `CASE=blank` | Only the cases whose `when` holds that text. |
| `ROBUST=no\|only\|generated\|fuzzed` | Only the examples; only the counterexamples; only those the conditions give; only those [made from the type of each input](suite.md#the-counterexamples-a-type-gives), which are then made. |
| `FUZZED=yes` | Also the counterexamples made from the type of each input, with the cases the suite says: an attribute left out, a value of another kind, a constraint broken. They are many, and made when asked only; `--fuzzed` says the same. |
| `SCENARIO=mailbox` | Only [the scenarios](suite.md#a-scenario-specificationscenariosnameyml) whose name or file holds that text, and no case; `--scenarios` runs them all, alone. A run of the whole suite takes them after its cases, and one narrowed to some cases takes none. |
| `FAILFAST=yes` | Stops at the first case that fails, or the first scenario. |
| `FAST=yes` | [The fast run](#the-two-runs); `--fast` says the same. |
| `LOG_LEVEL=DEBUG` | Also shows, under each case, the Background it was set in, then what it sent and what it was answered. `TRACE` adds everything around, in a line each and in the order it happened: each wait for the server to be at rest, who signed in, and what each route of the state told whom, before and after: what a case asked of the system to be judged. Each of these lines begins with how long that step took: putting the database in the seed, a wait, a call. What the runner sends and is answered to sign an actor in is never shown; a case that is itself a sign-in is shown as any case is. `WARN` tells only the cases that fail. |

They combine: `O=expenses ROBUST=no FAILFAST=yes LOG_LEVEL=DEBUG`. What is not understood stops the run before anything is called: `ROBUST=maybe`, a `LOG_LEVEL` that is none of `WARN`, `INFO`, `DEBUG` and `TRACE`, a flag the command does not have, a second directory. So does asking for what no case is, nor any scenario. A run that was narrowed says so in its last lines.

## The two runs

| | Checks | Observes |
| --- | --- | --- |
| **complete** | Every clause that has a formaldef, `(+)` included. | [What each case reads](derived.md#what-a-case-observes), by every mechanism it reads it through: the front door, as who calls and as whoever looks on, and the database. |
| **fast** (`--fast`) | What must hold: every clause but those marked `(+)`, which it tells. | Through the front door alone, [what each case reads](derived.md#what-a-case-observes), as narrowly as it is named: an item by the route that tells it alone, where the state says one. What the configuration's `atRest` asks of the database is still asked. |

The fast run is the system as a black box: it passes whatever the schema is, so it is the one that must stay as it is when the system is rebuilt inside. It is as long as what its cases touch, and not as the system is large: an operation that reads one item, `board(input.id).name`, has its cases ask for that board, not for every board. A clause that reads the database is checked in the complete run only, and [says so](suite.md#an-operation-specificationmoduleoperationsoperationyml-and-an-observation-beside-it).

## The ways to have it

There are three ways, and it is the same command in each:

| | |
| --- | --- |
| The package | `npm install -g @enspirit/opspicy`, or beside a suite as a development dependency; `npx @enspirit/opspicy` installs nothing. It holds JavaScript: Node refuses to run TypeScript under a `node_modules`, so the sources are compiled when the package is made ([`build.ts`](../build.ts)), and then only. |
| A checkout | [`bin/opspicy`](../bin/opspicy), after `npm ci`. Node runs the TypeScript files of [`src/`](../src/) as they are. |
| [The image](#the-image) | On its path, where Node runs the TypeScript files too. |

Which files it runs is decided in one place, [`bin/entry.js`](../bin/entry.js): the sources where they are and Node runs them, the compiled files otherwise.

### The image

`enspirit/opspicy`, on Docker Hub: Node, `opspicy`, and `tsc` with Node's types. Its directory is `/suite`.

| Tag | Is |
| --- | --- |
| `0.8.0` | The version tagged `v0.8.0`: the image of that commit, as it was tested. Name one of these. |
| `latest`, `sha-<commit>` | The main branch, and one commit of it. |

**As a tool**, on a suite that is mounted:

```sh
docker run --rm -v "$PWD":/suite:ro enspirit/opspicy:0.8.0 opspicy --check
docker run --rm -v "$PWD":/suite:ro enspirit/opspicy:0.8.0 tsc -p .          # type-checks its config.ts
docker run --rm -v "$PWD":/suite enspirit/opspicy:0.8.0 opspicy explorer --out=explorer.html
docker run --rm -v "$PWD":/suite:ro -p 127.0.0.1:8080:8080 enspirit/opspicy:0.8.0 opspicy serve --host=0.0.0.0
```

The last one is read-only: `--api` is offered on the machine the server runs on, which a container is not. With `--allow-api-on-any-host` it is offered from the container too, for a stack whose database may be emptied: [the explorer's API](explorer.md#served-with---api).

**As the base of a suite's image**, where the system is reached: on the network of its stack, say.

```dockerfile
FROM enspirit/opspicy:0.8.0
COPY . /suite
CMD ["tail", "-f", "/dev/null"]   # it sleeps, and `opspicy` is run in it
```

A suite's `config.ts` imports its type from where the image has it, `/opt/opspicy/src/configuration.ts`, and nothing else: [`example/suite/`](../example/suite/) is written that way, with the `tsconfig.json` that checks it.

## Depends on

| | |
| --- | --- |
| Node.js 22.18 or later | It runs the TypeScript files directly: from a checkout and in the image, nothing is compiled. |
| `@enspirit/elo`, `luxon` | What a formaldef is written in, and the types; the dates Elo computes with. |
| `highlight.js`, `@enspirit/highlightjs-elo` | Elo as the explorer shows it: the grammar is Elo's own, applied when the document is written, so the page carries neither. |
| `@enspirit/elo-form` | The form an operation is called with, in the explorer: Elo's own contrib, whose standalone script and style a document is written with. |
| `yaml`, `pg` | Reading the files; reading what the database shows of the state. |
| `typescript`, `@types/node` (development, and in the image) | Type-checking opspicy itself, and compiling the package; in the image, type-checking a suite's `config.ts`. Who installs the package downloads neither. |
| `playwright-core` (development) | Drives the installed Chrome in the browser tests; downloads no browser. |
| [dbagent](https://github.com/enspirit/dbagent), PostgreSQL (of a suite that wants them) | `dbagent(url)` sets a Background by installing a seed, and `noKeyHeld` reads PostgreSQL's advisory locks: both are handed to a `config.ts`, which may do without. |
