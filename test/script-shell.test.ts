// What is copied from the page, given to a real shell: the test that tells whether a command
// says what it seems to. `curl` is a stand-in on the path that writes down each word it was
// given, so what is compared is what a system would have been sent, and not how it was quoted.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const part = (name: string): string => readFileSync(new URL(`../src/explorer/script/${name}.js`, import.meta.url), 'utf8');

interface Connection {
  target: string;
  token: boolean;
  headers: string[];
}
interface Copied {
  curlOf(call: { method: string; path: string }, input: unknown, connection: Connection): string;
  runCommand(entry: { ctx: string; n: string; w: string }, runner: string, lastMode?: string | null): string;
}
const copied: Copied = new Function(`${part('base')}\n${part('calling')}\n${part('copying')}\n${part('running')}\nreturn { curlOf, runCommand };`)();

/**
 * A directory to put in front of the path, with two stand-ins. `curl` writes each word it is
 * given, a NUL after each; `runner` writes how the environment narrows it, then its words.
 */
const bin = mkdtempSync(join(tmpdir(), 'opspicy-bin-'));
const STAND_INS = {
  curl: 'for word in "$@"; do printf \'%s\\0\' "$word"; done',
  runner: 'for word in "$O" "$CASE" "$ROBUST" "$FAST" "$@"; do printf \'%s\\0\' "$word"; done',
};
for (const [name, script] of Object.entries(STAND_INS)) {
  writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`);
  chmodSync(join(bin, name), 0o755);
}

/** The words a command gives the program it runs, in a shell that has these variables and no other. */
const wordsOf = (command: string, variables: Record<string, string> = {}): string[] =>
  execFileSync('/bin/sh', ['-c', command], { env: { PATH: `${bin}:/usr/bin:/bin`, ...variables }, encoding: 'utf8' }).split('\0').slice(0, -1);

const posix = { skip: process.platform === 'win32' && 'there is no /bin/sh here' };

/** A text with everything a shell reads when it is let to: variables, commands, quotes of both kinds, a backslash, a new line. */
const HOSTILE = 'costs $USD 5, ${HOME} and $HOME; `id` $(id) \'single\' "double" \\ end\nnext line $1 $? $$';

test('the shell reads the variables the command wrote, and nothing of a value: no "$", no backtick, no quote, no new line', posix, () => {
  const input = { id: '$HOME', text: HOSTILE, password: 'a-password', '$KEY `id`': "it's" };
  const curl = copied.curlOf({ method: 'PUT', path: '/api/notes/:id' }, input, { target: 'http://localhost:3000', token: true, headers: ['X-Api-Key', '9-lives'] });
  const words = wordsOf(curl, { TOKEN: 'tok-123', X_API_KEY: 'key-456', _9_LIVES: 'nine', PASSWORD: 'typed-at-the-prompt', HOME: '/home/reader', USD: 'dollars', KEY: 'key' });
  assert.deepEqual(words.slice(0, -1), ['-X', 'PUT', 'http://localhost:3000/api/notes/%24HOME', '-H', 'Accept: application/json', '-H', 'Authorization: Bearer tok-123', '-H', 'X-Api-Key: key-456', '-H', '9-lives: nine', '-H', 'Content-Type: application/json', '-d']);
  assert.deepEqual(JSON.parse(words.at(-1)!), { text: HOSTILE, password: 'typed-at-the-prompt', '$KEY `id`': "it's" });
  assert.doesNotMatch(curl, /a-password/);
});

test('what a GET says in its address is read as written too, and a secret there is a variable', posix, () => {
  const curl = copied.curlOf({ method: 'GET', path: '/api/reset/:secret' }, { secret: 'abc', q: '$PATH `id`', at: HOSTILE }, { target: '', token: false, headers: [] });
  const words = wordsOf(curl, { TARGET: 'https://boards.example', SECRET: 'the-link' });
  assert.deepEqual(words, ['-X', 'GET', `https://boards.example/api/reset/the-link?q=${encodeURIComponent('$PATH `id`')}&at=${encodeURIComponent(HOSTILE)}`, '-H', 'Accept: application/json']);
});

test('a secret that is a number is given as a number, and one down a list or a record has a variable of its own', posix, () => {
  const input = { name: 'a', secretPin: 1234, apiSecrets: ['s1', 's2'], password: { current: 'old-one', next: 'new-one' }, passwordKept: true };
  const curl = copied.curlOf({ method: 'POST', path: '/api/deep' }, input, { target: 'http://t', token: false, headers: [] });
  assert.doesNotMatch(curl, /1234|s1|s2|old-one|new-one|true/);
  const words = wordsOf(curl, { SECRETPIN: '4321', APISECRETS_0: 'first', APISECRETS_1: 'second', PASSWORD_CURRENT: 'now', PASSWORD_NEXT: 'then', PASSWORDKEPT: 'false' });
  assert.deepEqual(JSON.parse(words.at(-1)!), { name: 'a', secretPin: 4321, apiSecrets: ['first', 'second'], password: { current: 'now', next: 'then' }, passwordKept: false });
  const read = copied.curlOf({ method: 'GET', path: '/api/pins/:secretPin' }, { secretPin: 1234, passwords: [7] }, { target: 'http://t', token: false, headers: [] });
  assert.deepEqual(wordsOf(read, { SECRETPIN: '4321', PASSWORDS_0: 'seven' })[2], 'http://t/api/pins/4321?passwords=seven');
});

test('a value that says what the command says a variable with is a text like any other', posix, () => {
  const input = { note: 'opspicy.0.HOME. opspicy.1.TOKEN. opspicy.2.', id: 'opspicy.0.HOME.', password: 'x' };
  const curl = copied.curlOf({ method: 'POST', path: '/api/:id' }, input, { target: 'http://t/opspicy.3.HOME.', token: false, headers: [] });
  const words = wordsOf(curl, { HOME: '/home/reader', TOKEN: 'tok-123', PASSWORD: 'typed' });
  assert.equal(words[2], 'http://t/opspicy.3.HOME./api/opspicy.0.HOME.');
  assert.deepEqual(JSON.parse(words.at(-1)!), { note: input.note, password: 'typed' });
});

test('the command that runs one case gives the runner its operation and its when as they are written, whatever they hold', posix, () => {
  const command = copied.runCommand({ ctx: 'Create Board; echo pwned $HOME `id`', n: "it's $HOME, \"quoted\"; echo $(id)", w: 'counterexample 2' }, 'runner suite --report=last.json', 'fast');
  assert.deepEqual(wordsOf(command, { HOME: '/home/reader' }), ['Create Board; echo pwned $HOME `id`', "it's $HOME, \"quoted\"; echo $(id)", 'only', 'yes', 'suite', '--report=last.json']);
});
