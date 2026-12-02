# Development

How opspicy is tested, and how it is released.

```sh
npm ci
npm run typecheck      # everything, example/splitter.ts included
npm test               # needs neither a system nor a browser
npm run test:browser   # needs Chrome: the one installed, or the executable CHROME names
npm run test:package   # needs the registry: installs what would be published, and runs it
```

## What is held by what

| What | Is held by |
| --- | --- |
| What reads a suite ([`notation`](../src/notation.ts), [`citizens`](../src/citizens.ts), [`modelling`](../src/modelling.ts), [`words`](../src/words.ts), [`lines`](../src/lines.ts), [`reading`](../src/reading.ts), and [`files`](../src/files.ts) on a directory made for the test), names ([`naming`](../src/naming.ts)), says what a state variable is and which covers which ([`variables`](../src/variables.ts)), what a formaldef reads of them ([`reach`](../src/reach.ts)), plans ([`planning`](../src/planning.ts), and what a case observes: [`observing`](../src/observing.ts)), chooses what is run ([`selecting`](../src/selecting.ts)), judges ([`judging`](../src/judging.ts)) and tells ([`report`](../src/report.ts), [`report-file`](../src/report-file.ts)) | Pure, and tables of cases with no server and no mock: [`test/`](../test/). |
| What sets a Background, calls and observes ([`world`](../src/world.ts), [`observing`](../src/observing.ts), [`running`](../src/running.ts)), and the command | Cases run over the wire against a keeper of boards, [`test/boards/`](../test/boards/), started in the test's own process: a small real server, and the suite that specifies it. What is asked of a database is held as the statements it is asked: no test has one. |
| The example | [`test/example.test.ts`](../test/example.test.ts): the suite of [`example/`](../example/) reads, and a run of it against the splitter finds its one fault when it is started with it, and nothing else; nothing at all when it is not. [`test/example-page.test.ts`](../test/example-page.test.ts): the page of the splitter says each clause of the suite in its words, and judges every case of it as a run does. [`test/browser/splitter.test.ts`](../test/browser/splitter.test.ts): the page as a member has it, in a Chrome. [`test/example-training.test.ts`](../test/example-training.test.ts) and [`test/browser/training.test.ts`](../test/browser/training.test.ts): the example at one address, the app under `/app/` and its explorer under `/spec/`, where every case is run and the app loses nothing to it. |
| What writes the explorer ([`src/explorer/`](../src/explorer/)) and what its API answers | The same: pure for the document, over the wire for the API. |
| What the page's script decides: what a search finds and in what order, the review file, what a call sends and the command that says it ([`src/explorer/script/`](../src/explorer/script/)) | `test/script*.test.ts`, which read the script as the page does; the copied command is run through a shell, with a stand-in for `curl`. |
| What the script does to the page | [`test/browser/`](../test/browser/): a headless Chrome, driven with `playwright-core`, on the document opened by `file://` as it is used, and served with its API. They **fail** with a sentence saying so when there is no Chrome, never pass unchecked. |
| Which files the command runs, and what it hands them ([`bin/entry.js`](../bin/entry.js)) | A table of cases: [`test/launcher.test.ts`](../test/launcher.test.ts). |
| The package | [`test/package/`](../test/package/): `npm pack`, `npm install` of that file in a directory outside the checkout, then the `opspicy` npm put there, on the suite of the keeper of boards: `--check`, `explorer`, `serve`, a run against the keeper, and a `config.ts` type-checked against what the package declares. |
| The image | CI builds it, type-checks the example's suite in it and runs it there. |
| What these documents link to | [`test/links.test.ts`](../test/links.test.ts): every link, and every heading one names, exists. |

CI ([`.github/workflows/test.yml`](../.github/workflows/test.yml)) runs all of it on Node 22.18 and 24, then pushes the image from the main branch and from a version tag.

## Release

To release: the version in `package.json`, and in the examples of the [README](../README.md) and of [the usage](usage.md), pushed to the main branch; then, once CI has pushed the image of that commit, a tag `v` + that version. CI refuses a tag that names another version, and gives the image of the commit its version: it is not built again.

The package is published by hand, from a checkout of that tag: `npm ci`, `npm run test:package`, then `npm publish`, which builds `dist/` first and publishes for everybody, as the manifest says. CI does not: it holds no token of npm.
