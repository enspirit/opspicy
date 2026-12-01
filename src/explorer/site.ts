// The wiki of a suite on disk, and of the report of its last run: the one document both the file
// and the server give. An edited specification or a new run shows at the next asking: the suite
// is read again when its files are no longer what they were (afresh.ts).
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPECIFICATION } from '../files.ts';
import { parseReport } from '../report-file.ts';
import type { Report } from '../report-file.ts';
import { kept, stampOf, suiteAt } from './afresh.ts';
import { documentOf } from './document.ts';
import type { Dress } from './document.ts';
import { wikiOf } from './wiki.ts';

const here = (path: string): URL => new URL(path, import.meta.url);

/** The parts of the page's script, in the order they are read: a part names what those before it declare. The buttons of a row are in the order of the parts that add them: ƒ (rows), ⇄ (uses), ▶ (run), ✎ (notes). */
const PARTS = ['base', 'formaldef', 'ranking', 'search', 'rows', 'using', 'uses', 'filter', 'peeking', 'peek', 'markdown', 'noting', 'calling', 'copying', 'served', 'running', 'run', 'runner', 'notes', 'review', 'connection', 'sending', 'call', 'depending', 'main'];

/** The style, with its one font inside it: the page fetches nothing. */
const styleHere = (): string => {
  const font = readFileSync(here('./fonts/dm-sans-latin.woff2')).toString('base64');
  return `@font-face{font-family:"DM Sans";src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:100 1000;font-style:normal;font-display:swap}\n${readFileSync(here('./style.css'), 'utf8')}`;
};

/**
 * The script, its parts in one function: nothing of it is global. A part that throws while the
 * page loads takes the mark of the script off the document, which then reads as it does with no
 * script, every formaldef shown: half a script is worse than none. What was thrown is still told.
 */
const scriptHere = (): string => {
  const parts = PARTS.map((part) => readFileSync(here(`./script/${part}.js`), 'utf8')).join('\n');
  return `(() => {\n'use strict';\ntry {\n${parts}} catch (error) {\ndocument.documentElement.classList.remove('js');\nthrow error;\n}\n})();`;
};

/**
 * What builds the form an operation is called with: elo-form, the contrib of Elo, as its package
 * gives it. Its standalone script, which defines `EloForm` with Elo and Luxon inside, and its
 * style: the explorer is one document that fetches nothing, so it carries both.
 */
const packaged = (file: string): string => readFileSync(fileURLToPath(import.meta.resolve(`@enspirit/elo-form/${file}`)), 'utf8');
const formHere = (): NonNullable<Dress['form']> => ({ css: packaged('elo-form.css'), script: packaged('standalone') });

/** What the document is dressed with, as this directory holds it. */
export const dressHere = (): Dress => ({ css: styleHere(), script: scriptHere(), form: formHere() });

export interface Options {
  /** The directory of the suite. */
  suite: string;
  /** The report of its last run, written by `--report=` of the runner. */
  report?: string;
  out?: string;
  /** The name of the specification, its directory's when none is given; and its version, when one is told. */
  name?: string;
  version?: string;
  /** The command that runs the suite, as its reader would type it: `opspicy <suite>` when none is given. */
  runner?: string;
  host: string;
  port: number;
  /** Whether the server also runs what its page asks. */
  api: boolean;
  /** Whether the API is offered on any address, not on this machine only: the operator's word for a container, which publishes its port. */
  anyHost: boolean;
}

/** The options of the command line: `<suite>`, `--report=`, `--out=`, `--name=`, `--version=`, `--runner=`, `--host=`, `--port=`, `--api`, `--allow-api-on-any-host`. */
export function optionsOf(args: string[]): Options {
  const value = (name: string): string | undefined => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  return {
    suite: args.find((arg) => !arg.startsWith('--')) ?? '.',
    report: value('report'),
    out: value('out'),
    name: value('name') || undefined,
    version: value('version') || undefined,
    runner: value('runner') || undefined,
    host: value('host') ?? '127.0.0.1',
    port: Number(value('port') ?? 8080),
    api: args.includes('--api'),
    anyHost: args.includes('--allow-api-on-any-host'),
  };
}

/** The report of a run, when there is one. A file that is not a report is a fault, not an absent run. */
export function reportAt(file: string | undefined): Report | null {
  if (!file || !existsSync(file)) return null;
  const report = parseReport(readFileSync(file, 'utf8'));
  if (!report) throw new Error(`${file} is not a report of opspicy`);
  return report;
}

/** The name of a suite, when it is given none: that of the system its specification names, or of its directory. The page and its API say the same: the notes of one are kept under it. */
export const nameOf = (suite: string): string => suiteAt(suite).model.system.name ?? basename(resolve(suite));

/** The whole wiki, as one HTML document, written now. */
export function documentAt({ suite, report, name, version, runner }: Options): string {
  const read = suiteAt(suite);
  const about = { name: name ?? read.model.system.name ?? basename(resolve(suite)), version, generated: new Date().toISOString(), runner: runner ?? `opspicy ${suite}` };
  return documentOf(wikiOf(read, reportAt(report)), dressHere(), about);
}

/**
 * The same document, as a server gives it: written again only when what it is made of is no
 * longer what it was on disk (afresh.ts). That is what the suite says, how it is configured, the
 * report of its last run, and what this directory dresses the document with.
 */
export function documentKept(options: Options): () => string {
  const madeOf = [join(options.suite, SPECIFICATION), join(options.suite, 'config.ts'), options.report, fileURLToPath(here('.'))];
  return kept(() => stampOf(...madeOf), () => documentAt(options));
}
