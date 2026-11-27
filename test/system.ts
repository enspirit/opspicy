// The system the tests run a suite against, and the suite that specifies it: those of example/,
// which a reader of the README runs by hand. The suite is copied to a directory made for the
// test, since a served explorer writes a review beside the specification.
import { cpSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export { boardKeeper } from '../example/keeper.ts';

/** The suite of example/, on disk, in a directory of its own. */
export function boardsSuite(): string {
  const root = mkdtempSync(join(tmpdir(), 'opspicy-'));
  cpSync(fileURLToPath(new URL('../example/suite', import.meta.url)), root, { recursive: true });
  return root;
}
