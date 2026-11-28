// Which file `opspicy` runs, and what it hands it: decided here, apart from the launcher that
// does it (opspicy), so that a table of cases holds it (test/launcher.test.ts). JavaScript, as
// the launcher is: installed, both are under a node_modules, where Node strips no types.

/** The file of each sub-command, from src/ or dist/, without its extension; the runner is asked by none. */
const ENTRIES = { explorer: 'explorer/build', serve: 'explorer/serve', upgrade: 'upgrade' };
const RUNNER = 'main';

/** Where Node refuses to run TypeScript: its own rule, a directory of that name anywhere above. */
const UNDER_NODE_MODULES = /[\\/]node_modules[\\/]/;

/**
 * The file to run, from the directory of opspicy, and its arguments: the sub-command is named
 * first or not at all, and is not handed on, each file reading its arguments as if it were run
 * alone. The sources are run where they are and Node runs them, so from a checkout and in the
 * image, whether or not a dist/ was built there: what is edited is what runs. The compiled files
 * are run otherwise, which is what the package on npm is.
 *
 * @param {string[]} args what the command was given
 * @param {{ at: string, sources: boolean }} where the directory of opspicy, and whether it holds src/
 * @returns {{ file: string, args: string[] }}
 */
export function entryOf(args, { at, sources }) {
  const asked = Object.hasOwn(ENTRIES, args[0] ?? '') ? ENTRIES[args[0]] : null;
  const [directory, extension] = sources && !UNDER_NODE_MODULES.test(at) ? ['src', 'ts'] : ['dist', 'js'];
  return { file: `${directory}/${asked ?? RUNNER}.${extension}`, args: asked ? args.slice(1) : args };
}

const HELP = ['--help', '-h'];
const VERSION = ['--version', '-v'];

/**
 * What the command is asked to say of itself, when it is: its help, with nothing to do or when
 * asked (`--help` or `-h` anywhere, `help` first), of the sub-command it names; or its version,
 * asked alone. Nothing otherwise, and the command runs. A suite whose directory is named `help` is
 * named otherwise: ./help.
 *
 * @param {string[]} args what the command was given
 * @returns {'opspicy' | 'explorer' | 'serve' | 'upgrade' | 'version' | null}
 */
export function helpOf(args) {
  if (args.length === 0) return 'opspicy';
  if (args.length === 1 && VERSION.includes(args[0])) return 'version';
  const [first, ...rest] = args;
  const sub = (name) => (Object.hasOwn(ENTRIES, name ?? '') ? name : 'opspicy');
  if (first === 'help') return sub(rest[0]);
  return args.some((one) => HELP.includes(one)) ? sub(first) : null;
}
