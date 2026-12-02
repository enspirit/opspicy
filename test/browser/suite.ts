// The suite the browser tests read the explorer on: made on disk for the test, rich enough for
// every check (two modules, shared conditions, formaldefs that name each other, a state, a run),
// and the one document of it, as the generator writes it.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { documentAt, optionsOf } from '../../src/explorer/site.ts';
import { suiteOf } from '../disk.ts';

const said = (name: string, description: string, more = ''): string => `- name: ${name}\n  description: ${description}\n${more}`;

/** The name and the version the document is given: what the review file says of the specification. */
export const NAME = 'boards';
export const VERSION = '4f2c1ab';
/** When the run of the report was made. */
export const RAN_AT = '2026-11-27T07:30:00.000Z';

const TYPES = [
  '# A board, as a member sees it.',
  'Board = { id: Int, name: String, shared: Bool }',
  '# The boards of a member.',
  'Boards = [Board]',
  '# What a member sends to make a board.',
  'NewBoard = { name: String }',
  '# A member, as the boards name them.',
  'Owner = { id: Int, email: String }',
  '# The number of a board.',
  'BoardId = Int',
  '# What a board says of its size.',
  'Count = { boards: Int, emails: Int }',
  '',
].join('\n');

const OPERATION = [
  'name: CreateBoard',
  'description: A member makes a board.',
  'agent: Member',
  'entry: POST /api/boards',
  'input: NewBoard',
  'output: Board',
  'ReqPre:',
  '  - (x) the requester is signed in',
  '  - description: it has a name',
  '    formaldef: "input.name != \'\'"',
  'ReqPost:',
  '  - description: the board is listed',
  '    formaldef: ownsBoard(output.id)',
  'examples:',
  '  - when: a member makes one',
  '    given: test/base, as member',
  '    input: { name: Invoices }',
  '    then: 201',
  '    and:',
  '      - description: it has its name',
  '        formaldef: board(output.id).name == input.name',
  'counterexamples:',
  '  - when: the name is empty',
  '    for: it has a name',
  '    given: test/base, as member',
  "    input: { name: '' }",
  '    then: 400 boards.nameRequired',
  '',
].join('\n');

const LISTING = ['name: ListMembers', 'description: A member sees who is a member.', 'agent: Member', 'entry: GET /api/members', 'output: Owner', 'ReqPost:', '  - description: it is a list', '    formaldef: members != null', ''].join('\n');

/** What a run reported: the example and the generated counterexample passed, the other one did not. */
const REPORT = {
  format: 'opspicy-report/1',
  when: RAN_AT,
  narrowed: [],
  fast: false,
  stopped: false,
  operations: [
    {
      file: 'boards/operations/CreateBoard.yml',
      name: 'CreateBoard',
      cases: [
        { kind: 'example', when: 'a member makes one', generated: false, findings: [], ms: 1200 },
        { kind: 'counterexample', when: 'the name is empty', for: 'it has a name', generated: false, findings: ['it is listed'], ms: 40 },
        { kind: 'counterexample', when: 'called as visitor', for: 'the requester is signed in', generated: true, findings: [], ms: 30 },
      ],
    },
  ],
};

/** The suite, on disk. */
export const suiteHere = (): string =>
  suiteOf({
    'system.yml': 'modules:\n' + said('shared', 'What every module says.') + said('boards', 'The boards of a member.') + said('members', 'Who is a member.'),
    'agents.yml': 'agents:\n' + said('Member', 'Somebody who signed in.') + said('Visitor', 'Somebody who did not.'),
    'backgrounds.yml': 'backgrounds:\n' + said('test/base', 'An organisation, and its members.'),
    'world.yml': 'actors:\n  - name: member\n    description: A member.\n    is: Member\n    with: { email: m@x.example, password: a-password }\n  - name: visitor\n    description: Somebody not signed in.\n    is: Visitor\n',
    'boards/state.yml': '- name: boards\n  description: The boards who looks sees.\n  web: GET /api/boards -> Boards\n- name: rows\n  description: The boards as they are kept.\n  item: row(id)\n  db:\n    table: boards\n    attributes: [name]\n',
    'members/state.yml': '- name: members\n  description: The members who looks sees.\n  web: GET /api/members -> Owner\n',
    'shared/conditions.yml': '- description: the requester is signed in\n  formaldef: boards != null\n  violated: as visitor -> 401 auth.signedOut\n',
    'boards/predicates.yml': said('ownsBoard(id)', 'Whether the member has this board.', '  formaldef: board(id) != null\n'),
    'boards/functions.yml':
      said('board(id)', 'The board of this number.', '  formaldef: find(boards, b ~> b.id == id)\n') + said('names()', 'The names of the boards, one per line.', "  formaldef: |\n    map(boards, b ~> b.name)\n      |> join('\\n')\n"),
    'boards/types.elo': TYPES,
    'boards/operations/CreateBoard.yml': OPERATION,
    'members/operations/ListMembers.yml': LISTING,
  });

export interface Built {
  /** The file the document is written to, and its address. */
  file: string;
  url: string;
  html: string;
}

/** The document of the suite, written to a file of its own: how the explorer is used, with no server. */
export function documentFile(): Built {
  const dir = mkdtempSync(join(tmpdir(), 'opspicy-page-'));
  const report = join(dir, 'report.json');
  writeFileSync(report, JSON.stringify(REPORT));
  const html = documentAt(optionsOf([suiteHere(), `--name=${NAME}`, `--version=${VERSION}`, `--report=${report}`]));
  const file = join(dir, 'explorer.html');
  writeFileSync(file, html);
  return { file, url: pathToFileURL(file).href, html };
}

/** The ids of the pages of a document, in the order it holds them: the Review page has no kind, and is not one. */
export const pagesOf = (built: Built): string[] => [...built.html.matchAll(/<section class="page" id="([^"]+)" data-kind=/g)].map((match) => match[1]!);

/** The page a row is at home on, as the document says it. */
export const pageOfRow = (built: Built, row: string): string | undefined => {
  const at = built.html.indexOf(` id="${row}"`);
  return [...built.html.slice(0, at).matchAll(/<section class="page" id="([^"]+)"/g)].pop()?.[1];
};
