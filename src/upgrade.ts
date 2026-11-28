// node src/upgrade.ts [<suite>]
//
// Rewrites a suite written for an earlier opspicy in the form this one reads, in place, and says
// what it changed, then what it found and cannot decide, and, the first time, what no file shows
// (upgrading.ts). Run again, it finds nothing to do: 0. A suite with no specification/ is told
// so: 2.
import { upgrade } from './upgrading.ts';

/** What changed and that no file of a suite shows: told once, when the suite is rewritten from an earlier form. */
const UNSEEN = [
  '`opspicy` alone now says how it is used: a script that ran it with no argument, for the suite of its directory, runs `opspicy .`.',
  'After an example, every state that changed must be one the operation controls: a run tells `"<state>" changed, which <Operation> does not control`. The operation then says what it controls (`controls: [...]`), or a postcondition speaks of that state.',
  'The explorer goes by the name `system.yml` gives the system, when it gives one: the notes of a reader are kept under the name of the specification, which `--name=` still sets.',
];

const suite = process.argv.slice(2).find((arg) => !arg.startsWith('-')) ?? '.';
try {
  const { rewritten, found } = upgrade(suite);
  const lines = rewritten.length ? [`${suite} is upgraded:`, ...rewritten.map((one) => `  ${one}`)] : [`${suite} is already in the form this opspicy reads: nothing to rewrite.`];
  if (found.length) lines.push('', 'To look at, which it cannot decide:', ...found.map((one) => `  ${one}`));
  if (rewritten.length) lines.push('', 'And what no file shows:', ...UNSEEN.map((one) => `  ${one}`), '', 'CHANGELOG.md says everything that changed.');
  console.log(lines.join('\n'));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
}
