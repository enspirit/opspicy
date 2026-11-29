// node src/upgrade.ts [<suite>]
//
// Rewrites a suite written for an earlier opspicy in the form this one reads, in place, and says
// what it changed, then what it found and cannot decide, and, the first time, what no file shows
// (upgrading.ts). Run again, it finds nothing to do: 0. A suite with no specification/ is told
// so: 2.
import { upgrade } from './upgrading.ts';

const suite = process.argv.slice(2).find((arg) => !arg.startsWith('-')) ?? '.';
try {
  const { rewritten, found, unseen } = upgrade(suite);
  const lines = rewritten.length ? [`${suite} is upgraded:`, ...rewritten.map((one) => `  ${one}`)] : [`${suite} is already in the form this opspicy reads: nothing to rewrite.`];
  if (found.length) lines.push('', 'To look at, which it cannot decide:', ...found.map((one) => `  ${one}`));
  if (unseen.length) lines.push('', 'And what no file shows:', ...unseen.map((one) => `  ${one}`), '', 'CHANGELOG.md says everything that changed.');
  console.log(lines.join('\n'));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
}
