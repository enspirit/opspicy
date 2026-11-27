// The commands of the explorer, run as a reader runs them: a process of their own, with the
// arguments given, on this machine. What a command says and how it ends is what is held.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const file = (name: string): string => fileURLToPath(new URL(`../src/explorer/${name}.ts`, import.meta.url));

export interface Ended {
  code: number | null;
  out: string;
  err: string;
}

interface Running {
  /** Resolves once the command said the address it serves at, or ended without saying one. */
  address: Promise<string | null>;
  ended: Promise<Ended>;
  stop(): void;
}

/** Starts a command of the explorer, `build` or `serve`, in a directory and an environment of its own. */
export function command(name: 'build' | 'serve', args: string[], { cwd, env = {} }: { cwd?: string; env?: Record<string, string> } = {}): Running {
  const child = spawn(process.execPath, [file(name), ...args], { cwd, env: { ...process.env, ...env } });
  let [out, err] = ['', ''];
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
