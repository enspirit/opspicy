// What the command says of itself, as somebody types it: with nothing to do, or asked, it says
// how it is used and answers 0, having read no suite and called nothing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { opspicy } from './command.ts';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

test('`opspicy` alone says how it is used, as --help does, and answers 0', async () => {
  const alone = await opspicy([]);
  assert.deepEqual([alone.code, alone.err], [0, '']);
  assert.match(alone.out, new RegExp(`^opspicy ${version.replaceAll('.', '\\.')}: specifies the operations of a system`));
  assert.match(alone.out, /\nUsage:\n {2}opspicy <suite> \[options\]/);
  for (const asked of [['--help'], ['-h'], ['help']]) assert.equal((await opspicy(asked)).out, alone.out, asked.join(' '));
});

test('a sub-command says how it is used, and the command its version', async () => {
  const served = await opspicy(['serve', '--help']);
  assert.deepEqual([served.code, served.out.split('\n')[0]], [0, 'opspicy serve [<suite>] [options]']);
  assert.equal((await opspicy(['help', 'serve'])).out, served.out);
  assert.match((await opspicy(['explorer', '-h'])).out, /^opspicy explorer \[<suite>\] \[options\]\n/);
  assert.deepEqual(await opspicy(['--version']), { code: 0, out: `opspicy ${version}\n`, err: '' });
});
