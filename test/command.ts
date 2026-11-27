// The command, as somebody runs it: `bin/opspicy` in a process of its own, on a suite on disk.
// What it is told through the environment is what the test gives it and nothing else, so a
// variable of whoever runs the tests (O, LOG_LEVEL) does not narrow a run here.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const COMMAND = fileURLToPath(new URL('../bin/opspicy', import.meta.url));

export interface Ended {
  code: number | null;
  out: string;
  err: string;
}

/** Runs the command and waits for it to end. Not `spawnSync`: the system it calls may be in this process, which must go on answering. */
export function opspicy(args: string[], env: Record<string, string> = {}): Promise<Ended> {
  return new Promise((ended, failed) => {
    const child = spawn(COMMAND, args, { env: { PATH: process.env.PATH ?? '', ...env } });
    let [out, err] = ['', ''];
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('error', failed);
    child.on('close', (code) => ended({ code, out, err }));
  });
}
