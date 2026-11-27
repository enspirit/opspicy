// The wiki of a suite on disk, and of the report of its last run: the one document both the file
// and the server give. Reads afresh on each call, so an edited specification or a new run shows.
import { existsSync, readFileSync } from 'node:fs';
import { readSuite } from '../files.ts';
import { parseReport } from '../report-file.ts';
import type { Report } from '../report-file.ts';
import { documentOf } from './document.ts';
import { wikiOf } from './wiki.ts';

const STYLE = new URL('./style.css', import.meta.url);

export interface Options {
  /** The directory of the suite. */
  suite: string;
  /** The report of its last run, written by `--report=` of the runner. */
  report?: string;
  out?: string;
  host: string;
  port: number;
}

/** The options of the command line: `<suite>`, `--report=`, `--out=`, `--host=`, `--port=`. */
export function optionsOf(args: string[]): Options {
  const value = (name: string): string | undefined => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  return {
    suite: args.find((arg) => !arg.startsWith('--')) ?? '.',
    report: value('report'),
    out: value('out'),
    host: value('host') ?? '127.0.0.1',
    port: Number(value('port') ?? 8080),
  };
}

/** The report of a run, when there is one. A file that is not a report is a fault, not an absent run. */
export function reportAt(file: string | undefined): Report | null {
  if (!file || !existsSync(file)) return null;
  const report = parseReport(readFileSync(file, 'utf8'));
  if (!report) throw new Error(`${file} is not a report of opspicy`);
  return report;
}

/** The whole wiki, as one HTML document. */
export function documentAt(suite: string, report?: string): string {
  return documentOf(wikiOf(readSuite(suite), reportAt(report)), readFileSync(STYLE, 'utf8'));
}
