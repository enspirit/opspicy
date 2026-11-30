// The example, whole, at one address: the app to learn by, the specification to read, and its
// cases to run.
//
//   node example/training.ts [port]     listens on 4000, or on the port given
//
//   /        leads to the page that explains, /app/about
//   /app/    the splitter and its page: the app a member has in hand, and what an analyst reads beside it
//   /spec/   the explorer of its suite (suite/), served with its API: one case, or every case, is run from it
//
// Two splitters are started, and that is the point of it. A run of a case begins by putting the
// system back in a seed, which replaces what it holds: were the cases run against the splitter of
// /app/, whoever is learning there would lose what they did at the first of them. So the cases
// are run against a splitter of their own, which nothing else reaches. That one has its fault,
// since a run is there to find something, and the one of /app/ has none, since an app is there to
// be right:
//
//   SPLITTER_FAULT=no node example/training.ts     the cases are run against a splitter with no fault
//
// What is at this address only passes requests on, each to the server its path names, without the
// part of the path that named it: the splitter and the explorer are what they are alone, and
// neither knows the other. Both pages ask what is beside them, which is why that is enough.
import { mkdtempSync } from 'node:fs';
import { createServer, request as asked } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configurationOf } from '../src/configuration.ts';
import { serverOf } from '../src/explorer/server.ts';
import { nameOf, optionsOf, reportAt } from '../src/explorer/site.ts';
import { splitter } from './splitter.ts';

const SUITE = fileURLToPath(new URL('./suite', import.meta.url));
const TEXT = { 'content-type': 'text/plain; charset=utf-8' };

/** Passes a request on to a server of this machine, at the path given, and its answer back as it comes: a run that is told a line at a time is read a line at a time. */
function passed(request: IncomingMessage, response: ServerResponse, port: number, path: string): void {
  const beyond = asked({ host: '127.0.0.1', port, method: request.method, path, headers: request.headers }, (answer) => {
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(response);
  });
  beyond.on('error', () => (response.headersSent ? response.end() : response.writeHead(502, TEXT).end('What serves this part of the example does not answer.\n')));
  // Who asked may leave before the end: what was asking for them leaves too, and a run that is told to nobody stops.
  response.on('close', () => beyond.destroy());
  request.pipe(beyond);
}

/** The explorer of the suite, with its API, running its cases against the splitter at the origin given; and the report of its last run of every case, in a directory of its own. */
async function explorerOf(target: string): Promise<{ port: number; close(): Promise<void> }> {
  // How the suite meets its system is told by the environment, as its config.ts reads it.
  process.env.SPLITTER_API = target;
  process.env.SPLITTER_MAY_BE_EMPTIED = 'yes';
  const report = join(mkdtempSync(join(tmpdir(), 'splitter-')), 'last.json');
  const options = optionsOf([SUITE, '--api', `--report=${report}`]);
  const lastMode = (): 'fast' | 'complete' | null => {
    const last = reportAt(report);
    return last ? (last.fast ? 'fast' : 'complete') : null;
  };
  const server = serverOf(options, { root: SUITE, config: await configurationOf(SUITE), name: nameOf(SUITE), lastMode, report });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  return { port: (server.address() as AddressInfo).port, close: () => new Promise((closed) => (server.closeAllConnections(), server.close(() => closed()))) };
}

/**
 * The example at one address: started on the port given, or on one of its own, it tells its
 * origin. The cases of the specification are run against a splitter that has its fault, unless
 * it is said otherwise.
 */
export async function training(port = 0, { faulty = true }: { faulty?: boolean } = {}): Promise<{ origin: string; close(): Promise<void> }> {
  const app = await splitter(0, { specification: '../spec/' });
  const scratch = await splitter(0, { faulty });
  const explorer = await explorerOf(scratch.origin);
  const mounted: [string, number][] = [
    ['/app', Number(new URL(app.origin).port)],
    ['/spec', explorer.port],
  ];
  const server = createServer((request, response) => {
    const url = request.url ?? '/';
    const path = url.split('?')[0] ?? '/';
    if (path === '/') return void response.writeHead(302, { location: '/app/about' }).end();
    for (const [mount, beyond] of mounted) {
      // A page asks what is beside it: at `/app`, that would be the root. It is sent where its own things are.
      if (path === mount) return void response.writeHead(301, { location: `${mount}/` }).end();
      if (path.startsWith(`${mount}/`)) return passed(request, response, beyond, url.slice(mount.length));
    }
    response.writeHead(404, TEXT).end('Not found: the example is at /app/, and its specification at /spec/.\n');
  });
  await new Promise<void>((listening) => server.listen(port, '127.0.0.1', listening));
  const close = async (): Promise<void> => {
    server.closeAllConnections();
    await new Promise<void>((closed) => server.close(() => closed()));
    await Promise.all([app.close(), scratch.close(), explorer.close()]);
  };
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close };
}

if (import.meta.main) {
  const faulty = process.env.SPLITTER_FAULT !== 'no';
  const running = await training(Number(process.argv[2] ?? 4000), { faulty });
  console.log(`The example is at ${running.origin}/: the app at /app/, its specification at /spec/.`);
  console.log(`The cases of the specification are run against a splitter of their own, ${faulty ? 'which has its fault: a run of every case finds it' : 'which has no fault: every case passes'}.`);
}
