// The explorer over HTTP: the one document, as the files of the suite are at each request (it is
// written again when they changed, and kept otherwise: afresh.ts), and, when it is asked to, the
// API its page runs cases and calls operations through (api.ts). Without the API it is read-only:
// it answers GET and HEAD, and needs neither a database nor a stack.
//
// The API changes things: a run empties a database. So it is offered on this machine only, to
// the page this server gave: a request that names another host, or comes from another origin, is
// refused, and so is a body that is not what the page sends (machine.ts). The page itself is
// refused to a host that is not this machine, wherever the server is offered on this machine only.
// With --allow-api-on-any-host (a container, behind a published port) the host may be any address,
// never a name, and the origin is still held to the page's own.
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { call, health, isStreamed, ran, review, run, runs } from './api.ts';
import type { Bench, Streamed, Told } from './api.ts';
import { isLoopback, ownPage } from './machine.ts';
import { documentKept } from './site.ts';
import type { Options } from './site.ts';

// Nothing served is shown inside another page: a page that frames this one could have its
// reader click what runs a case, and that click would be the page's own.
const SECURED = {
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'self' http: https:; frame-ancestors 'none'",
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};
const TEXT = { ...SECURED, 'content-type': 'text/plain; charset=utf-8' };
const LIMIT = 1_000_000;
const refused = (status: number, why: string): Told => ({ status, body: { refused: why } });
const NOT_JSON = refused(400, 'What is asked is JSON, said as application/json.');
const TOO_MUCH = refused(413, `What is asked is more than the API takes: ${LIMIT / 1_000_000} MB.`);
const written = (bench: Bench, markdown: string | null): Told => (markdown === null ? TOO_MUCH : review(bench, markdown));

/**
 * What a request carries, as text; nothing when it is more than the API takes, in bytes. What is
 * over is read and not kept: the refusal waits for the end of what is sent, so that whoever sent
 * it is there to read it.
 */
function bodyOf(request: IncomingMessage): Promise<string | null> {
  return new Promise((resolve) => {
    let chunks: Buffer[] = [];
    let bytes = 0;
    request.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      chunks = bytes > LIMIT ? [] : [...chunks, chunk];
    });
    request.on('end', () => resolve(bytes > LIMIT ? null : Buffer.concat(chunks).toString('utf8')));
    request.on('error', () => resolve(null));
  });
}

/** What a request asks, as JSON said as such; a refusal otherwise. */
async function jsonOf(request: IncomingMessage): Promise<{ asked: unknown } | Told> {
  if (!(request.headers['content-type'] ?? '').startsWith('application/json')) return NOT_JSON;
  const text = await bodyOf(request);
  if (text === null) return TOO_MUCH;
  try {
    return { asked: JSON.parse(text) };
  } catch {
    return NOT_JSON;
  }
}

/**
 * One at a time. A call changes the state a case is judged on, and a case puts back the state a
 * call was made on: whatever reaches the system is alone to do so, and what is asked meanwhile
 * is refused.
 */
function oneAtATime(): (work: () => Promise<Told | Streamed>) => Promise<Told | Streamed> {
  let busy = false;
  return async (work) => {
    if (busy) return refused(409, 'A case is being run, or an operation called: one at a time.');
    busy = true;
    let telling = false;
    try {
      const answer = await work();
      if (!isStreamed(answer)) return answer;
      // What is told as it comes is under way until its last word: the next is refused until then.
      telling = true;
      return { ...answer, stream: (say, gone) => answer.stream(say, gone).finally(() => (busy = false)) };
    } finally {
      if (!telling) busy = false;
    }
  };
}

/** What the API answers a request: a refusal for what is not the page's own, not understood, or asked while a case runs or an operation is called. */
function apiOf(bench: Bench, anyHost: boolean): (request: IncomingMessage, path: string) => Promise<Told | Streamed> {
  const alone = oneAtATime();
  return async (request, path) => {
    if (!ownPage(request.headers.host, request.headers.origin, anyHost)) return refused(403, 'The API answers the page this server gave, on this machine, and nobody else.');
    const asked = `${request.method} ${path}`;
    if (asked === 'GET /api/health') return health(bench);
    if (asked === 'GET /api/ran') return ran(bench, new URL(request.url ?? '/', 'http://x').searchParams.get('case'));
    if (asked === 'PUT /api/review') return written(bench, await bodyOf(request));
    const work = { 'POST /api/run': run, 'POST /api/runs': runs, 'POST /api/call': call }[asked];
    if (!work) return refused(404, `The API has no ${asked}.`);
    const body = await jsonOf(request);
    if (!('asked' in body)) return body;
    return alone(() => work(bench, body.asked));
  };
}

const ELSEWHERE = 'This explorer is served on this machine, and read there by a name of it: localhost, 127.0.0.1, [::1].\n';
/**
 * What is told as it comes, over HTTP: a line of JSON for each message, sent as it is said. Who
 * asked may leave before the end, which the connection says: nothing more is written, and what
 * tells is told so.
 */
function streamed(response: ServerResponse, answer: Streamed, failed: (error: unknown) => void): void {
  let gone = false;
  response.on('close', () => (gone = true));
  response.writeHead(200, { ...SECURED, 'content-type': 'application/x-ndjson; charset=utf-8', 'x-accel-buffering': 'no' });
  const say = (message: Record<string, unknown>): void => void (gone || response.write(`${JSON.stringify(message)}\n`));
  answer.stream(say, () => gone).then(() => response.end(), failed);
}

const READ_ONLY = async (): Promise<Told> => refused(404, 'This explorer is served to be read: it runs nothing. Serve it with --api, on this machine.');

function page(request: IncomingMessage, response: ServerResponse, path: string, written: () => string): void {
  if (request.method !== 'GET' && request.method !== 'HEAD') return void response.writeHead(405, { ...TEXT, allow: 'GET, HEAD' }).end('Read-only.\n');
  // A browser asks for an icon whatever the page says: there is none, and that is no error of the page.
  if (path === '/favicon.ico') return void response.writeHead(204, SECURED).end();
  if (path !== '/' && path !== '/index.html') return void response.writeHead(404, TEXT).end('Not found: the explorer is one page, at /.\n');
  // Written before anything is said of it: a document that cannot be written is not answered as one.
  const document = written();
  response.writeHead(200, { ...SECURED, 'content-type': 'text/html; charset=utf-8' }).end(request.method === 'HEAD' ? undefined : document);
}

/** What went wrong is said in the log of the server, and the answer says only that something did: as text for the page, as a refusal for the API. */
function failing(response: ServerResponse, type: string, said: string): (error: unknown) => void {
  return (error) => {
    console.error(error instanceof Error ? error.message : String(error));
    if (!response.headersSent) response.writeHead(500, { ...SECURED, 'content-type': type });
    response.end(said);
  };
}

/** The server of an explorer: of its page, and of the API when a bench is given to run on. */
export function serverOf(options: Options, bench: Bench | null): Server {
  const api = bench ? apiOf(bench, options.anyHost) : READ_ONLY;
  // Offered on this machine, it is read by a name of this machine: a name of another site that
  // was made to lead here (DNS rebinding) would let a page of that site read the specification.
  const here = isLoopback(options.host);
  const document = documentKept(options);
  return createServer((request, response) => {
    const path = (request.url ?? '/').split('?')[0] ?? '/';
    if (path.startsWith('/api/')) {
      const failed = failing(response, 'application/json', JSON.stringify({ refused: 'The server failed: see its log.' }));
      return void api(request, path).then((answer) => (isStreamed(answer) ? streamed(response, answer, failed) : response.writeHead(answer.status, { ...SECURED, 'content-type': 'application/json' }).end(JSON.stringify(answer.body))), failed);
    }
    if (here && !isLoopback(request.headers.host ?? '')) return void response.writeHead(403, TEXT).end(ELSEWHERE);
    try {
      page(request, response, path, document);
    } catch (error) {
      failing(response, TEXT['content-type'], 'The explorer could not be written: see the log of its server.\n')(error);
    }
  });
}
