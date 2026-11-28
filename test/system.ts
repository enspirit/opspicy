// The system the tests run a suite against, and the suite that specifies it: those of boards/, a
// keeper of boards small enough to bend a case at a time, apart from the example of the README.
// The suite is copied to a directory made for the test, since a served explorer writes a review
// beside the specification.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export { boardKeeper } from './boards/keeper.ts';

/** The suite of boards/, on disk, in a directory of its own; with some of its files written otherwise, or taken away (`null`), by their path from the suite. */
export function boardsSuite(changes: Record<string, string | null> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'opspicy-'));
  cpSync(fileURLToPath(new URL('./boards/suite', import.meta.url)), root, { recursive: true });
  for (const [file, text] of Object.entries(changes)) {
    if (text === null) rmSync(join(root, file));
    else (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));
  }
  return root;
}

/** The `config.ts` of boards/, as text: a test writes it otherwise. */
export const CONFIG = readFileSync(fileURLToPath(new URL('./boards/suite/config.ts', import.meta.url)), 'utf8');
