// The pages of the tests: what the last run decided, of each case of the specification, as HTML
// sections. The specification itself is in pages.ts; a test page says only what happened.
// Pure: the wiki is given, markup is what comes out.
import type { Refs } from './elo.ts';
import { RESULT, citizens, esc, link, list, plural, table } from './html.ts';
import type { Shown } from './html.ts';
import { answeredOf, areaTitle, callerOf, crumbs, sentOf } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf } from './wiki.ts';
import type { CaseView, OperationView, Result, Wiki } from './wiki.ts';

const tile = (value: number | string, label: string, cls = ''): string => `<div class="tile ${cls}"><b>${esc(value)}</b><span>${esc(label)}</span></div>`;
const seconds = (ms: number | undefined): string => (ms === undefined ? '' : `<span class="m s">${(ms / 1000).toFixed(1)} s</span>`);

/** Of the cases of an operation, how many ran, passed, failed. */
function ledger(cases: CaseView[]): { ran: number; passed: number; failed: number; notRun: number } {
  const failed = cases.filter((one) => one.result === 'failed').length;
  const passed = cases.filter((one) => one.result === 'passed').length;
  return { ran: passed + failed, passed, failed, notRun: cases.length - passed - failed };
}

/** The result of an area: failed when one of its operations did, passed when one ran, not run otherwise. */
export function resultOfAll(results: Result[]): Result {
  if (results.includes('failed')) return 'failed';
  return results.includes('passed') ? 'passed' : 'notrun';
}

/**
 * Where the script puts what runs every case, of the suite or of one area, and tells them as they
 * are run: the anchor of the area, as the API is asked, and its name, as the command says it.
 * Nothing without the script, which the page reads without.
 */
const runsPlace = (area?: string): string => `<div class="runs work" data-runs="${area === undefined ? '' : esc(idOf('area', area))}"${area === undefined ? '' : ` data-area="${esc(area)}"`}></div>`;

function overviewPage(wiki: Wiki): Page {
  const run = wiki.run;
  if (!run) {
    const body = `<h1>Tests</h1><p class="lead">No run of this specification is known. A run writes its report beside the console (<span class="mono">--report=</span>), and the explorer shows its results here.</p>${runsPlace()}`;
    return { id: 'tests', kind: 'Tests', title: 'Tests', body };
  }
  const failing = wiki.operations.filter((one) => one.cases.some((kase) => kase.result === 'failed'));
  const failures = failing
    .map((one) => `<h3>${link(`#${idOf('test', one.name)}`, one.name)}</h3>${list(one.cases.filter((kase) => kase.result === 'failed').map((kase) => `${esc(kase.description)}${kase.findings.length ? `<div class="fail">${list(kase.findings.map(esc))}</div>` : ''}`))}`)
    .join('');
  const rows = performing(wiki).map((area) => {
    const of = ledger(area.operations.flatMap((one) => one.cases));
    return [link(`#${idOf('test-area', area.name)}`, areaTitle(area.name)), String(of.passed), String(of.failed), String(of.notRun), RESULT[resultOfAll(area.operations.map((one) => one.result))]];
  });
  const narrowed = run.narrowed.length ? `Asked: <span class="mono">${esc(run.narrowed.join(' '))}</span>. The rest was not run.` : 'The whole suite.';
  const body = `<h1>Tests</h1>
    <p class="lead">Run ${esc(new Date(run.when).toLocaleString('en-GB'))}${run.fast ? ', the fast run' : ''}${run.stopped ? ', stopped at the first failure' : ''}.</p>
    <div class="tiles">${tile(run.ran, 'cases run')}${tile(run.ran - run.failed, 'passing', 'ok')}${tile(run.failed, 'failing', run.failed ? 'ko' : 'ok')}${tile(run.notRun, 'not run')}</div>
    <p class="sub">${narrowed}</p>
    ${runsPlace()}
    <h2>Failing</h2>${failures || '<p class="sub">Nothing fails.</p>'}
    <h2>By area</h2>${table(['Area', 'Passed', 'Failed', 'Not run', 'Result'], rows)}`;
  return { id: 'tests', kind: 'Tests', title: 'Tests', body };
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
  const body = `${crumbs(link('#tests', 'Tests'), link(`#${idOf('test-area', operation.area)}`, areaTitle(operation.area)))}
    <h1 class="code">${esc(operation.name)}</h1>
    <p class="lead">${esc(summary)} ${RESULT[operation.result]}</p>
    <p class="sub">${link(`#${idOf('op', operation.name)}`, 'Specification of this operation')}</p>
    ${casesOf(operation.cases, refs)}`;
  return { id: idOf('test', operation.name), kind: 'Tests', title: `${operation.name} · tests`, nav: 'tests', body };
}

function areaPage(area: { name: string; operations: OperationView[] }): Page {
  const rows = area.operations.map((one) => {
    const of = ledger(one.cases);
    return [link(`#${idOf('test', one.name)}`, one.name), String(of.passed), String(of.failed), String(of.notRun), RESULT[one.result]];
  });
  const body = `${crumbs(link('#tests', 'Tests'))}<h1>${esc(areaTitle(area.name))}</h1>
    ${runsPlace(area.name)}
    ${table(['Operation', 'Passed', 'Failed', 'Not run', 'Result'], rows)}`;
  return { id: idOf('test-area', area.name), kind: 'Tests', title: `${areaTitle(area.name)} · tests`, nav: 'tests', body };
}

/** The areas that have something to run: one that holds words only has no test. */
const performing = (wiki: Wiki): Wiki['areas'] => wiki.areas.filter((area) => area.operations.length > 0);

/** The test pages of a wiki: the overview, each area, and each operation's cases. */
export function testPagesOf(wiki: Wiki): Page[] {
  return [overviewPage(wiki), ...performing(wiki).map(areaPage), ...wiki.operations.map((one) => operationPage(one, wiki.refs))];
}

