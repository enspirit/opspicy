// Which file `opspicy` runs, and what it hands it: decided here, apart from the launcher that
// does it (opspicy), so that a table of cases holds it (test/launcher.test.ts). JavaScript, as
// the launcher is: installed, both are under a node_modules, where Node strips no types.

/** The file of each sub-command, from src/ or dist/, without its extension; the runner is asked by none. */
const ENTRIES = { explorer: 'explorer/build', serve: 'explorer/serve' };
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
