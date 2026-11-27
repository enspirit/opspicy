// A suite on disk, in a directory made for the test: its files by their path in the specification,
// and what is beside it: its `config.ts`, and what is under `backgrounds/`.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export function suiteOf(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'opspicy-'));
  for (const [file, text] of Object.entries(files)) {
    const path = join(root, file.startsWith('backgrounds/') || file === 'config.ts' ? '' : 'specification', file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  return root;
}
