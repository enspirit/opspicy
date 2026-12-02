// The pages of the scenarios: the user journeys the suite says, each as it is said, a line each
// (Given, When, Then), with what the last run decided of each step. What a line is, formally (the
// operation called, what is sent and answered, a formaldef), is under it, folded: a journey is
// read in words first. Under The tests: a scenario is not a promise of one operation, which its
// own page says, and is run as its cases are.
// Pure: the wiki is given, markup is what comes out.
import { RESULT, citizens, elo, esc, link, list, markOf, mono, named, plural, said } from './html.ts';
import type { Clause } from '../suite.ts';
import type { Shown } from './html.ts';
import { answeredOf, crumbs, sentOf } from './operation.ts';
import type { Page } from './operation.ts';
import { idOf } from './wiki.ts';
import type { ScenarioView, StepView, Wiki } from './wiki.ts';

const row = (label: string, value: string): string => `<dt>${esc(label)}</dt><dd>${value}</dd>`;
const waited = (ms: number): string => (ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`);
const seconds = (ms: number | undefined): string => (ms === undefined ? '' : `<span class="m s">${(ms / 1000).toFixed(1)} s</span>`);
/** The word a line of the journey starts with: Given, When, Then, And, But. */
const word = (says: string): string => `<span class="gk">${esc(says)}</span>`;

/**
 * What a When is, formally: who calls, the operation called and what triggers it, what is sent and
 * answered, and what a refused step is refused for. Under its line, folded as a formaldef is: the
 * journey reads without it.
 */
function formalOf(step: StepView, wiki: Wiki): string {
  const actor = step.kase.given.actor;
  const kase = { ...step.kase, result: step.result, findings: [] };
  const rows = [
    row('Caller', actor ? link(`#${idOf('actor', actor)}`, actor) : '<span class="m">nobody</span>'),
    row('Calls', named(idOf('op', step.call), step.call)),
    ...(step.triggered ? [row('Triggered by', `${said(step.triggered.description)}${step.triggered.formaldef ? elo(step.triggered.formaldef, wiki.refs) : ''}`)] : []),
    row('Sends', sentOf(kase, wiki.refs)),
    row('Answers', answeredOf(kase)),
    ...(step.kase.kind === 'counterexample' && step.kase.for ? [row('Refused for', said(step.kase.for))] : []),
    ...(step.eventually.length ? [row('Waits', esc(step.within === undefined ? 'as long as the configuration says' : `${waited(step.within)} at most`))] : []),
  ];
  return `<dl class="meta">${rows.join('')}</dl>`;
}

/** A When of the journey: what somebody does, in its words, with the operation it calls beside it and what the last run decided of it. */
function whenShown(step: StepView, wiki: Wiki): Shown {
  const findings = step.findings.length ? `<div class="fail">${list(step.findings.map(esc))}</div>` : '';
  const refused = step.kase.kind === 'counterexample' ? '<br><span class="m s">refused</span>' : '';
  return { id: idOf('step', step.name), source: step.source, name: word(step.word), description: '', formaldef: formalOf(step, wiki), more: [`${said(step.description)}${findings}`, `${named(idOf('op', step.call), step.call)}${refused}`, `${RESULT[step.result]} ${seconds(step.ms)}`] };
}

/** What the journey says is found after a When: right after its call, or a moment later. Whether it is checked, its mark, is in a column of its own, so that the sentences of a journey line up. */
function thenShown(clause: Clause, later: boolean, wiki: Wiki): Shown {
  const eventually = later ? '<span class="m">eventually</span> ' : '';
  return { id: idOf('clause', clause.name), source: clause.source, name: word(clause.word ?? 'Then'), description: markOf(clause), formaldef: clause.formaldef ? elo(clause.formaldef, wiki.refs) : undefined, more: [`${eventually}${said(clause.description)}`, '', ''] };
}

/** The journey, a row each line: where it starts, then what somebody does and what they find, in the order it is said. */
function journeyOf(scenario: ScenarioView, wiki: Wiki): Shown[] {
  const background = wiki.backgrounds.find((one) => one.name === scenario.given);
  const given: Shown = { name: word('Given'), description: '', more: [`${background ? `${said(background.description)} ` : ''}<span class="m s wraps">${link(`#${idOf('background', scenario.given)}`, scenario.given)}</span>`, '', ''] };
  return [given, ...scenario.steps.flatMap((step) => [whenShown(step, wiki), ...step.kase.and.map((clause) => thenShown(clause, false, wiki)), ...step.eventually.map((clause) => thenShown(clause, true, wiki))])];
}

function scenarioPage(scenario: ScenarioView, wiki: Wiki): Page {
  const unstarted = scenario.findings.length ? `<div class="fail">${list(scenario.findings.map(esc))}</div>` : '';
  const meta = [row('Specification', mono(scenario.file)), row('Last run', `${RESULT[scenario.result]}${unstarted}`)];
  const journey = citizens('Journey', journeyOf(scenario, wiki), {
    columns: ['', '', '', 'Calls', 'Last run'],
    widths: ['7%', '3%', '60%', '16%', '14%'],
    note: `${plural(scenario.steps.length, 'step')}, each from the state the one before left`,
  });
  const body = `${crumbs('tests', [link('#scenarios', 'Scenarios')], scenario.name)}
    <h1>${esc(scenario.name)}</h1>
    <p class="lead">${said(scenario.description)}</p>
    <dl class="meta">${meta.join('')}</dl>
    <div class="journey">${journey}</div>`;
  return { id: idOf('scenario', scenario.name), kind: 'Scenario', title: scenario.name, nav: 'scenarios', source: scenario.source, said: scenario.description, quote: scenario.description, body };
}

function scenariosPage(wiki: Wiki): Page {
  const how = 'User journeys: what somebody does with the system, call after call, and what they find. Each starts from one Background, set once, and each of its steps calls an operation from the state the step before left. A step is checked as a case of its operation is, where the journey has arrived, and may say what is found a moment later. A run takes them after the cases, or alone.';
  const shown = wiki.scenarios.map((one): Shown => ({
    home: idOf('scenario', one.name),
    source: one.source,
    name: link(`#${idOf('scenario', one.name)}`, one.name),
    description: said(one.description),
    more: [link(`#${idOf('background', one.given)}`, one.given), [...new Set(one.steps.map((step) => step.call))].map((name) => named(idOf('op', name), name)).join(', '), String(one.steps.length), RESULT[one.result]],
  }));
  const body = `${crumbs('tests', [], 'Scenarios')}<h1>Scenarios</h1>
    <p class="lead">${esc(how)}</p>
    ${citizens('Scenarios', shown, { columns: ['Scenario', '', 'Starts from', 'Calls', 'Steps', 'Last run'], widths: ['18%', '32%', '12%', '20%', '6%', '12%'] })}`;
  return { id: 'scenarios', kind: 'Scenarios', title: 'Scenarios', said: how, body };
}

/** The pages of the scenarios: none, of a suite that says none. */
export const scenarioPagesOf = (wiki: Wiki): Page[] => (wiki.scenarios.length ? [scenariosPage(wiki), ...wiki.scenarios.map((one) => scenarioPage(one, wiki))] : []);
