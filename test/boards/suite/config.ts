// How the suite meets the keeper of boards: where it is and whether it may be emptied are told
// by the environment, as a suite's are.
//
// The type is imported from where opspicy's image has it, as a suite built on that image does:
// Node drops the line when it runs the file, and `tsc -p .` in the image checks it.
import type { Configure } from '/opt/opspicy/src/configuration.ts';

const configure: Configure = ({ env }) => ({
  api: env('BOARDS_API'),

  // Setting a Background empties the keeper: nothing is run where this is not said.
  mayEmptyTheDatabase: process.env.BOARDS_MAY_BE_EMPTIED === 'yes',

  // The keeper puts itself back in a seed when asked to. A system with a database has dbagent do it.
  background: async (seed) => {
    await fetch(`${env('BOARDS_API')}/seed?id=${encodeURIComponent(seed)}`, { method: 'POST' });
  },

  // What an actor signs in with is what world.yml says they have.
  signIn: async (browser, { name, pass }, who) => {
    const answer = await browser.call('POST', '/login', { name, pass });
    if (answer.status !== 200) throw new Error(`${who} cannot sign in`);
  },

  // What is refused says why by its code; what is not of the type the keeper takes is refused in one way, whatever is wrong with it.
  refusal: { type: 'Refusal', code: (body) => (body as { code?: unknown } | null)?.code, notOfItsType: '400 request.invalid' },
});

export default configure;
