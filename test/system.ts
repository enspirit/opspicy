// A system to run a suite against, in the test's own process: a keeper of boards, over HTTP, with
// a front door, a way to sign in and a way to be put back in a seed. It is a real server, small:
// what runs a case against it goes over the wire as it does against any other.
//
// It has one fault, on purpose: renaming a board answers as if it had, and renames nothing. And
// it lets any page call it, as a system that is called from an explorer opened as a file must.
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { suiteOf } from './disk.ts';

interface Board {
  id: number;
  name: string;
}

const PASSWORDS: Record<string, string> = { member: 's3cret-of-member' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

async function sentTo(request: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const chunk of request) text += chunk;
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

/** The keeper of boards: started on a port of its own, it tells its origin and how many times it was put back in a seed. */
export async function boardKeeper(): Promise<{ origin: string; seeded(): number; close(): Promise<void> }> {
  let boards: Board[] = [];
  let seeds = 0;
  const answer = async (request: IncomingMessage): Promise<[number, unknown, Record<string, string>?]> => {
    const { pathname } = new URL(request.url ?? '/', 'http://x');
    if (request.method === 'OPTIONS') return [204, null];
    const who = /who=(\w+)/.exec(request.headers.cookie ?? '')?.[1];
    const sent = request.method === 'GET' ? {} : await sentTo(request);
    const id = Number(/^\/api\/boards\/(\d+)$/.exec(pathname)?.[1]);
    if (pathname === '/seed') return [200, { installed: ((boards = [{ id: 1, name: 'Invoices' }]), ++seeds) }];
    if (pathname === '/login') return (sent.pass ?? sent.password) === PASSWORDS[String(sent.name)] ? [200, { name: sent.name }, { 'set-cookie': `who=${String(sent.name)}; Path=/` }] : [401, { code: 'auth.wrong' }];
    if (!who) return [401, { code: 'auth.signedOut' }];
    if (pathname === '/api/boards' && request.method === 'GET') return [200, boards];
    if (pathname === '/api/boards' && String(sent.name ?? '').trim() === '') return [400, { code: 'boards.nameRequired' }];
    if (pathname === '/api/boards') return [201, boards[boards.push({ id: boards.length + 1, name: String(sent.name) }) - 1]];
    const board = boards.find((one) => one.id === id);
    return board ? [200, board] : [404, { code: 'boards.unknown' }];
  };
  const server: Server = createServer((request, response) => {
    answer(request).then(([status, body, headers]) => response.writeHead(status, { ...CORS, 'content-type': 'application/json', ...headers }).end(body === null ? undefined : JSON.stringify(body)));
  });
  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening));
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seeded: () => seeds, close: () => new Promise((closed) => server.close(() => closed())) };
}

const said = (name: string, description: string, more = ''): string => `- name: ${name}\n  description: ${description}\n${more}`;
const lines = (...all: string[]): string => `${all.join('\n')}\n`;

/** How the suite meets the keeper: where it is and whether it may be emptied are told by the environment, as a suite's are. */
const CONFIG = `export default ({ env }) => ({
  api: env('BOARDS_API'),
  mayEmptyTheDatabase: process.env.BOARDS_MAY_BE_EMPTIED === 'yes',
  background: async (seed) => { await fetch(env('BOARDS_API') + '/seed?id=' + encodeURIComponent(seed), { method: 'POST' }); },
  signIn: async (browser, { name, pass }, who) => {
    const answer = await browser.call('POST', '/login', { name, pass });
    if (answer.status !== 200) throw new Error(who + ' cannot sign in with ' + pass);
  },
  refusal: { type: 'Refusal', code: (body) => body?.code },
});
`;

/** The suite that specifies the keeper, on disk: what it does, and the renaming it does not. */
export const boardsSuite = (): string =>
  suiteOf({
    'config.ts': CONFIG,
    'areas.yml': said('_shared', 'What every area says.') + said('boards', 'The boards.'),
    'agents.yml': said('Visitor', 'Anybody.') + said('Member', 'Somebody who signed in.', '  is: Visitor\n'),
    'backgrounds.yml': said('test/base', 'One board, Invoices.'),
    'world.yml': lines('actors:', '  - name: member', '    description: A member.', '    is: Member', '    with: { name: member, pass: s3cret-of-member }', '  - name: visitor', '    description: Nobody in particular.', '    is: Visitor'),
    'state.yml': lines('state:', '  - name: boards', '    description: The boards who looks sees.', '    formaldef: GET /api/boards -> Boards'),
    '_shared/types.elo': '# Why something is refused.\nRefusal = { code: String }\n',
    '_shared/conditions.yml': lines('- description: the requester is signed in', '  formaldef: boards != null', '  violated: as visitor -> 401 auth.signedOut'),
    'boards/functions.yml': said('board(id)', 'The board of this number.', '  formaldef: first(filter(boards, b ~> b.id == id))\n'),
    'boards/types.elo': lines('# A board.', 'Board = { id: Int, name: String }', '# The boards.', 'Boards = [Board]', '# What a board is made of.', 'BoardGiven = { name :? String }', '# A board, and the name to give it.', 'BoardRenamed = { id: Int, name: String }', '# Who enters, and what proves it.', 'Entering = { name: String, password: String }'),
    'boards/operations/Enter.yml': lines(
      'name: Enter',
      'description: Somebody signs in.',
      'agent: Visitor',
      'entry: POST /login',
      'input: Entering',
      'ReqPre:',
      '  - ( ) the password is theirs',
      'counterexamples:',
      '  - when: the password is wrong',
      '    for: the password is theirs',
      '    given: test/base, as visitor',
      '    input: { name: member, password: wrong }',
      '    then: 401 auth.wrong',
    ),
    'boards/operations/CreateBoard.yml': lines(
      'name: CreateBoard',
      'description: A member makes a board.',
      'agent: Member',
      'entry: POST /api/boards',
      'input: BoardGiven',
      'output: Board',
      'ReqPre:',
      '  - (x) the requester is signed in',
      `  - (x) it has a name: "!isBlank(input.name | '')"`,
      'DomPost:',
      '  - (x) there is one more board, of this name: count(boards) == count(old.boards) + 1 && board(output.id).name == input.name',
      'examples:',
      '  - when: a member makes a board',
      '    given: test/base, as member',
      '    input: { name: Suppliers }',
      '    then: 201',
      '',
      'counterexamples:',
      '  - when: the name is blank',
      '    for: it has a name',
      '    given: test/base, as member',
      "    input: { name: '  ' }",
      '    then: 400 boards.nameRequired',
    ),
    'boards/operations/RenameBoard.yml': lines(
      'name: RenameBoard',
      'description: A member gives a board another name.',
      'agent: Member',
      'entry: PUT /api/boards/:id',
      'input: BoardRenamed',
      'output: Board',
      'ReqPre:',
      '  - (x) the requester is signed in',
      'DomPost:',
      '  - (x) the board has the name given: board(input.id).name == input.name',
      'examples:',
      '  - when: a member renames a board',
      '    given: test/base, as member',
      '    input: { id: 1, name: Bills }',
      '    then: 200',
    ),
  });
