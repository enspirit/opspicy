# Brief for Claude Code: the next opspicy explorer

> **A record, not a reference.** This is the brief the explorer was rebuilt from, kept as it was written, with the prototype it describes ([`explorer-next.html`](explorer-next.html), without the Reckless font its titles were drawn in). It was carried out. What the explorer does is in [`explorer.md`](explorer.md), which is right wherever the two differ: the shape of what `/api/run` answers, the name of the commands, where a suite's configuration is.

Nov 27, 2026 · @Bernard

## Goal

Make the generator write, by itself, the explorer that `explorer-next.html` shows. That file is the reference: it is today's generated `explorer.html` with a new stylesheet, a new sidebar, a top bar, two extra pages and a new script. The 183 generated pages inside it were not touched.

The reference does at run time, by reading its own page, several things the generator knows for certain at build time. Your job is to move that knowledge into the generator, keep the behaviour, and add a small serve mode for what a static file cannot do.

In order of importance to the user:

1. Search covers everything, and every page that lists items can be filtered.
2. The formaldef of any item shows with one click.
3. Notes taken while reading become one Markdown review file that an AI agent can map back to the specification.
4. One example or counterexample can be run on its own.
5. An operation can be called by hand, with a form for its input and a saved connection.

Start by reading the generator and `explorer-next.html` side by side. Read its `<style>` block, the `<nav class="side">`, the `.tools` bar, the `#review` and `#proposals` sections, the `<dialog id="conf">` and the final `<script>`. The script is commented by feature, numbered 1 to 7.

## Ground rules

These hold for every change. If one of them blocks a feature, stop and say so rather than work around it.

- **One file.** The explorer stays a single self-contained HTML file that opens from `file://` with no network. No framework, no build step for the page, no CDN.
- **It only reads the specification.** The specification is edited in the editor, as YAML and Elo. The explorer never writes to it.
- **Addresses are stable.** Every existing `id` and every `#hash` keeps working. Routing stays the CSS `:target` rule; the script must not replace it.
- **Without the script it still reads.** Pages, tables and links work with JavaScript off. The script adds search, filters, notes, runs and calls.
- **Secrets never show.** What an actor signs in with is not printed, as today. A token or a header value is never written to storage that outlives the tab, to the review file, or to a copied command.
- **Light and dark** from one set of tokens, following the system, with `data-theme` on the root as an override.
- **Keyboard.** Every action has a real button. Shortcuts are additions: `/` search, `f` filter, `d` formal definitions, `n` note, `Esc` to leave a field.
- **Colour is never the only signal.** A result is a glyph and a word; a mark has a title.
- **Half a screen.** It is used beside an editor. Check 1360, 760 and 390 pixels wide: no sideways scroll outside a table's own scroller.
- **Keep the vocabulary.** Citizen, formaldef, area, clause, case, background, actor: use the words the generator already uses, in code and on screen.

## What the generator must emit

Eight additions to the generated HTML remove every guess the reference script makes. Do these first: the features below depend on them.

| Emit | Shape | What it replaces in the reference |
| --- | --- | --- |
| An address on every row | `id` on each `tr.citizen`. On a test-page row, `data-case="case-CreateBoard-examples-1"`, since the id is taken by the case's own row. | About 400 rows have no id. `refOf()` matches a test row to its case by comparing names. |
| A source on every row and page | `data-source="boards/conditions.yml:12"`: file and line, relative to the specification root. | `describe()` can name a file only for operations, types and conditions, and never a line. |
| Links inside Elo | `<a class="ref" href="#predicate-seesBoard">seesBoard</a>` in every `pre.elo` and `code.elo`, resolved by the Elo parser. | `linkify()` scans text nodes with a regex. It cannot tell a lambda variable or a field name from a citizen of the same name. |
| Where a listed item is at home | `data-home="type-Board"` and the item's formaldef a second time, on rows of listing pages (Words, Types, an agent's operations). | The script follows the first link of the row to find the formaldef to show in place. |
| The search index | One JSON array in `#index`: `{h, k, n, x, c, ctx}` per page and per addressed row. `h` anchor, `k` kind, `n` name or sentence, `x` other text, `c` formaldef as text, `ctx` title of its page. | `build()` walks the whole document on first use. Today's index has 450 entries of `{t, h, k}`; the reference builds about 1,800. |
| The input as data | Per operation, the Elo type of its input with every name resolved, in the form `elo-form` takes, plus where each field goes: route, query or body. Say which fields are secret. | `parseFields()` reads the rendered Elo text and understands only a flat record. Secrets are guessed from field names. |
| Each case as data | On each case row, `data-request` holding actor, method, path and body as JSON. | "Start from a case" and the run command read the rendered table cells. |
| A meta block | `#meta` JSON: specification name, version or commit, generation time, and the last run (time, mode, counts). | The review header reads the page title and the lead of the Tests page. |

Also emit the new chrome as static HTML, as in the reference: the sidebar with its "Your work" group, the `.tools` bar, the `#results` container, the `#review` page and the `#conf` dialog. Do not emit `#proposals`; it was a note for this handover.

The tools column at the end of each row (`td.rt` with ƒ, ▶ and ✎) stays script-made, so a page read without JavaScript has no dead buttons.

## Reading: search, filter, formaldef

These four behaviours are finished in the reference. Port them as they are, fed by the emitted data instead of the page scan.

### Search everything

- The field in the sidebar searches the emitted index: every page and every addressed row, clauses and cases included.
- Several words must all match. A word may match the name, the other text, or the formaldef.
- Ranking per word: exact name 100, name starts with it 60, name contains it 40, other text 15, formaldef 4.
- Results replace the page while the field is not empty. They are grouped by kind in a fixed order, five shown per group with "Show all", and no overall cap.
- Scope buttons narrow to Operations, Types, Words, Clauses, Cases, State or Tests, each with its count. One toggle switches formaldef matching off.
- Matches are marked in the name and the snippet. A formaldef-only match shows the formaldef around the match.
- Arrow keys move through results from the field, Enter opens, Esc clears. Opening a result clears the search and marks the row.

Check: `isBlank` finds clauses whose formaldef uses it. `shared board` finds the EditBoard operation, the Board type and the counterexample "a member asks for a shared board".

### Filter the page

- The top bar holds "Filter this page" on any page with six rows or more.
- It hides the rows that do not hold every word, looking in the row and in its formaldef. A group left empty is hidden. A count reads "14 of 119".
- It resets when the page changes.

Check: on Types, `canManage` leaves the two types whose declaration has that field.

### Formaldef at one click

- **One row:** clicking a row that has a formaldef toggles it, and so does its ƒ button. A click on a link, a field or selected text does nothing.
- **One table:** the button beside the table's title, as today.
- **Everything:** "Formal definitions" in the top bar, or `d`. The choice is remembered.
- **Listing pages:** a row on Words, Types or an agent page opens the formaldef of the item it lists, in place.
- A row reached by its own address opens its formaldef, as today.

Check: on Words, one click on `signedInAs` shows `me != null && me.email == address` under it without leaving the page.

### See where a link leads

- Hovering or focusing a link to a row shows a small card: kind, name, sentence, formaldef.
- A link to a page shows its title and lead, except inside a table row that already says it.
- The card never takes the pointer and closes on scroll.

Check: on CreateBoard, hovering the `condition` link beside "it has a name" shows that condition and its formaldef.

## Notes and the review file

This is the most important story. A reviewer writes notes on items while reading, then hands one Markdown file to an AI agent that must find each item in the specification without help.

### Taking notes

- ✎ at the end of any row writes a note on that row. "Note" in the top bar, or `n`, writes one on the page.
- A note has a kind (comment, question, issue, suggestion) and free text. It is edited in place, under its item, on a yellow field. It saves as you type.
- A note taken on a listing row belongs to the item listed, not to the listing.
- Notes live in `localStorage`. Key them by specification name from `#meta`, so two specifications opened from disk do not share notes. The reference uses one key, `opspicy.notes`; change that.
- Store with each note the `quote` and `source` of its item at the time of writing. After a regeneration, a note whose `ref` is gone must still be listed and exported, under "No longer in the specification".
- The sidebar shows the number of notes. The Review page lists them in the order of the specification, each editable, with a link to its item.

### The file

Review offers "Copy as Markdown" and "Save review.md". In serve mode, saving writes `review.md` at the specification root. From `file://` it downloads.

Write exactly this shape. An agent reads `ref` to name the item, `source` to open the file at the line, and `quote` to confirm it is on the right text.

````markdown
# Specification review

- specification: saras
- version: 4f2c1ab
- tests: 2026-11-27 09:54, fast run, 618 passed, 0 failed
- exported: 2026-11-27T11:14:13Z
- notes: 2 (1 question, 1 issue)

Each note names its item three ways: `ref` is its anchor in explorer.html,
`source` is the file and line that declare it, `quote` is its text as written.

## 1. question · CreateBoard · ReqPre 2

- ref: `clause-CreateBoard-ReqPre-2`
- kind: clause (ReqPre 2)
- operation: `CreateBoard`
- area: `boards`
- source: `boards/operations/CreateBoard.yml:14`
- quote: "it has a name"
- formaldef: `!isBlank(input.name | '')`

Why only blank? What about a name of 300 characters?

## 2. issue · Board

- ref: `type-Board`
- kind: type
- area: `boards`
- source: `boards/types.elo:8`
- quote: "A board as a member sees it: whether they manage it, how many emails it shows them."
- formaldef:

  ```elo
  Board = { id: Int, name: String, shared: Bool, canManage: Bool, filter: BoardFilter, count: Int }
  ```

`count` is not said to be the count for who looks.
````

Rules for the file:

- One `##` section per note, numbered, in specification order. The heading is `kind · title`.
- The keys are always in this order. Leave a key out when it does not apply; never write an empty one.
- A formaldef of one line goes inline in backticks. A longer one goes in a fenced `elo` block, indented under the key.
- The note's text follows the list as plain paragraphs, exactly as typed.
- Nothing from the connection is ever written: no target, no token.

The values in this example (version, line numbers) are made up to show the shape.

## Running a case and calling an operation

A static file cannot run the suite, so these two stories need a serve mode. From `file://` they degrade to a command to copy; they never pretend.

### Serve mode

Add a command that serves the explorer and a small local API from the same origin. Fit its name to the existing command line; `opspicy explore --serve` is only a suggestion. The page finds out it is served by calling `GET /api/health` on its own origin.

| Endpoint | Takes | Answers |
| --- | --- | --- |
| `GET /api/health` | nothing | `{name, version, target, protected, modes}` |
| `POST /api/run` | `{case, mode}` | `{result, mode, seconds, request, answer, failed, log}` |
| `POST /api/call` | `{operation, input}` | `{status, seconds, body}` |
| `PUT /api/review` | the Markdown | `{path}` of the file written |

- `case` is the row's address, such as `case-CreateBoard-examples-1`. `result` is `passed`, `failed` or `error`.
- `failed` lists each clause that did not hold: `{ref, compared: [{expression, value}]}`.
- Bind to `127.0.0.1` only. One run at a time.
- When the target is a stack whose database must not be emptied, `protected` is true: `/api/run` refuses with the reason, and `/api/call` refuses anything but GET.
- Never return what was sent to sign in, in any answer.
- `mode` may be left out of `/api/run`: the server then uses the mode of the last run, or the fast one when there has been none. The answer says which mode ran.
- `log` is the full log of the run, in order and uncut, as the runner writes it.

### Run one case

- ▶ at the end of every example and counterexample row, on operation pages and on test pages.
- It opens a panel under the row: running, then the result in words with its time, the answer's status and body, and each clause that did not hold with a link to it and the values compared.
- Not served: the panel shows the command that runs this one case, with Copy, and one line saying why.
- Remove the "Demo" replay of the last run. It existed only so the reference had something to show.
- Running a case reinstalls the seed of its Background, replacing what the database held. The panel says which Background, such as `test/base`. On a target other than localhost it asks before running.
- A single run uses the mode of the last run, fast by default, and the panel says which. Under the result, a "Full log" part opens to show every line of the run's log, not a summary.

Check: served against a local stack, ▶ on "the name is blank" of CreateBoard answers `passed` with `400 boards.nameRequired`.

### Call an operation

- A fold "Call it yourself" on each operation page, closed, built the first time it opens.
- A form built with elo-form, the contrib in Elo's repository, from the Elo type of the input. Read that contrib first and use it as it is: do not write a form generator of our own. Inline it in the file, with no CDN. A `secret` field is a password field.
- Beside the form, the same input as JSON. Each side follows the other. JSON that does not parse says so and is not sent. Hide the JSON side when the input has a `secret` field.
- "Start from a case" fills both from a case's `data-request`.
- Fields the schema places in the route fill the path. A GET sends the rest as a query; other methods send a JSON body.
- "Send" goes through `/api/call` when served, and straight to the target with `fetch` otherwise. It shows status, time and the body, pretty-printed. No answer: say the server may be down or may refuse calls from this page.
- "Copy as curl" always works. Each header value becomes a placeholder, the token becomes `$TOKEN` and each `secret` value becomes `$NAME`.
- A call that changes data on a host other than localhost asks a second time, naming the host.

Check: on SignIn the password field hides what is typed, the JSON side is hidden, and the copied curl holds `$PASSWORD`.

### Connection

- A dialog opened from the sidebar holds a target URL, a token and any extra headers, for calls made straight from the page. When served, the target and the way to identify the caller come from backend/config.ts on the server; the page learns the target from `/api/health`.
- The target is kept in `localStorage`. The token and the header values are kept in `sessionStorage` only and are gone when the tab closes.
- The sidebar shows the host that calls go to.
- Both ways stay available. A served page calls through the server by default, and calls straight from the page once the Connection names a URL.
- Read `backend/config.ts` before building serve mode. Nothing it holds reaches the page except the address of the target.

## Look

Take the stylesheet of the reference as it is; it already styles the markup the generator writes. It is a quiet wiki in Enspirit's colours and type, with few rules.

- **Tokens.** Every colour, font and tint is a custom property in the first block of the stylesheet, as a `light-dark()` pair. Change the look there and nowhere else.
- **Ground and ink.** Off-white `#fffaf0` with a slightly deeper sidebar `#fbf1de`; off-black `#110e25` ink. Dark swaps them.
- **Type.** DM Sans for everything, with its optical size fixed at 14. The name of the tool, page titles, section titles and the big numbers are DM Sans too, larger and heavier. The reference sets those in Reckless; do not carry that over. A system monospace stack for Elo, JSON and routes.
- **Fonts are embedded.** One `woff2` file, DM Sans subset to Latin, sits in the stylesheet as a data URI. Take it from the reference, or subset it again from the design system. Leave the Reckless file out.
- **Accents are small fills.** Yellow for notes and search matches, green for what passes, light blue for a run panel, a warm tint for what fails, orange for the half disc that marks a section title.
- **Few rules.** One hairline under each table row. No other borders: sections are set apart by space, panels by a tint.
- **Shapes.** Pills for buttons and fields, discs for the ✔ ✚ ○ marks, 10px corners on code and panels.
- **Elo colours** stay as token colours: keywords and functions violet, types and members green, texts and numbers amber, punctuation muted.

Keep the top bar opaque and sticky, and keep `scroll-margin-top` on pages and rows so a target never lands under it.

## Order of work

Six steps, each one a change that leaves the generator working and the explorer usable. Stop after any step and it is still an improvement.

1. **Read and compare.** Generate the explorer from the current specification. Compare its structure with the reference. Write down what the generator already emits and what is new, before changing anything.
2. **Emit the data.** Row addresses, `data-source`, `data-home`, links inside Elo, the full index, the meta block. No visible change yet.
3. **Reading.** The stylesheet, the sidebar, the top bar, and the script for search, filter, formaldef and the hover card. Delete `linkify()`, `build()` and `refOf()` from the port: the emitted data replaces them.
4. **Notes and review.** Notes on rows and pages, the Review page, the Markdown file in the exact shape given above.
5. **Call an operation.** Input types and case requests as data, then the form built with elo-form, the JSON side, curl, and the direct call from `file://`.
6. **Serve mode.** The command and its four endpoints, then ▶ on cases, calls through the server, and saving the review to disk.

### Checks at the end

Add these to the generator's own tests, with whatever headless browser the repository already uses. If it has none, ask before adding one.

- [ ] Every `tr.citizen` has an `id` or a `data-case`, and every one has a `data-source`.
- [ ] Every `href="#…"` in the file points to an element that exists.
- [ ] The index has one entry per page and per addressed row.
- [ ] With JavaScript off, every page opens from its address and every table reads.
- [ ] The four "Check" lines under Reading pass on the real specification.
- [ ] A note on a clause, exported, matches the shape of the review file byte for byte apart from its values.
- [ ] A note whose item was removed is still exported, under "No longer in the specification".
- [ ] No token or header value appears in `localStorage`, in the review file or in a copied command.
- [ ] No sideways scroll at 1360, 760 and 390 pixels, in light and in dark.
- [ ] No error in the console on any of the pages.
- [ ] The file size is reported before and after. Today's explorer is 2.29 MB and the reference 2.43 MB.

## Open questions

Eight points the reference guessed at. Ask about each one when you reach it, rather than keep the guess.

- [ ] **Who is calling?** Settled: both ways. Served, the target and the way to identify the caller come from backend/config.ts. Called straight from the page, the Connection gives a URL, a token and any headers. The reference only sent `Authorization: Bearer`, which free headers now cover.
- [ ] **Command names.** A way to run one case from the command line should already exist. Look for it in the repository yourself when you reach this step; no need to ask. Use its real name in the panel shown from `file://`, and name the serve command to match.
- [ ] **What a single run does to the database.** Settled: running a case reinstalls the seed of its Background, so what the database held is replaced. The panel names that Background. On a target other than localhost it asks before running, and `protected` must stop it.
- [ ] **Fast or complete.** Settled: a single run uses the mode of the last run, and the fast one when there has been none. Its panel shows the full log of the run. The ✚ clauses are only checked in the complete one.
- [ ] **Line numbers for every citizen.** Operations, types and conditions have a file. Nobody knows yet whether the YAML and Elo parsers can give a line for clauses, cases, predicates and functions too. Find out in step 1 and report it. Where a line cannot be had, emit the file alone.
- [ ] **Formaldef on listing pages.** `data-home` stays, to say which item a listed row is about (notes, hover card). Settled: size does not matter, formaldefs do. Emit the formaldef a second time, under every listing row whose item has one, so it never depends on following a link.
- [ ] **The font licence.** Settled: ship DM Sans only. Reckless is not embedded, so the file can be sent outside Enspirit without a question about its licence. Titles are DM Sans too.
- [ ] **What `elo-form` needs.** Yours to settle, nobody else will. Read the contrib before step 5, then decide what it takes as input, how it is bundled into one file with no network, how its form is kept in step with the JSON side, and how an Elo type says a field is secret. Report what you decided before building the form.
