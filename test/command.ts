// The command, as somebody runs it: `bin/opspicy` in a process of its own, on a suite on disk.
// What it is told through the environment is what the test gives it and nothing else, so a
// variable of whoever runs the tests (O, LOG_LEVEL) does not narrow a run here. The command is
// that of this checkout, unless another is named: the one npm installed (test/package/).
import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const COMMAND = fileURLToPath(new URL('../bin/opspicy', import.meta.url));

export interface Ended {
  code: number | null;
  out: string;
  err: string;
}

/** What a command says is read as text: a chunk ends anywhere, and a character that two chunks share would be read as two that are none. */
const asText = (child: { stdout: Readable; stderr: Readable }): void => void (child.stdout.setEncoding('utf8'), child.stderr.setEncoding('utf8'));

/** Runs the command and waits for it to end, in the directory given when one is. Not `spawnSync`: the system it calls may be in this process, which must go on answering. */
export function opspicy(args: string[], env: Record<string, string> = {}, cwd?: string, command = COMMAND): Promise<Ended> {
  return new Promise((ended, failed) => {
    const child = spawn(command, args, { cwd, env: { PATH: process.env.PATH ?? '', ...env } });
    let [out, err] = ['', ''];
    asText(child);
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('error', failed);
    child.on('close', (code) => ended({ code, out, err }));
  });
}

/** `opspicy serve`, which does not end by itself: the address it says it is at, or nothing when it ended without saying one, how it ended, and what stops it. */
export function serving(args: string[], env: Record<string, string> = {}, command = COMMAND): { address: Promise<string | null>; ended: Promise<Ended>; stop(): void } {
  const child = spawn(command, ['serve', ...args], { env: { PATH: process.env.PATH ?? '', ...env } });
  let [out, err] = ['', ''];
  asText(child);
  let told: (address: string | null) => void = () => {};
  const address = new Promise<string | null>((resolve) => (told = resolve));
  child.stdout.on('data', (chunk) => {
    out += chunk;
    const at = /is at (http\S+)/.exec(out)?.[1];
    if (at) told(at);
  });
  child.stderr.on('data', (chunk) => (err += chunk));
  const ended = new Promise<Ended>((resolve) => child.on('close', (code) => (told(null), resolve({ code, out, err }))));
  return { address, ended, stop: () => void child.kill() };
}
