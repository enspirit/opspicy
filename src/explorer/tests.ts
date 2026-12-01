// The pages of the tests: what the last run decided, of each case of the specification, as HTML
// sections. The specification itself is in pages.ts; a test page says only what happened.
// Pure: the wiki is given, markup is what comes out.
//
// The Runs page and the page of each module hold the runner: every case, by module and operation, a
// row each, as the last run left it. It reads as it is; the script folds it, runs from it, tells a
// run on its rows as it goes, and opens a case that was run on its log (script/runner.js).
import type { Refs } from './elo.ts';
import { RESULT, citizens, esc, link, list, plural, table } from './html.ts';
import type { Shown } from './html.ts';
import { answeredOf, moduleTitle, callerOf, crumbs, sentOf } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf } from './wiki.ts';
import type { CaseView, OperationView, Result, Wiki } from './wiki.ts';

/** A count of the run, in large: named for the script, which counts again as cases are run. */
const tile = (value: number | string, label: string, key: string, cls = ''): string => `<div class="tile ${cls}" data-tile="${key}"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
const seconds = (ms: number | undefined): string => (ms === undefined ? '' : `<span class="m s">${(ms / 1000).toFixed(1)} s</span>`);

/** Of the cases of an operation, how many ran, passed, failed. */
function ledger(cases: CaseView[]): { ran: number; passed: number; failed: number; notRun: number } {
  const failed = cases.filter((one) => one.result === 'failed').length;
  const passed = cases.filter((one) => one.result === 'passed').length;
  return { ran: passed + failed, passed, failed, notRun: cases.length - passed - failed };
}

/** The result of a module: failed when one of its operations did, passed when one ran, not run otherwise. */
export function resultOfAll(results: Result[]): Result {
  if (results.includes('failed')) return 'failed';
  return results.includes('passed') ? 'passed' : 'notrun';
}

/** How the cases of a row went, in words: what passed, what failed, what was not run. */
function wentOf(cases: CaseView[]): string {
  const of = ledger(cases);
  if (!of.ran) return `${plural(of.notRun, 'case')}, not run`;
  return [`${of.passed} passed`, ...(of.failed ? [`${of.failed} failed`] : []), ...(of.notRun ? [`${of.notRun} not run`] : [])].join(', ');
}

const timeOf = (cases: CaseView[]): string => seconds(cases.some((one) => one.ms !== undefined) ? cases.reduce((sum, one) => sum + (one.ms ?? 0), 0) : undefined);
const kindOf = (kase: CaseView): string => (kase.generated ? 'from a condition' : kase.kind);

/** A row that holds others: a module, or an operation, with how its cases went. What is said beside its name ends with the way to its page of the tests. */
function groupRow(cls: 'rn-module' | 'rn-op', ref: string, within: string | undefined, name: string, sub: string, cases: CaseView[]): string {
  return `<tr class="${cls}" data-ref="${esc(ref)}"${within ? ` data-in="${esc(within)}"` : ''}><th scope="row" class="rn-name"><span class="rn-what">${name}</span> <span class="m s">${sub}</span></th><td class="rn-res">${esc(wentOf(cases))}</td><td class="rn-time">${timeOf(cases)}</td></tr>`;
}

/** A case, as the last run left it; and under it, when it failed, what did not hold. */
function caseRow(kase: CaseView, within: string): string {
  const ref = idOf('case', kase.name);
  const failed = kase.findings.length ? ` data-failed="${esc(JSON.stringify(kase.findings))}"` : '';
  const row = `<tr class="rn-case" data-ref="${esc(ref)}" data-in="${esc(within)}" data-result="${kase.result}"${kase.ms === undefined ? '' : ` data-ms="${kase.ms}"`}${failed}><td class="rn-name"><span class="rn-kind">${kindOf(kase)}</span> <span class="rn-what">${link(`#${ref}`, kase.description)}</span>${kase.for ? ` <span class="m s">for: ${esc(kase.for)}</span>` : ''}</td><td class="rn-res">${RESULT[kase.result]}</td><td class="rn-time">${seconds(kase.ms)}</td></tr>`;
  const more = kase.findings.length ? `<tr class="rn-more" data-of="${esc(ref)}"><td colspan="3"><div class="fail">${list(kase.findings.map(esc))}</div></td></tr>` : '';
  return row + more;
}

/**
 * The runner: every case of some modules, by module and by operation, a row each, with what the last
 * run decided of it. Of one module alone, its operations are the first level, and `scope` names the
 * module as a run is asked of it. The script adds what runs and what folds; without it every row is
 * there to read, and what did not hold is under its case.
 */
function runner(modules: { name: string; operations: OperationView[] }[], scope?: string): string {
  const rows = modules.map((module) => {
    const within = idOf('module', module.name);
    const head = scope === undefined ? groupRow('rn-module', within, undefined, esc(moduleTitle(module.name)), `${plural(module.operations.length, 'operation')} · ${plural(module.operations.flatMap((one) => one.cases).length, 'case')} · ${link(`#${idOf('runs-module', module.name)}`, 'its page')}`, module.operations.flatMap((one) => one.cases)) : '';
    const operations = module.operations.map((operation) => {
      const ref = idOf('op', operation.name);
      const sub = `${esc(operation.agent)} · ${esc(`${operation.entry.method} ${operation.entry.path}`)}${operation.observes ? ' · an observation' : ''} · ${link(`#${idOf('runs', operation.name)}`, 'its page')}`;
      return groupRow('rn-op', ref, scope === undefined ? within : undefined, `<span class="mono">${esc(operation.name)}</span>`, sub, operation.cases) + operation.cases.map((kase) => caseRow(kase, ref)).join('');
    });
    return head + operations.join('');
  });
  const place = scope === undefined ? '' : ` data-scope="${esc(idOf('module', scope))}" data-module="${esc(scope)}"`;
  return `<div class="runner"${place}><div class="rn-bar work"></div><div class="scroll"><table class="rn"><thead><tr><th>${scope === undefined ? 'Module, operation, case' : 'Operation, case'}</th><th>Result</th><th class="rn-time">Time</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`;
}

function overviewPage(wiki: Wiki): Page {
  const run = wiki.run;
  const all = wiki.operations.flatMap((one) => one.cases);
  const of = ledger(all);
  const tiles = `<div class="tiles">${tile(of.ran, 'cases run', 'ran')}${tile(of.passed, 'passing', 'passed', 'ok')}${tile(of.failed, 'failing', 'failed', of.failed ? 'ko' : 'ok')}${tile(of.notRun, 'not run', 'notrun')}</div>`;
  const table = runner(performing(wiki));
  if (!run) {
    const body = `${crumbs('tests', [], 'Runs')}<h1>Runs</h1><p class="lead">No run of this specification is known. A run writes its report beside the console (<span class="mono">--report=</span>), and the explorer shows its results here.</p>${tiles}${table}`;
    return { id: 'runs', kind: 'Runs', title: 'Runs', body };
  }
  const narrowed = run.narrowed.length ? `Asked: <span class="mono">${esc(run.narrowed.join(' '))}</span>. The rest was not run.` : 'The whole suite.';
  const body = `${crumbs('tests', [], 'Runs')}<h1>Runs</h1>
    <p class="lead">Run ${esc(new Date(run.when).toLocaleString('en-GB'))}${run.fast ? ', the fast run' : ''}${run.stopped ? ', stopped at the first failure' : ''}.</p>
    ${tiles}
    <p class="sub">${narrowed}</p>
    ${table}`;
  return { id: 'runs', kind: 'Runs', title: 'Runs', body };
}

/**
 * The cases of an operation, as the run met them: the result, the case with what did not hold,
 * who called, what was sent and answered, and how long it took. Each row names the case it tells
 * the run of, whose own row is on the page of the operation.
 */
function casesOf(cases: CaseView[], refs: Refs): string {
  const rows = cases.map((kase): Shown => {
    const findings = kase.findings.length ? `<div class="fail">${list(kase.findings.map(esc))}</div>` : '';
    const name = `${esc(kase.description)}<br><span class="m s">${kase.kind}${kase.generated ? ', from a condition' : ''}</span>${findings}`;
    return { kase: idOf('case', kase.name), source: kase.source, name: RESULT[kase.result], description: name, more: [callerOf(kase), sentOf(kase, refs), answeredOf(kase), seconds(kase.ms)] };
  });
  return citizens('Cases', rows, { columns: ['Result', 'Case', 'Caller', 'Sends', 'Answers', 'Time'], note: plural(cases.length, 'case') });
}

function operationPage(operation: OperationView, refs: Refs): Page {
  const of = ledger(operation.cases);
  const summary = operation.result === 'notrun' ? 'Not run.' : `${plural(of.passed, 'case')} passed${of.failed ? `, ${of.failed} failed` : ''}${of.notRun ? `, ${of.notRun} not run` : ''}.`;
  const body = `${crumbs('tests', [link('#runs', 'Runs'), link(`#${idOf('runs-module', operation.module)}`, moduleTitle(operation.module))], operation.name)}
    <h1 class="code">${esc(operation.name)}</h1>
    <p class="lead">${esc(summary)} ${RESULT[operation.result]}</p>
    <p class="sub">${link(`#${idOf('op', operation.name)}`, 'Specification of this operation')}</p>
    ${casesOf(operation.cases, refs)}`;
  return { id: idOf('runs', operation.name), kind: 'Runs', title: `${operation.name} · runs`, nav: 'runs', body };
}

function modulePage(module: { name: string; operations: OperationView[] }): Page {
  const body = `${crumbs('tests', [link('#runs', 'Runs')], moduleTitle(module.name))}<h1>${esc(moduleTitle(module.name))}</h1>
    ${runner([module], module.name)}`;
  return { id: idOf('runs-module', module.name), kind: 'Runs', title: `${moduleTitle(module.name)} · runs`, nav: 'runs', body };
}

/** The modules that have something to run: one that holds words only has no test. */
const performing = (wiki: Wiki): Wiki['modules'] => wiki.modules.filter((module) => module.operations.length > 0);

/** The test pages of a wiki: the overview, each module, and each operation's cases. */
export function testPagesOf(wiki: Wiki): Page[] {
  return [overviewPage(wiki), ...performing(wiki).map(modulePage), ...wiki.operations.map((one) => operationPage(one, wiki.refs))];
}

