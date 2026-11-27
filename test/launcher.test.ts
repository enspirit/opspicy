// Which file `opspicy` runs and what it hands it (bin/entry.js): the sub-command it was given,
// and whether what is here is a checkout or the package. Pure: a table of where the command is
// and what it is asked, read as the launcher reads it. That the file then runs is held by the
// tests that run the command (command.ts), from a checkout, and by test/package/ once installed.
import assert from 'node:assert/strict';
import { test } from 'node:test';

type EntryOf = (args: string[], where: { at: string; sources: boolean }) => { file: string; args: string[] };
// JavaScript with no declaration: named by its address, as Node finds it, and typed here.
const { entryOf } = (await import(new URL('../bin/entry.js', import.meta.url).href)) as { entryOf: EntryOf };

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
