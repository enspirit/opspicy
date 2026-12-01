// node src/explorer/serve.ts <suite> [--report=<file>] [--name=<name>] [--version=<version>] [--runner=<command>] [--host=127.0.0.1] [--port=8080] [--api]
//
// Serves the wiki of a suite, and of the report of its last run, over HTTP: the same document as
// build.ts writes, of the suite as it is at each request: written again once a file changed.
// Read-only, and needing no database nor stack; in a container, --host=0.0.0.0.
//
// With --api it also runs what its page asks (server.ts, api.ts): one case, a call as an actor of
// the world, the review written beside the specification. It then meets the system as the runner
// does, by the suite's config.ts, and is offered on this machine only, unless --allow-api-on-any-host
// says it is served from a container, on any address.
import { resolve } from 'node:path';
import { NotConfigured, configurationOf } from '../configuration.ts';
import { isProtected } from './api.ts';
import type { Bench } from './api.ts';
import type { AddressInfo } from 'node:net';
import { urlOf, isLoopback } from './machine.ts';
import { serverOf } from './server.ts';
import { nameOf, optionsOf, reportAt } from './site.ts';
import type { Options } from './site.ts';

function stop(line: string): never {
  console.error(line);
  process.exit(2);
}

/** What the API runs on: the suite, how it meets its system, and the mode of its last run. */
async function benchOf(options: Options): Promise<Bench> {
  if (!isLoopback(options.host) && !options.anyHost) stop(`The API runs cases, which empties a database: it is offered on this machine only, not on ${options.host}. To serve it from a container, which listens on every address, say --allow-api-on-any-host: a run then empties the database the suite's config.ts points at.`);
  const root = resolve(options.suite);
  const config = await configurationOf(root).catch((error) => (error instanceof NotConfigured ? stop(error.message) : Promise.reject(error)));
  const lastMode = (): 'fast' | 'complete' | null => {
    const report = reportAt(options.report);
    return report ? (report.fast ? 'fast' : 'complete') : null;
  };
  return { root, config, name: options.name ?? nameOf(options.suite), version: options.version, lastMode, ...(options.report ? { report: resolve(options.report) } : {}) };
}

const options = optionsOf(process.argv.slice(2));
if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) stop(`--port says where the explorer is served, a number: got ${process.argv.find((arg) => arg.startsWith('--port='))}.`);
const bench = options.api ? await benchOf(options) : null;
const server = serverOf(options, bench).listen(options.port, options.host, () => {
  // The port it has, which is not the one asked for when none was (`--port=0`).
  console.log(`The explorer of ${options.suite} is at ${urlOf(options.host, (server.address() as AddressInfo).port)}`);
  if (bench) console.log(`It runs what its page asks, against ${bench.config.api}${isProtected(bench.config) ? ', whose database it does not empty: no case is run, and only what is entered by GET is called' : ''}.`);
  if (bench && !isLoopback(options.host)) console.log(`It is offered on ${options.host}, as --allow-api-on-any-host says: a request that names a name, not an address, or comes from another origin, is refused.`);
});
