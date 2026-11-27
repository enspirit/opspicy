// node src/explorer/build.ts <suite> [--report=<file>] [--out=<file>] [--name=<name>] [--version=<version>] [--runner=<command>]
//
// Writes the wiki of a suite, and of the report of its last run, as one standalone HTML file:
// open it in a browser, offline, and send it as it is.
import { writeFileSync } from 'node:fs';
import { documentAt, optionsOf } from './site.ts';

const options = optionsOf(process.argv.slice(2));
const { suite, out = 'explorer.html' } = options;
const document = documentAt(options);
writeFileSync(out, document);
console.log(`The explorer of ${suite} is written to ${out}: ${(Buffer.byteLength(document) / 1e6).toFixed(2)} MB`);
