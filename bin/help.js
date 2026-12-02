// What `opspicy` says of itself: with nothing to do, or when asked (--help, -h, help), of the
// command or of one sub-command; and its version. JavaScript, as the launcher that prints it is,
// and pure: test/launcher.test.ts reads it.

const DOCUMENTATION = 'https://github.com/enspirit/opspicy';

const OPSPICY = `opspicy {version}: specifies the operations of a system by their clauses, and runs them.

Usage:
  opspicy <suite> [options]              run a suite against the system it specifies
  opspicy explorer [<suite>] [options]   write the suite's explorer, one HTML file
  opspicy serve [<suite>] [options]      serve the suite's explorer over HTTP
  opspicy upgrade [<suite>]              rewrite a suite written for an earlier opspicy
  opspicy help [explorer | serve | upgrade]   show this help, or that of a sub-command

A suite is a directory holding a config.ts and a specification/. Given options only,
the suite is the current directory: \`opspicy --check\` reads the one you are in.

Options:
  --check            read the suite and say what cannot be read, a case whose input
                     is not of its type among it; call nothing
  --fast             the fast run: every clause but those marked (+), through the front
                     door alone, of what each case reads
  --fuzzed           also run the counterexamples made from the type of each input:
                     an attribute left out, a value of another kind, a constraint broken
  --scenarios        run the scenarios alone: user journeys, each step called from
                     the state the one before left; a run of the whole suite takes
                     them after its cases
  --report=<file>    also write what the run decided, as JSON, for the explorer
  -h, --help         show this help
  -v, --version      show the version

Environment, to narrow a run or tell more of it:
  O=<text>           only the operations whose name, file or route holds it
  METHOD=<method>    only those entered by that method: GET, POST, PUT or DELETE
  CASE=<text>        only the cases whose \`when\` holds it
  ROBUST=<which>     no: the examples only · only: the counterexamples only ·
                     generated: only the counterexamples the conditions give ·
                     fuzzed: only those made from the types, as --fuzzed makes them
  FUZZED=yes         also the counterexamples made from the types, as --fuzzed
  SCENARIO=<text>    only the scenarios whose name or file holds it, and no case
  FAILFAST=yes       stop at the first case that fails, or the first scenario
  FAST=yes           the fast run, as --fast
  LOG_LEVEL=<level>  WARN: only what fails · INFO (default) · DEBUG: what each case
                     sent and was answered · TRACE: every step, timed

Exit status:
  0  every case that was run passes, and every step of every scenario
  1  a case does not pass, or a step
  2  nothing could be run: the suite cannot be read, its config.ts fails or does
     not say the database may be emptied, or its system does not answer

Examples:
  opspicy example/suite --check
  O=AddExpense LOG_LEVEL=DEBUG opspicy example/suite
  opspicy example/suite --report=last.json
  opspicy explorer example/suite --report=last.json

Documentation: ${DOCUMENTATION}`;

/** What the explorer and the served explorer both read. */
const ABOUT_THE_SUITE = `  --report=<file>      the report of a run (opspicy --report), shown beside each case
  --name=<name>        the name of the specification (by default, its directory's)
  --version=<version>  its version, which the review file says
  --runner=<command>   the command the page gives to run a case (opspicy <suite>)`;

const EXPLORER = `opspicy explorer [<suite>] [options]

Writes the wiki of a suite as one standalone HTML file: search it, read it, take notes
and save them as review.md, offline. It needs neither the system nor the suite's
config.ts. The suite is the current directory when none is named.

Options:
  --out=<file>         where it is written (explorer.html)
${ABOUT_THE_SUITE}
  -h, --help           show this help

Example:
  opspicy explorer example/suite --report=last.json --out=explorer.html

Documentation: ${DOCUMENTATION}/blob/main/doc/explorer.md`;

const SERVE = `opspicy serve [<suite>] [options]

Serves the same wiki over HTTP, read-only, written again when the suite changes. Notes
are saved as review.md, beside the specification. The suite is the current directory
when none is named. Stop it with Ctrl-C.

Options:
  --host=<host>        where it listens (127.0.0.1; 0.0.0.0 in a container)
  --port=<port>        the port (8080; 0 for any free one)
  --api                also run what the page asks: one case, every case of an
                       operation, of a module or of the suite, or a call as an actor.
                       It meets the system through the suite's config.ts, and running
                       a case empties its database: offered on this machine only.
  --allow-api-on-any-host
                       with --api, offer it on any address, as a container does when
                       its port is published: a run still empties the database that
                       the suite's config.ts points at. Only for a stack that is
                       meant to be emptied.
${ABOUT_THE_SUITE}
  -h, --help           show this help

Example:
  opspicy serve example/suite --report=last.json --api

Documentation: ${DOCUMENTATION}/blob/main/doc/explorer.md`;

const UPGRADE = `opspicy upgrade [<suite>]

Rewrites, in place, the files of a suite written for an earlier opspicy in the form this one
reads, and says what it changed: comments, order and quotes are kept. Then it says what it found
and cannot decide (a counterexample whose input is not of its operation's type), and, the first
time, what changed that no file shows. Run again, it finds nothing to rewrite. The suite is the
current directory when none is named. Commit before, and read the difference after.

From 0.1 and 0.2: agents.yml and backgrounds.yml, a list each, become a map of their description
and their list.

From 0.3: state.yml said the routes of the state and, apart, the relations of the database. It
becomes one list of state variables, each with what observes it (web, db); a function that reads
one item of a collection by its key becomes the item of that state.

From 0.6: the areas of areas.yml become the modules of system.yml, in the order they were read,
and areas.yml is removed. Each state of state.yml is said by the module that keeps it, in its own
state.yml: the one module whose words read it, where there is one.

From 0.7: a sentence that said its formaldef after it, as "sentence: formaldef", says it in its
long form, as "description" and "formaldef", and says no mark there. One that said (+) of a
formaldef that reads no database is told: it is now checked in the fast run too.

Documentation: ${DOCUMENTATION}/blob/main/CHANGELOG.md`;

const TEXTS = { opspicy: OPSPICY, explorer: EXPLORER, serve: SERVE, upgrade: UPGRADE };

/**
 * What is printed for what helpOf (entry.js) found asked.
 *
 * @param {'opspicy' | 'explorer' | 'serve' | 'upgrade' | 'version'} asked
 * @param {string} version the version of the package
 * @returns {string}
 */
export const helpText = (asked, version) => (asked === 'version' ? `opspicy ${version}` : TEXTS[asked].replace('{version}', version));
