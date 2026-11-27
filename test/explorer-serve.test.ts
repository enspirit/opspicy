// `serve.ts` and `build.ts`, as they are run: what their arguments are read as, where the served
// explorer is offered, and what refuses to start. The commands are processes of their own
// (commands.ts), on a suite made on disk for the test.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { optionsOf } from '../src/explorer/site.ts';
import { command } from './commands.ts';
import { boardsSuite } from './system.ts';

const root = boardsSuite();
const SYSTEM = { BOARDS_API: 'http://127.0.0.1:1', BOARDS_MAY_BE_EMPTIED: 'no' };
const metaOf = (html: string): Record<string, unknown> => JSON.parse(html.slice(html.indexOf('id="meta">') + 'id="meta">'.length, html.indexOf('</script>', html.indexOf('id="meta">'))));

test('the arguments are the suite, this directory when none is named, and what is asked of the explorer', () => {
  assert.deepEqual(optionsOf([]), { suite: '.', report: undefined, out: undefined, name: undefined, version: undefined, runner: undefined, host: '127.0.0.1', port: 8080, api: false });
  const asked = optionsOf(['--api', 'a/suite', '--report=last.json', '--out=x.html', '--name=boards', '--version=4f2c1ab', '--runner=npm run it', '--host=::1', '--port=7280']);
  assert.deepEqual(asked, { suite: 'a/suite', report: 'last.json', out: 'x.html', name: 'boards', version: '4f2c1ab', runner: 'npm run it', host: '::1', port: 7280, api: true });
  assert.deepEqual([optionsOf(['--name=', '--version=', '--runner=']).name, optionsOf(['--name=a=b']).name, optionsOf(['--port=0']).port], [undefined, 'a=b', 0]);
  assert.ok(Number.isNaN(optionsOf(['--port=web']).port));
});

test('build writes the one document where it is told, explorer.html when it is told nowhere, and says so', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'opspicy-out-'));
  const named = await command('build', [root, `--out=${join(cwd, 'boards.html')}`, '--name=boards', '--version=4f2c1ab', '--runner=npm run it'], { cwd }).ended;
  assert.deepEqual([named.code, named.err], [0, '']);
  assert.match(named.out, /^The explorer of \S+ is written to \S+boards\.html: \d+\.\d\d MB\n$/);
  const { generated, ...meta } = metaOf(readFileSync(join(cwd, 'boards.html'), 'utf8'));
  assert.deepEqual(meta, { name: 'boards', version: '4f2c1ab', runner: 'npm run it', run: null });
  assert.equal(new Date(String(generated)).toISOString(), generated);
  assert.equal((await command('build', [root], { cwd }).ended).code, 0);
  assert.equal(existsSync(join(cwd, 'explorer.html')), true);
});

test('serve says where it is, on this machine unless told otherwise, and what it serves is the document', async () => {
  const served = command('serve', [root, '--port=0', '--name=boards']);
  try {
    const address = await served.address;
    assert.match(String(address), /^http:\/\/127\.0\.0\.1:[1-9]\d*\/$/);
    const page = await fetch(String(address));
    assert.deepEqual([page.status, metaOf(await page.text()).name], [200, 'boards']);
    assert.equal((await fetch(`${address}api/health`)).status, 404);
  } finally {
    served.stop();
  }
});

test('with --api it is offered on this machine only: a host that is every interface, or another machine, keeps it from starting', async () => {
  for (const host of ['0.0.0.0', '::', '192.168.1.10', 'evil.example', '']) {
    const refused = await command('serve', [root, '--api', `--host=${host}`, '--port=0'], { env: SYSTEM }).ended;
    assert.deepEqual([refused.code, refused.out], [2, ''], host);
    assert.match(refused.err, /^The API runs cases, which empties a database: it is offered on this machine only, not on /, host);
  }
});

test('with --api it starts on this machine by any of its names, and answers its own page there', async (t) => {
  const v6 = Object.values(networkInterfaces()).flat().some((one) => one?.address === '::1');
  for (const host of ['127.0.0.1', 'localhost', '::1']) {
    if (host === '::1' && !v6) {
      t.diagnostic('this machine has no ::1: --host=::1 is held by the table of machine.ts alone');
      continue;
    }
    const served = command('serve', [root, '--api', `--host=${host}`, '--port=0'], { env: SYSTEM });
    try {
      const address = await served.address;
      assert.match(String(address), host === '::1' ? /^http:\/\/\[::1\]:\d+\/$/ : new RegExp(`^http://${host.replace(/\./g, '\\.')}:\\d+/$`), host);
      const health = await fetch(`${address}api/health`);
      assert.deepEqual([health.status, ((await health.json()) as { protected: boolean }).protected], [200, true], host);
    } finally {
      served.stop();
    }
  }
});

test('a port that is none keeps it from starting, with a sentence and no trace', async () => {
  for (const port of ['web', '70000', '-1', '80.5']) {
    const refused = await command('serve', [root, `--port=${port}`]).ended;
    assert.deepEqual([refused.code, refused.err], [2, `--port says where the explorer is served, a number: got --port=${port}.\n`], port);
  }
});
