// npm run build    writes dist/, what the package on npm runs
//
// A checkout and the image run src/ as it is, and need none of this. Node refuses to strip the
// types of a file under a node_modules, which is where a package is installed: so the package
// holds JavaScript, emitted here by tsc, with the one declaration a suite's config.ts imports.
// `npm pack` and `npm publish` run it first (prepack); dist/ is not committed.
//
// Run by npm, which is what puts tsc on the path.
import { execSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

// Made anew: a file whose source is gone would otherwise be published.
rmSync(at('dist'), { recursive: true, force: true });
for (const project of ['tsconfig.build.json', 'tsconfig.types.json']) execSync(`tsc -p ${project}`, { cwd: at('.'), stdio: 'inherit' });

// What the explorer reads beside its code (site.ts) is beside the compiled code too: whatever
// src/ holds that is not TypeScript, which today is the style, the font with its licence, and
// the parts of the page's script.
cpSync(at('src'), at('dist'), { recursive: true, filter: (from) => !from.endsWith('.ts') });
