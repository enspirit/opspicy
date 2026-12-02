// How the suite meets the splitter: where it is and whether it may be emptied are told by the
// environment, as a suite's are.
//
// The type is imported from where opspicy's image has it, as a suite built on that image does:
// Node drops the line when it runs the file, and `tsc -p .` in the image checks it.
import type { Configure } from '/opt/opspicy/src/configuration.ts';

const configure: Configure = ({ env }) => ({
  api: env('SPLITTER_API'),

  // Setting a Background empties the splitter: nothing is run where this is not said.
  mayEmptyTheDatabase: process.env.SPLITTER_MAY_BE_EMPTIED === 'yes',

  // The splitter puts itself back in a seed when asked to, by the name of the Background. A system with a database has dbagent do it.
  background: async (seed) => {
    const answer = await fetch(`${env('SPLITTER_API')}/seed?id=${encodeURIComponent(seed)}`, { method: 'POST' });
    if (!answer.ok) throw new Error(`the splitter has no seed "${seed}"`);
  },

  // What an actor signs in with is what world.yml says they have.
  signIn: async (browser, { name, password }, who) => {
    const answer = await browser.call('POST', '/login', { name, password });
    if (answer.status !== 200) throw new Error(`${who} cannot sign in`);
  },

  // What is not of the type of an input is refused with a 400, whatever its code: the splitter's own refusals of it are held to the type's.
  refusal: { type: 'Refusal', code: (body) => (body as { code?: unknown } | null)?.code, notOfItsType: '400' },
});

export default configure;
