# The explorer

A wiki of a suite, named after the system it specifies when its `system.yml` names one, in two parts that never mix: the **specification** (what the suite says, and nothing of a run) and the **tests** (the last run of each operation, its cases with what did not hold and its time, when there is a report of one). Its sections are [the files of the specification](suite.md#the-files-at-the-root-one-file-one-section), one each, under the same names; each leads with what its file says of it in the words of the domain, then how opspicy reads it.

It relies on [the metamodel](suite.md#the-metamodel-citizens): every citizen is shown the same way, a row with its name, which is a link to its address, and its description, and its formaldef in a row of its own under it, folded. A formaldef is opened by a click on its row, by the button on the heading of its table, by "Formaldefs" in the bar on top of every page for all of them (`d`, and it is remembered), or by the address of its citizen.

Each row that has a formaldef ends with a button, ƒ, that opens it: the script adds that cell to every table when a page is first shown, so a page read without it has no button that does nothing. A row whose citizen uses another, or is used by one, has ⇄ too: [where it is used](#where-a-citizen-is-used). The buttons of a row come from `ROW_TOOLS`, a list the parts of the script add to; what a row is about is its `data-home`, its `data-case`, or its `id`. "Filter this page" in the bar on top (`f`, and `Esc` leaves it) hides the rows of the page that do not hold every word, in the row or in its formaldef, and says "14 of 119"; it is there on a page of six rows or more, and begins again when the page changes. A link to a citizen or to a page, hovered or reached by the keyboard, shows a card with its kind, its name, what it says and its formaldef, from the index and from the row it leads to; the card never takes the pointer, and closes on scroll.

Every page says where it is above its title: its chapter of the menu, the pages above it, each a link, and itself, last (`The specification › Members › SignIn`). A page is titled, and addressed, as the menu names it: `#states`, `#formal-mapping`, `#dependency-analysis`, `#runs`, `#review-comments`.

| Chapter | Page | Shows | From |
| --- | --- | --- | --- |
| The system | Overview | What the system is, then the modules of its specification, each with its description and what it holds, in the order the system lists them. | `system.yml` |
|  | Agents | The agents, each with a page of its own: what it is, who of the actors is one, what it performs, and the states its operations read through it. | `agents.yml` |
| The specification | A module | What is around it, drawn (*derived*: [how](derived.md#what-a-module-depends-on)): the module, those that depend on it above it and those it depends on under it, as the Dependency analysis page draws all of them. One switch, "In detail", in the menu of the heading (⋯), shows in its place every citizen that depends, joined to what it depends on: a predicate or a function it names, a condition it says, a type it is made of, a state it reads, which is dashed. A module is one box, whatever depends on it and whatever it depends on, and the boxes are one under the other in the order of the modules: a wire goes down at their right, and one that closes a cycle up at their left. A box is in parts, as that of an object diagram, each under a line and its name: State, Predicates, Functions, Conditions, Types, Operations, those it has. The switch needs no script; with it, the choice is that of every drawing, and is remembered. In the same menu, a box to tick for each part the drawing has [hides a kind of citizen](#the-kinds-a-drawing-shows), which needs the script. Nothing is explained between the heading and the drawing: the drawing and its legend tell it. Then the state it keeps, each variable with its item when it is a collection and what observes it (the routes that tell it, the table that shows it), its operations, and the other citizens at home in it: its predicates, functions, conditions and types, the types as state types, message types and other data ([how](derived.md#the-kind-of-a-type)). | `<module>/` |
|  | An operation | What it is, who performs it, the state variables its clauses read, each as narrowly as it is named and leading to its state (*derived*: read from its clauses alone), its input and its output side by side, its clauses by kind, its examples and its counterexamples. A precondition names the counterexamples that refuse it; a clause a condition decides leads to it; an example shows what it alone also shows, each sentence with what decides it. | `<module>/operations/`, `observations/` |
| The tests | Connection | Where calls made from the page go, and what they carry: asked in a dialog, kept by the browser, and never written in the document. It needs the script. | the reader |
|  | World | The actors, and the names of what else the runner knows. | `world.yml` |
|  | Backgrounds | Where a case starts. | `backgrounds.yml` |
|  | Runs | What fails, then each module and each operation with its cases. | the report |
| The process | Dependency analysis | What each module depends on, of the others (*derived*: [how](derived.md#what-a-module-depends-on)). Two drawings, and under each the same as a table whose every name leads to its citizen. **Between modules**: the modules in a row, those that depend on others first, each with the states it holds and an arc down to each module it depends on, which says how many of its citizens do; dashed where it only reads a state with no name in between; at the left, and warm, where it goes up, which closes a cycle; the switch "In detail" shows in its place every citizen that depends, of all the modules, as the page of a module does of one. **By name**: the operations whose own formaldefs name a predicate or a function of another module, each joined to that name: a module is one box there too, in parts that tell its predicates, its functions and its operations. Then who holds each state, and who reads it from elsewhere. | the formaldefs, and where each citizen is at home |
| | Review comments | The notes the reader took, as one review file. It needs the script. | the reader |
| The reference | States | An index of the state variables every module keeps, each with its item when it is a collection, what observes it (the routes that tell it, the table that shows it), and the module it is at home in, where its name leads. An index says nothing of its own. | the modules |
| | Types, Formal mapping | Every predicate, function, condition and type of the suite, by name, the types as state types, message types and other data ([how](derived.md#the-kind-of-a-type)): each leads to where it is at home. An index says nothing of its own. | the modules |

Every citizen has an address of its own (`#predicate-seesBoard`, `#type-Board`, `#agent-Member`, `#clause-CreateBoard-ReqPre-2`, `#case-CreateBoard-examples-1`, and `#clause-CreateBoard-examples-1-and-1` for what an example alone also shows), which the search finds: a sentence by its words, and any of them by what its formaldef holds. What the search finds takes the place of the page, by kind, the best first: several words must all be found, and a word is worth most in a name, least in a formaldef (`/` goes to the field, the arrows move through the results, and "ƒ in formaldefs" leaves the formaldefs out). Elo and JSON are highlighted, and in Elo a name of the suite leads to its citizen, as Elo's parser reads it: a predicate, a function, a state or the item of one (which leads to its state), a type, what the database shows after `db.`, an actor after `seenBy.`, and never a variable or a member of the same name.

What the page's script would have to guess, the document says ([`src/explorer/index.ts`](../src/explorer/index.ts), [`src/explorer/html.ts`](../src/explorer/html.ts)):

| | |
| --- | --- |
| `id` on every row of a citizen | Its address. A row that lists a citizen at home elsewhere (States, Types, Formal mapping, the operations of a module or of an agent) has one of its own, `formal-mapping-predicate-seesBoard`, says its home as `data-home`, and shows the formaldef there too. A row of the tests has none: `data-case` names the case it tells the run of. |
| `data-source` on every such row, and on the page of a citizen | Where the citizen is written: `boards/conditions.yml:12`, its file from the specification and its line. |
| `#index` | What the search finds, as JSON: an entry `{h, k, n, x, c, ctx}` per page and per citizen at its address: its anchor, its kind, its name or its sentence, what else it says, its formaldef as text, the title of its page. A note reads three more, where they apply, to say what it is about: `a`, its module; `w`, where it stands (`ReqPre 2`, `example 1`, the name of a condition); `q`, its description as written. |
| `data-module` on a module of the drawing of the modules, `data-dep` on a row of the drawing of names, `data-from` and `data-to` on what joins two | What the drawings of the Dependency analysis page are made of: the name of a module, the anchor of an operation or of a name, and both ends of an arc. The script lights what an element that is pointed at, or reached by the keyboard, is joined to ([`src/explorer/script/depending.js`](../src/explorer/script/depending.js)); without it every arc is drawn all the same. |
| `data-places` on a drawing of citizens, `data-kind` on each part of a box | How the drawing is placed (where its boxes start, how wide they are, and what a row, a head, a part and a gap take), and the kind of the rows of a part: what the script needs to hide a kind and place the rest again. |
| `#uses` | Every use, as JSON: `[from, to, through]`, the anchors of the citizen that names, says, is made of or reads, and of the one it does it to, in its module or in another, and what it goes through (`name`, `condition`, `type`, `state`). The dialog of ⇄ reads it. |
| `data-request` on the row of a case | What the case sends, as JSON: `actor`, `background`, `method`, `path`, and its `input`, or `elo`, the expression that gives it, which only a run can tell the value of. |
| `#calls` | How each operation is called, as JSON, by the anchor of its page: `method`, `path`, `route` (the parts of the path the input gives), `actors` (who of the world may perform it), and `input`: the name of its type and the declarations it needs, each before what uses it, as elo-form takes them. |
| `#meta` | What the document is the explorer of, as JSON: the `name` of the specification (`--name=`, otherwise that of its system, as `system.yml` says it, or of its directory), its `version` when `--version=` tells one, when it was `generated`, the `runner` (the command that runs the suite, `--runner=`, `opspicy <suite>` otherwise), and the last `run`: when, fast or complete, and how many cases ran, passed, failed and were not run. |

One HTML document, whether it is written to a file or served, that fetches nothing it does not hold (over http it asks its own host `/api/health`, once, to know whether it is served): its style ([`src/explorer/style.css`](../src/explorer/style.css)), its one font and its script ([`src/explorer/script/`](../src/explorer/script/)) are inside it. Which page is shown is decided by its address alone, in the style. It reads without its script, every formaldef then shown, and so it does when its script stops while it loads: the script adds the search, the formaldef at one click, the theme and the keys. Every colour, font and tint is a token of the first block of the style, light and dark in one pair: the system's scheme is followed, unless the button at the end of the bar on top chooses the other: a moon where the page is light, a sun where it is dark, each the theme a click gives. Chosen back to the system's, nothing is chosen any more. Beside it, the mark of GitHub leads to opspicy's repository.

## The kinds a drawing shows

A drawing of citizens (a module in detail, the modules in detail, the drawing by name) is too much to read whole on a specification of some size. What a drawing shows is chosen in the menu of the heading over it (⋯), which takes no room until it is asked for: it opens with no script, as the switch "In detail" in it works with none, and closes at a click beside it or at `Esc`. Under the switch, the script adds a box to tick for each part the drawing has, with how many citizens it is: State, Predicates, Functions, Conditions, Types, Operations. A kind that is not ticked is hidden with every wire that ends at it, and so is a citizen that no wire joins any more; what is left is placed again, so the drawing is as short as what it shows, and the number at the end of a row counts the citizens still shown. The choice is that of every drawing, and is remembered (`localStorage`). With no script there is no box, and every drawing is whole; the drawing by name, which has no switch, then has no menu.

## Where a citizen is used

⇄ at the end of a row opens a dialog on its citizen: a state, a predicate, a function, a condition, a type or an operation. It says who **uses** it and what it **uses**, in every module, its own among them, by kind: the operations, the conditions, the predicates, the functions, the types, the states. A condition is listed with the operations that say it: they reach, through it, what its formaldef names. Each name leads to its citizen, and closes the dialog; its own ⇄ tells its uses in turn, without leaving it.

What it says is *derived* ([how](derived.md#what-a-module-depends-on)), as the drawings are, from the same reading of the formaldefs: a dependency between modules is a use whose two ends are at home in different ones. It needs the script.

## Notes, and the review file

A reader takes notes while reading: ✎ at the end of a row writes one on that row, "Note" in the bar (`n`) one on the page. A note is a comment, a question, an issue or a suggestion, written in place under what it is about and kept as it is typed. One taken on a row that lists a citizen, or that tells the run of a case, belongs to the citizen and to the case, and shows wherever they do.

Notes are kept in the browser (`localStorage`), apart for each specification by the `name` of `#meta`, each with what its item was when it was written. Where the browser keeps nothing, the reader is told once. The explorer writes nothing to the specification, which is edited where it is written.

The Review comments page lists them in the order of the specification, each still editable and leading to its item, and makes one Markdown file of them, to copy or to save as `review.md`: a page that is served has the server write the file, and says where; one that is not, or that the server refuses, downloads it. A person reads it, and an AI agent maps it back to the specification without help: `ref` names the item, `source` opens its file at its line, `quote` confirms the text.

````markdown
# Specification review

- specification: saras
- version: 4f2c1ab
- tests: 2026-11-27 09:54, fast run, 618 passed, 0 failed
- exported: 2026-11-27T11:14:13Z
- notes: 1 (1 question)

Each note names its item three ways: `ref` is its anchor in explorer.html,
`source` is the file and line that declare it, `quote` is its text as written.

## 1. question · CreateBoard · ReqPre 2

- ref: `clause-CreateBoard-ReqPre-2`
- kind: clause (ReqPre 2)
- operation: `CreateBoard`
- module: `boards`
- source: `boards/operations/CreateBoard.yml:16`
- quote: "it has a name"
- formaldef: `!isBlank(input.name | '')`

Why only blank? What about a name of 300 characters?
````

One `##` section per note, numbered. The keys are always in this order, and one that does not apply is left out. A formaldef of one line is inline; a longer one is a block of `elo` under its key. The text of the note follows, as typed; one with a line that could be taken for the structure of the file (it begins with `#`, `>`, a fence, a rule, or `- ` and one of the keys) is a block quote instead, `> ` before each line: taken off, it is the note as typed. A quote has `\` before each `"` and `\` of its own; code on a line is between more backticks than it holds, and a block of `elo` in a fence longer than any in it. So nothing a note or a sentence holds can pass for a section or a key.

When the item at a note's `ref` no longer says what it said when the note was taken (a clause was added above it, a sentence reworded), the section tells the item as it was, and its keys end with `- changed:`, naming which of `quote` and `formaldef` the specification says otherwise now. The Review comments page marks such a note, and shows what stands there now.

A note whose item the specification no longer has is still told, last, under `## No longer in the specification`, as a `###` section that says what the item was.

## Calling an operation

The page of an operation has a fold, "Call it yourself", closed, built the first time it opens. A form for the input, beside the same input as JSON: each follows the other, and JSON that does not parse says so and is not sent. A case fills both with what it sends. The parts of the route are taken from the input, and the rest is the query of a `GET` or the body, as the runner does it: an input that is no record is the body as it is, and a part given as `.` or `..` is refused, by Send and by the command to copy ([`src/explorer/script/calling.js`](../src/explorer/script/calling.js), held against [`src/notation.ts`](../src/notation.ts)).

The form is elo-form's, the contrib of Elo's repository, built from the type of the input and checked by Elo itself. A document is written with it inside ([`@enspirit/elo-form`](https://www.npmjs.com/package/@enspirit/elo-form): its standalone script and its style), as a text the page reads when a form is first asked for.

"Send" calls the target straight from the page, and shows the status, the time and the body of the answer. Where the call goes and what it carries is the **Connection**, asked from the sidebar: a target, which begins with `http://` or `https://`, a token sent as a Bearer, and any other headers. A call that changes data on a host that is not this machine asks a second time, naming the host. A system that refuses calls from a page it did not serve does not answer: "Copy as curl" always works.

| What is secret | Where it is, and is not |
| --- | --- |
| The token and the value of each header | Kept until the tab closes (`sessionStorage`), with the target they were saved for, sent with a call to that target and to no other, and nowhere else: a copied command says `$TOKEN`, and a variable named after each header. Those variables, and one per secret of the input, are all a shell reads in the command: any other `$`, backtick or quote of a value is sent as written. The target alone is kept in the browser, where another page of the same origin can change it (every file a Chrome opens is one origin): one that changes is said at once, and is sent no token. |
| A field of the input whose name holds `password`, `passwd` or `secret`, in any case | A password field, as elo-form makes of those names. The JSON side is then not shown, and a copied command has a variable in the place of everything under such a name, a number and each member of a list or a record among them (`$PASSWORD`, `$APISECRETS_1`, `$PASSWORD_NEXT`). A specification cannot say a field is secret otherwise yet. |

A page that is served, and whose Connection names no target, sends the call through the server instead: "Send" says who calls (an actor of the suite that may perform the operation, chosen beside it, or none when the world has none) and the server signs them in and calls the system the suite runs against. The page says so, and the host it goes to; the Connection's token and headers are never sent to the server. Once the Connection names a target, calls go straight from the page. A call that changes data on another machine asks a second time here too.

## Running a case

A ▶ ends each row that is about a case: the examples and counterexamples of an operation's page, and the rows of the tests. It opens a panel under the row, and ▶ again closes it. The buttons of a row are ƒ, ▶ and ✎, in the order of the parts of the script that add them.

A page that is not served (opened as a file) cannot run anything. The panel says so, and gives the command that runs this one case, to copy: `O='<operation>' CASE='<when>' ROBUST=<no|only|generated> [FAST=yes] <runner>`. `O` and `CASE` are read as "holds that text", so the command also runs a case whose `when` holds the whole of this one's. `ROBUST` is `no` for an example, `only` for a counterexample and `generated` for one a condition gives; `FAST=yes` is there when the last run was the fast one, or there has been none. The operation, the `when` and the kind come from the index, and the runner from `#meta`.

A page that is served runs the case on the server, unless that server's database is not said to be one that may be emptied: the panel then says it runs no case, and gives the command instead. Before a run, the panel says which Background the run starts from, that the seed of that Background **replaces what the database holds**, and which mode runs. A system on another machine asks a second time, naming its host. The panel then tells the result (a glyph and a word: `✓ passed`, `✗ failed`, `✗ could not be run`) with its time and its mode, the status and the body of what the system answered, each clause that did not hold (a link to it, and what it says), and the whole log, folded. A refusal is shown as its sentence. One at a time, a run or a call: while one is under way, another ▶ says so.

## Running every case

The Runs page is one table of every case of the suite, each under its operation, and each operation under its module; the tests page of a module is the same table of that module alone. A row of a case says what the last run decided of it, and its time. A row that holds others says how its cases went together, in a bar and in counts: `1 failed · 6 / 6`. A module shows its operations, and an operation is folded unless a case of it failed. Above the table, **Expand all** and **Collapse all** open and fold every row, and **Failures only** leaves the cases that did not pass, under what holds them. Without the script every row is there to read, with what did not hold under its case.

Not served, the bar above the table gives the command that runs all of it, to copy: the runner, narrowed to the directory of the module when the table is one's, `O='<module>/' [FAST=yes] <runner>`.

Served, the bar says what a run does to the database, as the panel of one case does, and has what runs every case of the table. Every row ends with a ▶ that runs what it names, and that alone: a module, an operation, one case. The server tells each case as it is run ([the messages](#what-a-run-of-many-cases-tells)), and the rows say it. The cases that wait are `queued`, the one that is being run is `running…`, and each then says `✓ passed`, `✗ failed` or `✗ could not be run`, with its time. The bars and the counts of the rows above move with them, and so do the counts at the top of the Runs page; an operation is opened as soon as a case of it fails. The bar says how far the run is (`7 of 24 run · 6 passed · 1 failed`). **Stop** leaves the run: the server ends the case it had begun, and runs no other; the cases it did not get to are as they were. At the end the bar says the result (`✗ 1 failed, 23 passed`), the time and the mode.

A row of a case opens on what its run told: each clause that did not hold (a link to it, and what it says), the call and what was sent, the status and the body of what the system answered, and the whole log of the case, as the runner writes it at `LOG_LEVEL=TRACE`. The server keeps that of every case it ran since it started, run alone or among others, and the page asks for it when the row is opened (`GET /api/ran`). Of a case the server did not run, and on a page that is not served, what opens says what the document knows did not hold, and how the case is run.

A run that ended is written to the report of the explorer, where it was served with `--report=`: the bar then offers to show it on every page, which reads the document again. The whole suite is the report, as the runner writes it. A module, an operation or a case alone is put into the report there was, in place of what it told of the same cases: the rest of it stands, so that running one case again does not lose what is known of the others. A run that was stopped writes nothing, and where no report was given the run is told and nothing keeps it. What decides the words is in [`running.js`](../src/explorer/script/running.js), and the table in [`runner.js`](../src/explorer/script/runner.js).

## Served with `--api`

A file cannot run a suite. Served with `--api`, the explorer is also the runner, asked from its page, beside it: the page asks `api/…` from where it is, so that an explorer served under a path of a larger site (`/spec/`, behind what strips that path) asks its own server there. It is the runner: it meets the system as [`config.ts`](suite.md#the-configuration-configts) says, and reads the suite again whenever a file of it, its configuration or its report is no longer what it was ([`src/explorer/api.ts`](../src/explorer/api.ts), [`src/explorer/server.ts`](../src/explorer/server.ts)).

| Endpoint | Takes | Answers |
| --- | --- | --- |
| `GET /api/health` | nothing | `{name, version, target, protected, modes, mode}`: the specification, the origin of the system, whether its database is somebody's, the runs that can be made, and the one a run takes when none is asked: that of the last run, the fast one when there was none. |
| `POST /api/run` | `{case, mode}`: the anchor of a case, `case-CreateBoard-examples-1`; `mode` may be left out | `{result, mode, seconds, background, request, answer, failed, log}`: `passed`, `failed` or `error`; the Background whose seed was installed; the call of the case and what it was answered; each thing that did not hold as `{ref, says}`, `ref` being the anchor of the clause it is said of, when it is said of one, and `says` what a report keeps: the suite's words, nothing of what was seen; and the whole log of the run, a line each, as the runner writes it at `LOG_LEVEL=TRACE`. |
| `POST /api/runs` | `{module, mode}`, `{operation, mode}` or `{case, mode}`: the anchor of a module, `module-boards`, of an operation, `op-CreateBoard`, or of a case, or none of them for the whole suite; `mode` may be left out | Every case that names, one after the other, told as it is run: [a line of JSON for each message](#what-a-run-of-many-cases-tells), `application/x-ndjson`. What keeps the run from starting is a refusal, as JSON, as for one case. |
| `GET /api/ran?case=` | the anchor of a case | What the last run of that case told, as `POST /api/run` answers it: the server keeps it of each case it ran since it started, alone or among others. `null` for a case it did not run. |
| `POST /api/call` | `{operation, input, actor}`: the anchor of an operation, `op-CreateBoard`; `actor` may be left out, and is then the first of the world who is its agent | `{status, seconds, body, actor}`: the operation called once, by that actor signed in, the route filled from the input. No Background is set. |
| `PUT /api/review` | the review, as Markdown | `{path}`: the file written, `review.md` beside `specification/`, which holds nothing it does not read. A megabyte at most, and never through a link or onto a directory of that name. |

A refusal is `{refused}`, a sentence saying why, whatever its status: 400 for what is not understood or a suite that cannot be read, 403 for what is not the page's own or not allowed here, 404 for what the suite has not, 409 while a run or a call is under way, 413 for a body too large, 503 where the database cannot be reached.

### What a run of many cases tells

`POST /api/runs` answers while it runs: each message is one line of JSON, sent when it is said, and `is` says what it is.

| `is` | With | Said |
| --- | --- | --- |
| `started` | `mode`, `module` when a module was asked, `cases`, and `operations`: each `{ref, name, cases}`, the anchors of its cases in the order they are run | Once, first: what is to be run. |
| `running` | `ref`, the anchor of a case | Before each case. |
| `ran` | `ref`, `operation`, `result` (`passed`, `failed` or `error`), `seconds`, and `failed`: each thing that did not hold as `{ref, says}`, as for one case | After each case. Its call, its answer and its log are kept, and told when they are asked for: `GET /api/ran`. |
| `ended` | `passed`, `failed`, `errors`, `seconds`, `stopped`, and `report`: the file the run was written to, or `null`, then with `unwritten` when a file was given and could not be written | Once, last. |

The page speaks back by staying or leaving: a run whose asker closed the connection stops before its next case, and writes no report. A server that fails while it tells ends on a line that is a refusal, `{refused}`.

- **A run empties a database.** Running a case sets its Background. Where the configuration does not say, as `true`, that the database may be emptied (`protected`), no case is run, and only what is entered by `GET` is called, by an actor who is signed in first as the configuration signs them in.
- **Nothing is run of a suite that cannot be read**, as the runner runs nothing of it: the page is told what cannot be read.
- **On this machine, for its own page.** `--api` is refused with a `--host` that is not this machine: `localhost`, `::1` and `127.0.0.1` to `127.255.255.254` are. A request that names another host or comes from another origin is refused, the page as well as the API, and so is a body that is not JSON said as such: a page of another site cannot start a run, nor show this one inside itself. Whoever is on this machine can ask, though: the API knows its page from another site's, not one program of this machine from another.
- **From a container, with `--allow-api-on-any-host`.** The flag is the operator's word that the server is reached through a published port, and so is offered on any address, `--host=0.0.0.0` for one. It lifts the machine check only: a host is then an address (IPv4 or IPv6) or this machine's name, never another name, since a name can be made to lead to any address; and the origin is still the page's own. Without the flag nothing changes, and `--api` is refused on a `--host` that is not this machine, with a sentence that names the flag.
- **One at a time.** A run or a call asked while another is under way is refused: a run of many cases is under way until its last message.
- **Nothing told holds what an actor signs in with.** A sign-in is in the log as a line with its status, and nowhere else. And since the input of a case may be read in the world, what a run tells goes through a mask: a text that is something the world holds, or an actor signs in with, is told as `•••` in what was sent, where it went, what was answered and the log, and inside a longer text when it is eight characters or more. A system that answers an actor's address shows `•••` there.

What a page is told of what did not hold is the suite's sentence, and the clause it names. What was seen of the system is in the log alone.

What writes the explorer reads the suite's files and the report, and nothing else: no database, no stack, no front door. The page reaches a system only when its reader sends a call or runs a case. The report is what `--report=` writes: each case with what did not hold and its time, and of each operation what nothing shows of it. It keeps nothing of the wire, since a sign-in is sent with a password: what did not hold is kept in the words of the suite, without what was answered. The world is shown by its names only, and an actor without what they sign in with, since those values can be tokens. What a case sends is shown as its file writes it.

The image runs the server as well, read-only: `docker run --rm -v "$PWD":/suite:ro -p 127.0.0.1:8080:8080 enspirit/opspicy:0.3.2 opspicy serve --host=0.0.0.0`, with the report mounted beside the suite. Not with `--api` by default, which is offered on the machine the server runs on, and a container is not that machine. With `--api` and `--allow-api-on-any-host`, in a stack whose database may be emptied (the development one, whose suite runs there as a service), it is served from the container: `opspicy serve /suite --host=0.0.0.0 --api --allow-api-on-any-host`, the port published on `127.0.0.1` alone. A run then empties the database the suite's `config.ts` points at.
