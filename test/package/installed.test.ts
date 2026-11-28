// What would be published, installed as anybody installs it: `npm pack` of this repository,
// then `npm install` of that file in a directory made for the test. The directory is outside
// the repository, so the package is under a `node_modules` that is no checkout's, where Node
// runs no TypeScript. What is run is the `opspicy` npm put there, on the suite of test/boards/
// and against its keeper of boards, which runs in this process.
//
// Slow, and `npm install` asks the registry for what the package depends on: this is
// `npm run test:package`, and no part of `npm test`.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dressHere } from '../../src/explorer/site.ts';
import { opspicy, serving } from '../command.ts';
import type { Ended } from '../command.ts';
import { CONFIG, boardKeeper } from '../system.ts';

const REPOSITORY = fileURLToPath(new URL('../..', import.meta.url));
// By its real name: a temporary directory is often reached through a link, and npm's command is one.
const made = realpathSync(mkdtempSync(join(tmpdir(), 'opspicy-package-')));
const project = join(made, 'project');
const PACKAGE = join(project, 'node_modules', '@enspirit', 'opspicy');
const COMMAND = join(project, 'node_modules', '.bin', 'opspicy');
const suite = join(project, 'suite');
const typed = join(project, 'typed');

/** The `config.ts` of test/boards/, as a suite writes it where the package is installed: its type is the package's. */
const CONFIGURED = CONFIG.replace("'/opt/opspicy/src/configuration.ts'", "'@enspirit/opspicy'");
/** What type-checks a `config.ts` there: as test/boards/suite does it, with Node's types from this checkout, the project having no compiler of its own. */
const TSCONFIG = {
  compilerOptions: { target: 'ES2023', module: 'NodeNext', strict: true, verbatimModuleSyntax: true, erasableSyntaxOnly: true, noEmit: true, lib: ['ES2023'], typeRoots: [join(REPOSITORY, 'node_modules', '@types')], types: ['node'] },
  include: ['*.ts'],
};

const npm = (args: string[], cwd: string): string => execFileSync('npm', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const installed = (args: string[], env: Record<string, string> = {}): Promise<Ended> => opspicy(args, env, undefined, COMMAND);

let keeper: Awaited<ReturnType<typeof boardKeeper>>;

before(async () => {
  assert.notEqual(CONFIGURED, CONFIG);
  npm(['pack', '--pack-destination', made], REPOSITORY);
  const packed = readdirSync(made).filter((name) => name.endsWith('.tgz'));
  assert.equal(packed.length, 1);
  mkdirSync(project);
  writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'a-reviewer', private: true, type: 'module' }));
  npm(['install', '--no-audit', '--no-fund', join(made, String(packed[0]))], project);
  cpSync(join(REPOSITORY, 'test', 'boards', 'suite'), suite, { recursive: true });
  writeFileSync(join(suite, 'config.ts'), CONFIGURED);
  keeper = await boardKeeper();
});
after(async () => {
  await keeper?.close();
  rmSync(made, { recursive: true, force: true });
});

test('what is installed is the command and what it runs, as JavaScript: no source, no test, and no compiler beside it', () => {
  assert.deepEqual(readdirSync(PACKAGE).sort(), ['LICENSE', 'README.md', 'bin', 'dist', 'package.json']);
  assert.equal(realpathSync(COMMAND), join(PACKAGE, 'bin', 'opspicy'));
  const files = readdirSync(join(PACKAGE, 'dist'), { recursive: true, encoding: 'utf8' });
  assert.ok(files.includes('main.js'));
  assert.deepEqual(files.filter((name) => name.endsWith('.ts')), ['configuration.d.ts']);
  assert.deepEqual(['typescript', join('@types', 'node')].filter((name) => existsSync(join(project, 'node_modules', name))), []);
});

test('`opspicy --check` reads a suite, and needs no system', async () => {
  const { code, out, err } = await installed([suite, '--check']);
  assert.deepEqual([code, out.trim(), err], [0, '4 specifications read, 1 conditions, 1 predicates and functions', '']);
});

test('`opspicy explorer` writes the one document, with its style, its font, its script and elo-form inside', async () => {
  const out = join(made, 'explorer.html');
  const written = await installed(['explorer', suite, `--out=${out}`]);
  assert.deepEqual([written.code, written.err], [0, '']);
  const html = readFileSync(out, 'utf8');
  // What a checkout dresses the document with: the package has the same beside its compiled code, and the same elo-form.
  const { css, script, form } = dressHere();
  const inside = {
    style: readFileSync(join(REPOSITORY, 'src', 'explorer', 'style.css'), 'utf8'),
    font: readFileSync(join(REPOSITORY, 'src', 'explorer', 'fonts', 'dm-sans-latin.woff2')).toString('base64'),
    'style and font': css,
    script,
    'style of elo-form': form?.css ?? '',
    'elo-form': form?.script.replace(/<\/(script)/gi, '<\\/$1') ?? '',
  };
  assert.deepEqual(Object.entries(inside).filter(([, text]) => text.length < 1000 || !html.includes(text)).map(([what]) => what), []);
});

test('`opspicy serve` says where it is, and answers the page', async () => {
  const served = serving([suite, '--port=0', '--name=boards'], {}, COMMAND);
  try {
    const address = await served.address;
    assert.match(String(address), /^http:\/\/127\.0\.0\.1:[1-9]\d*\/$/);
    const page = await fetch(String(address));
    assert.deepEqual([page.status, (await page.text()).includes('<script type="application/json" id="meta">{"name":"boards",')], [200, true]);
  } finally {
    served.stop();
  }
});

test('the command npm installed says how it is used, and its version', async () => {
  const { version } = JSON.parse(readFileSync(join(REPOSITORY, 'package.json'), 'utf8')) as { version: string };
  const alone = await installed([]);
  assert.deepEqual([alone.code, alone.err, alone.out.split('\n')[0]], [0, '', `opspicy ${version}: specifies the operations of a system by their clauses, and runs them.`]);
  assert.deepEqual(await installed(['--version']), { code: 0, out: `opspicy ${version}\n`, err: '' });
});

test('`opspicy` runs the suite against the keeper of boards, and finds its one fault: 1', async () => {
  const { code, out, err } = await installed([suite], { BOARDS_API: keeper.origin, BOARDS_MAY_BE_EMPTIED: 'yes' });
  assert.equal(code, 1, out + err);
  assert.match(out, /✗ example: a member renames a board\n +DomPost "the board has the name given" does not hold after the call/);
  assert.match(out, /3 operations, 1 observations, 10 cases: 9 pass, 1 fail/);
});

test('`Configure` is declared to a `config.ts` written where the package is installed, and what is no configuration is told', () => {
  // Its errors in the plain form, a line each, whatever the terminal: `tsc` dresses them for one it thinks can show colours.
  const tsc = (): { status: number | null; stdout: string } => spawnSync(join(REPOSITORY, 'node_modules', '.bin', 'tsc'), ['-p', typed, '--pretty', 'false'], { encoding: 'utf8' });
  mkdirSync(typed);
  writeFileSync(join(typed, 'tsconfig.json'), JSON.stringify(TSCONFIG));
  writeFileSync(join(typed, 'config.ts'), CONFIGURED);
  const right = tsc();
  assert.deepEqual([right.status, right.stdout], [0, '']);
  // The type is the one a configuration is held to, not one that lets anything through.
  writeFileSync(join(typed, 'wrong.ts'), CONFIGURED.replace("process.env.BOARDS_MAY_BE_EMPTIED === 'yes'", "'yes'"));
  const wrong = tsc();
  assert.notEqual(wrong.status, 0);
  assert.match(wrong.stdout, /wrong\.ts\(\d+,\d+\): error TS2322: Type 'string' is not assignable to type 'boolean'/);
  // And what it declares is there when the package is imported.
  const kinds = execFileSync(process.execPath, ['--input-type=module', '-e', "import * as all from '@enspirit/opspicy'; console.log(Object.keys(all).sort().join(' '))"], { cwd: project, encoding: 'utf8' });
  assert.equal(kinds.trim(), 'KIT NotConfigured configurationOf');
});
