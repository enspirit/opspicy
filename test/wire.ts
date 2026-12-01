// A request to a server of the test's own process, with the headers it is given: fetch does not
// let a caller lie about its host or its origin, and a served explorer is told apart by both.
import { request as httpRequest } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Answered {
  status: number;
  /** What was answered: JSON as data, anything else as `{ text }`. */
  body: Record<string, any>;
  headers: Record<string, unknown>;
}

export function over(port: number, method: string, path: string, headers: Record<string, string> = {}, body?: string | Buffer): Promise<Answered> {
  return new Promise((done, failed) => {
    const sent = httpRequest({ host: '127.0.0.1', port, method, path, headers }, (response) => {
      let text = '';
      // As one text: a chunk ends anywhere, and a character that two chunks share would be read as two that are none.
      response.setEncoding('utf8');
      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => done({ status: response.statusCode ?? 0, body: (response.headers['content-type'] ?? '').includes('json') ? JSON.parse(text) : { text }, headers: response.headers }));
    });
    sent.on('error', failed);
    sent.end(body);
  });
}

/** Starts a server on a port of its own, on this machine, and tells the port. */
export async function listening(server: Server): Promise<number> {
  await new Promise<void>((started) => server.listen(0, '127.0.0.1', started));
  return (server.address() as AddressInfo).port;
}
