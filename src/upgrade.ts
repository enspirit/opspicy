// node src/upgrade.ts [<suite>]
//
// Rewrites a suite written for an earlier opspicy in the form this one reads, in place, and says
// what it changed (upgrading.ts). Run again, it finds nothing to do: 0. A suite with no
// specification/ is told so: 2.
import { upgrade } from './upgrading.ts';

const suite = process.argv.slice(2).find((arg) => !arg.startsWith('-')) ?? '.';
try {
  const done = upgrade(suite);
  console.log(done.length ? [`${suite} is upgraded:`, ...done.map((one) => `  ${one}`)].join('\n') : `${suite} is already in the form this opspicy reads: nothing to do.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
}
