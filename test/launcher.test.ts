// Which file `opspicy` runs and what it hands it (bin/entry.js): the sub-command it was given,
// and whether what is here is a checkout or the package. Pure: a table of where the command is
// and what it is asked, read as the launcher reads it. That the file then runs is held by the
// tests that run the command (command.ts), from a checkout, and by test/package/ once installed.
import assert from 'node:assert/strict';
import { test } from 'node:test';

type EntryOf = (args: string[], where: { at: string; sources: boolean }) => { file: string; args: string[] };
type HelpOf = (args: string[]) => 'opspicy' | 'explorer' | 'serve' | 'upgrade' | 'version' | null;
type HelpText = (asked: 'opspicy' | 'explorer' | 'serve' | 'upgrade' | 'version', version: string) => string;
// JavaScript with no declaration: named by its address, as Node finds it, and typed here.
const { entryOf, helpOf } = (await import(new URL('../bin/entry.js', import.meta.url).href)) as { entryOf: EntryOf; helpOf: HelpOf };
const { helpText } = (await import(new URL('../bin/help.js', import.meta.url).href)) as { helpText: HelpText };

const CHECKOUT = { at: '/home/somebody/opspicy/', sources: true };

test('the sub-command is the first argument or none, and is not handed on: each file reads its arguments as if run alone', () => {
  const cases: [string[], string, string[]][] = [
    [[], 'src/main.ts', []],
    [['a/suite', '--check'], 'src/main.ts', ['a/suite', '--check']],
    [['--fast', '--report=last.json'], 'src/main.ts', ['--fast', '--report=last.json']],
    [['explorer'], 'src/explorer/build.ts', []],
    [['explorer', 'a/suite', '--out=x.html'], 'src/explorer/build.ts', ['a/suite', '--out=x.html']],
    [['serve', '--api', '--port=0'], 'src/explorer/serve.ts', ['--api', '--port=0']],
    // A suite whose directory has the name of a sub-command is named otherwise: ./serve.
    [['./serve'], 'src/main.ts', ['./serve']],
    [['a/suite', 'serve'], 'src/main.ts', ['a/suite', 'serve']],
    [['--check', 'explorer'], 'src/main.ts', ['--check', 'explorer']],
    [['serve', 'explorer'], 'src/explorer/serve.ts', ['explorer']],
    [['upgrade', 'a/suite'], 'src/upgrade.ts', ['a/suite']],
    // What every object has is no sub-command.
    [['constructor'], 'src/main.ts', ['constructor']],
    [['Serve'], 'src/main.ts', ['Serve']],
  ];
  for (const [given, file, args] of cases) assert.deepEqual(entryOf(given, CHECKOUT), { file, args }, given.join(' '));
});

test('the sources are run where they are and Node runs them, the compiled files anywhere else', () => {
  const cases: [string, string, boolean, string][] = [
    ['a checkout, and the image', '/opt/opspicy/', true, 'src/explorer/serve.ts'],
    ['a checkout on Windows', 'C:\\Users\\somebody\\opspicy\\', true, 'src/explorer/serve.ts'],
    ['a checkout whose directory only holds the name', '/home/somebody/node_modules_kept/opspicy/', true, 'src/explorer/serve.ts'],
    ['installed for one project', '/home/somebody/project/node_modules/@enspirit/opspicy/', false, 'dist/explorer/serve.js'],
    ['installed for everybody', '/usr/local/lib/node_modules/@enspirit/opspicy/', false, 'dist/explorer/serve.js'],
    ['installed on Windows', 'C:\\Users\\somebody\\AppData\\Roaming\\npm\\node_modules\\@enspirit\\opspicy\\', false, 'dist/explorer/serve.js'],
    ['the package, unpacked anywhere', '/tmp/package/', false, 'dist/explorer/serve.js'],
    // Sources that Node would refuse to run are not run: a package that came with its own.
    ['sources under a node_modules', '/home/somebody/project/node_modules/@enspirit/opspicy/', true, 'dist/explorer/serve.js'],
  ];
  for (const [what, at, sources, file] of cases) assert.equal(entryOf(['serve'], { at, sources }).file, file, what);
});

test('the command says how it is used with nothing to do, or when asked, of the sub-command named; its version, asked alone', () => {
  const cases: [string[], ReturnType<HelpOf>][] = [
    [[], 'opspicy'],
    [['--help'], 'opspicy'],
    [['-h'], 'opspicy'],
    [['help'], 'opspicy'],
    [['a/suite', '--check', '--help'], 'opspicy'],
    [['help', 'serve'], 'serve'],
    [['help', 'explorer'], 'explorer'],
    [['help', 'upgrade'], 'upgrade'],
    [['upgrade', '--help'], 'upgrade'],
    [['help', 'nothing'], 'opspicy'],
    [['explorer', '--help'], 'explorer'],
    [['serve', 'a/suite', '--api', '-h'], 'serve'],
    [['--version'], 'version'],
    [['-v'], 'version'],
    // What runs is not asked for help: a suite named, options only, a sub-command alone.
    [['a/suite'], null],
    [['--check'], null],
    [['explorer'], null],
    [['./help'], null],
    // The version of a specification is an option of the explorer's, not the command's.
    [['explorer', '--version=4f2c1ab'], null],
    [['a/suite', '--version'], null],
  ];
  for (const [given, asked] of cases) assert.equal(helpOf(given), asked, given.join(' '));
});

test('each help says every option and variable that what it helps reads', () => {
  const command = helpText('opspicy', '1.2.3');
  assert.match(command, /^opspicy 1\.2\.3: /);
  for (const said of ['--check', '--fast', '--report=<file>', '--help', '--version', 'O=', 'METHOD=', 'CASE=', 'ROBUST=', 'FAILFAST=', 'FAST=', 'LOG_LEVEL=', 'opspicy explorer', 'opspicy serve', 'opspicy upgrade', 'Exit status']) assert.ok(command.includes(said), said);
  const both = ['--report=<file>', '--name=<name>', '--version=<version>', '--runner=<command>', '--help'];
  for (const said of [...both, '--out=<file>']) assert.ok(helpText('explorer', '1.2.3').includes(said), `explorer ${said}`);
  for (const said of [...both, '--host=<host>', '--port=<port>', '--api']) assert.ok(helpText('serve', '1.2.3').includes(said), `serve ${said}`);
  assert.match(helpText('upgrade', '1.2.3'), /^opspicy upgrade \[<suite>\]\n/);
  assert.equal(helpText('version', '1.2.3'), 'opspicy 1.2.3');
});
