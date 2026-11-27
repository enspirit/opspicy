// node src/explorer/build.ts <suite> [--report=<file>] [--out=<file>]
//
// Writes the wiki of a suite, and of the report of its last run, as one standalone HTML file:
// open it in a browser, offline, and send it as it is.
import { writeFileSync } from 'node:fs';
import { documentAt, optionsOf } from './site.ts';

const { suite, report, out = 'explorer.html' } = optionsOf(process.argv.slice(2));
writeFileSync(out, documentAt(suite, report));
console.log(`The explorer of ${suite} is written to ${out}`);
