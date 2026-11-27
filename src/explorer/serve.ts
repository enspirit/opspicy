// node src/explorer/serve.ts <suite> [--report=<file>] [--name=<name>] [--version=<version>] [--runner=<command>] [--host=127.0.0.1] [--port=8080]
//
// Serves the wiki of a suite, and of the report of its last run, over HTTP: the same document as
// build.ts writes, read afresh on each request. Read-only: it answers GET and HEAD, and nothing
// else, and needs no database nor stack. In a container, --host=0.0.0.0.
import { createServer } from 'node:http';
import { documentAt, optionsOf } from './site.ts';

const options = optionsOf(process.argv.slice(2));
const { suite, host, port } = options;

const server = createServer((request, response) => {
  const secured = { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'self' http: https:", 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { ...secured, allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' }).end('Read-only.\n');
    return;
  }
  const path = (request.url ?? '/').split('?')[0];
  if (path !== '/' && path !== '/index.html') {
    response.writeHead(404, { ...secured, 'content-type': 'text/plain; charset=utf-8' }).end('Not found: the explorer is one page, at /.\n');
    return;
  }
  try {
    response.writeHead(200, { ...secured, 'content-type': 'text/html; charset=utf-8' }).end(request.method === 'HEAD' ? undefined : documentAt(options));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    response.writeHead(500, { ...secured, 'content-type': 'text/plain; charset=utf-8' }).end('The specification could not be read: see the server log.\n');
  }
});

server.listen(port, host, () => console.log(`The explorer of ${suite} is at http://${host}:${port}/`));
