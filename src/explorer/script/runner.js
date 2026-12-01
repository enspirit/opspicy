// The runner: the table of the Tests page and of the tests page of each module, every case a row
// under its operation, and every operation under its module. The document holds the rows as the last
// run left them; this part folds them (an operation is folded unless a case of it failed), counts
// each row that holds others, and opens a case on what its run told. Served, every row has a ▶
// that runs what it names, the bar above the table runs all of it, and the server tells each case
// as it is run: the rows say where the run is, and a case that was run opens on its call, its
// answer and its log, which the server keeps. Not served, the bar says the command of a terminal.
// What is decided (what is asked, how a row stands, the words) is in running.js.

const CHEVRON = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l4 4-4 4"></path></svg>';
const PLAY = '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 14 14" fill="currentColor"><path d="M4 2.5v9l7.5-4.5z"></path></svg>';

/** What stops the run that is under way, when one is. */
let stopsRun = null;

/** How a case stands, as its row says it: where a run is with it, or what the last one decided. */
const standingOf = (row) => row.dataset.state || row.dataset.result || 'notrun';

/** The rows of a case, wherever the document has it: on the Tests page and on the page of its module. */
const caseRows = (ref) => $$('tr.rn-case').filter((row) => row.dataset.ref === ref);

/** The runners that were made ready: those of the pages that were shown. */
const runnersReady = () => $$('.runner[data-filled]');

/** The cases under a row that holds others: those of an operation, or of the operations of a module. */
function casesUnder(box, row) {
  const within = (ref) => $$('tr.rn-case', box).filter((one) => one.dataset.in === ref);
  if (row.matches('.rn-op')) return within(row.dataset.ref);
  return $$('tr.rn-op', box).filter((one) => one.dataset.in === row.dataset.ref).flatMap((one) => within(one.dataset.ref));
}

/** The rows that hold a case: its operation, and the module of that operation where the table has modules. */
function holding(box, ref) {
  const groups = $$('tr.rn-module, tr.rn-op', box);
  const kase = $$('tr.rn-case', box).find((row) => row.dataset.ref === ref);
  const found = [];
  for (let within = kase && kase.dataset.in; within; within = found.at(-1).dataset.in) {
    const row = groups.find((one) => one.dataset.ref === within);
    if (!row) break;
    found.push(row);
  }
  return found;
}

/** The time of some cases together, as it reads; nothing when none of them was timed. */
function timeTogether(rows) {
  const timed = rows.filter((row) => row.dataset.ms !== undefined);
  return timed.length ? timeText(timed.reduce((sum, row) => sum + Number(row.dataset.ms), 0)) : '';
}

/** A bar of how some cases went: what passed, what did not, and what is left to run. */
const meterHtml = (standing) => `<span class="rn-meter" aria-hidden="true"><i class="ok" style="width:${standing.passedShare}"></i><i class="ko" style="width:${standing.badShare}"></i></span>`;

/** A case says how it stands, and its time. */
function paintCase(row) {
  const standing = caseStanding(standingOf(row));
  $('.rn-res', row).innerHTML = `<span class="res ${standing.cls}">${standing.glyph} ${standing.word}</span>`;
  $('.rn-time', row).textContent = row.dataset.state ? '' : timeTogether([row]);
}

/** A row that holds others says how its cases stand: a bar, the counts, their time. */
function paintGroup(box, row) {
  const cases = casesUnder(box, row);
  const standing = rowStanding(cases.map(standingOf));
  row.classList.toggle('bad', standing.bad > 0);
  row.classList.toggle('busy', standing.busy);
  $('.rn-res', row).innerHTML = `${meterHtml(standing)}<span class="rn-count">${esc(standing.words)}</span>`;
  $('.rn-time', row).textContent = timeTogether(cases);
}

/** What is above the table says how all its cases stand: the bar of the whole, and the counts of the page when it has them. */
function paintWhole(box) {
  const standing = rowStanding($$('tr.rn-case', box).map(standingOf));
  const whole = $('.rn-whole', box);
  if (whole) whole.innerHTML = meterHtml(standing);
  const counts = { ran: standing.ran, passed: standing.passed, failed: standing.bad, notrun: standing.total - standing.ran };
  for (const tile of $$('[data-tile]', box.closest('.page'))) {
    $('b', tile).textContent = counts[tile.dataset.tile];
    if (tile.dataset.tile === 'failed') tile.className = `tile ${standing.bad ? 'ko' : 'ok'}`;
  }
}

/** Every row of a runner says how it stands. */
function paintRunner(box) {
  for (const row of $$('tr.rn-case', box)) paintCase(row);
  for (const row of $$('tr.rn-module, tr.rn-op', box)) paintGroup(box, row);
  paintWhole(box);
}

/** Opens or folds a row, and says so on its button. */
function setOpen(row, open) {
  row.classList.toggle('open', open);
  const button = $('.rn-tw', row);
  if (button) button.setAttribute('aria-expanded', String(open));
}

/**
 * Shows the rows that are to be seen: an operation when its module is open, a case when its
 * operation is, what a case told when the case is open. With the failures alone, a case that did
 * not fail is hidden, and so is a row that holds none that did.
 */
function showRunner(box) {
  const only = box.classList.contains('only-bad');
  const failed = (row) => ['failed', 'error'].includes(standingOf(row));
  let [module, operation, kase] = [true, true, true];
  let shown = 0;
  for (const row of $$('tbody > tr', box)) {
    if (row.matches('.rn-module')) {
      row.hidden = only && !row.classList.contains('bad');
      module = !row.hidden && row.classList.contains('open');
    } else if (row.matches('.rn-op')) {
      row.hidden = !module || (only && !row.classList.contains('bad'));
      operation = !row.hidden && row.classList.contains('open');
    } else if (row.matches('.rn-case')) {
      row.hidden = !module || !operation || (only && !failed(row));
      kase = !row.hidden && row.classList.contains('open');
      if (!row.hidden || (only && failed(row))) shown += 1;
    } else if (row.matches('.rn-more')) row.hidden = !kase;
    else if (row.matches('.rn-none')) row.hidden = !only || shown > 0;
  }
}

/** What the system was asked by a case, and what it answered: the call in a line, what was sent, the status, the body. */
function exchangeHtml(told) {
  const { request, answer } = told;
  const sent = request && request.sent !== undefined ? bodyText(request.sent) : '';
  const call = request ? `<p class="mono">${esc(`${request.method} ${request.path}`)} <span class="m">as ${esc(request.actor)}</span></p>${sent ? `<pre class="out">${esc(sent)}</pre>` : ''}` : '<p class="m">The system was not called.</p>';
  const body = answer ? bodyText(answer.body) : '';
  const said = answer ? `<p class="mono"><b>${esc(answer.status)}</b></p>${body ? `<pre class="out">${esc(body)}</pre>` : '<p class="m">No body.</p>'}` : '<p class="m">The system gave no answer.</p>';
  return `<h4>Call</h4>${call}<h4>Answer</h4>${said}`;
}

/** What did not hold, as a list in the tint of what fails; nothing when everything held. */
const heldHtml = (failed) => (failed.length ? `<div class="fail"><h4>What did not hold</h4><ul>${failed.map(failedLine).join('')}</ul></div>` : '');

/** What a case told when it was run, as the server keeps it: what did not hold, the call and its answer, and beside them the whole log. */
function toldHtml(ref, told) {
  const from = `<p class="m s">Run in the ${esc(told.mode)} mode, from the Background <span class="mono">${esc(told.background)}</span>, in ${esc(timeText(told.seconds * 1000))}.</p>`;
  return `<div class="rn-told"><div>${heldHtml(Array.isArray(told.failed) ? told.failed : [])}${exchangeHtml(told)}${from}${toCase(ref)}</div><div><h4>Log</h4><pre class="rn-log" tabindex="0">${esc((told.log || []).join('\n'))}</pre></div></div>`;
}

/** What is said of a case whose run the server does not keep: what the document knows did not hold, and why there is no more. */
function untoldHtml(row, why) {
  return `${heldHtml(failedOf(row.dataset.failed))}${why}${toCase(row.dataset.ref)}`;
}

/** The way from what a case told to the case itself, as its operation writes it. */
const toCase = (ref) => `<p class="s"><a href="#${esc(ref)}">This case, in the specification</a></p>`;

/** Fills what is under a case that is open: what its run told, asked of the server when the page is served, or what stands for it. */
async function fillTold(row) {
  const more = row.nextElementSibling;
  const ref = row.dataset.ref;
  const cell = $('.rn-detail', more);
  if (row.dataset.state) {
    cell.innerHTML = `<p class="m">${row.dataset.state === 'running' ? 'It is being run…' : 'It waits for the run to get to it.'}</p>`;
    return;
  }
  await servedKnown;
  const health = served();
  if (!health) cell.innerHTML = untoldHtml(row, commandHtml(ref, whyNotServed(location.protocol)));
  else if (health.protected) cell.innerHTML = untoldHtml(row, commandHtml(ref, whyNoRunHere(servedHost())));
  else {
    if (!cell.innerHTML) cell.innerHTML = '<p class="m">Asking the server what it keeps of this case…</p>';
    const answer = await serverFetch(`api/ran?case=${encodeURIComponent(ref)}`, {}, WAITS.review);
    // The row may have been closed, or run again, while the server was asked.
    if (row.nextElementSibling !== more || row.dataset.state) return;
    if (answer && answer.status === 200 && isRecord(answer.data)) cell.innerHTML = toldHtml(ref, answer.data);
    else if (answer && answer.status === 200) cell.innerHTML = untoldHtml(row, '<p class="m">The server keeps no log of this case: it did not run it since it started. Its ▶ runs it.</p>');
    else cell.innerHTML = untoldHtml(row, `<p class="err">${esc(answer ? (answer.data && answer.data.refused) || `The server answered ${answer.status}.` : 'No answer from the server: it may have stopped.')}</p>`);
  }
}

/** Opens a case on what its run told, or closes it. */
function toggleTold(box, row) {
  const open = !row.classList.contains('open');
  setOpen(row, open);
  if (open) {
    const more = document.createElement('tr');
    more.className = 'rn-more';
    more.innerHTML = `<td colspan="${row.cells.length}"><div class="rn-detail"></div></td>`;
    row.after(more);
    fillTold(row);
  } else row.nextElementSibling.remove();
  showRunner(box);
}

/** A case that is open tells again what the server keeps of it: it was run, or a run got to it. */
function retell(row) {
  if (row.classList.contains('open')) fillTold(row);
}

/** What a run tells is put on the rows of the cases it names, and on the rows that hold them. */
function tellRows(message) {
  const touched = new Set();
  const each = (ref, change) => {
    for (const row of caseRows(ref)) {
      change(row);
      const box = row.closest('.runner');
      if (!box.dataset.filled) continue;
      paintCase(row);
      retell(row);
      touched.add(box);
    }
  };
  if (message.is === 'started') for (const ref of runsQueued(message)) each(ref, (row) => (row.dataset.state = 'queued'));
  else if (message.is === 'running') each(String(message.ref), (row) => (row.dataset.state = 'running'));
  else if (message.is === 'ran') {
    const result = ['passed', 'failed'].includes(message.result) ? message.result : 'error';
    each(String(message.ref), (row) => {
      delete row.dataset.state;
      row.dataset.result = result;
      row.dataset.ms = String(Math.round((Number(message.seconds) || 0) * 1000));
      row.dataset.failed = JSON.stringify(Array.isArray(message.failed) ? message.failed : []);
    });
  }
  for (const box of touched) {
    for (const row of $$('tr.rn-module, tr.rn-op', box)) paintGroup(box, row);
    // A case that failed is seen at once: what holds it is opened.
    if (message.is === 'ran' && message.result !== 'passed') for (const row of holding(box, String(message.ref))) setOpen(row, true);
    paintWhole(box);
    showRunner(box);
  }
}

/** The cases a run did not get to are as they were before it: what the last run decided of them still stands. */
function settleRows() {
  for (const row of $$('tr.rn-case[data-state]')) delete row.dataset.state;
  for (const box of runnersReady()) {
    paintRunner(box);
    for (const row of $$('tr.rn-case.open', box)) fillTold(row);
    showRunner(box);
  }
}

/** A run is under way, or none is: while one is, nothing else is run, and it can be stopped. */
function setRunning(on) {
  running = on;
  for (const button of $$('.runner .rn-go, .runner [data-go]')) button.disabled = on;
  for (const button of $$('.runner [data-stop]')) button.hidden = !on;
}

/** What the bar says once a run ended: its result, its time, and whether it is kept. */
function endedHtml(told) {
  const { ended } = told;
  const verdict = runsVerdict(told);
  let kept = '<span class="m">Nothing keeps this run: serve the explorer with <span class="mono">--report=</span>, and its pages tell the last one.</span>';
  if (ended.report) kept = '<span>It is in the report of the explorer now.</span><button type="button" class="tb sm" data-show>Show it on every page</button>';
  else if (ended.unwritten) kept = `<span class="err">${esc(ended.unwritten)}</span>`;
  else if (ended.stopped) kept = `<span class="m">Stopped: ${told.done} of ${told.total} were run.</span>`;
  return `<span class="res ${verdict.cls}">${verdict.glyph} ${esc(verdict.words)}</span><span class="m">${esc(secondsText(ended.seconds))} · ${esc(told.mode)} mode</span>${kept}`;
}

/** What the bar says of a run that did not get to its end: it was stopped from the page, or its server stopped telling. */
const cutHtml = (told, why) => `<span class="${why ? 'err' : 'm'}">${esc(why || 'Stopped.')} ${told.done} of ${told.total} were run.</span>`;

/** The Tests page says when the cases were last run, once a run from the page ended: what it said before was of the report it was written from. */
function sayLastRun(told) {
  const lead = $('#tests > .lead');
  if (lead && told.ended && !told.ended.stopped) lead.textContent = `Run ${new Date().toLocaleString('en-GB')}${told.mode === 'fast' ? ', the fast run' : ''}.`;
}

/**
 * Asks the server to run what a row names, or every case of the table when none is named, and
 * puts each thing it says on the rows as it comes. Whatever comes, or nothing, the run is over at
 * the end: another may start.
 */
async function sendRuns(box, ref) {
  const health = served();
  const mode = $('[data-mode]', box) ? $('[data-mode]', box).value : health.mode;
  const [prog, out] = [$('.prog', box), $('.outcome', box)];
  const stopping = new AbortController();
  let told = runsStart();
  stopsRun = () => stopping.abort();
  setRunning(true);
  prog.textContent = 'Starting…';
  out.innerHTML = '';
  try {
    const response = await fetch('api/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...runsScope(ref), mode: modeOfRun(health, mode) }), signal: stopping.signal });
    if (!(response.headers.get('content-type') || '').includes('ndjson')) {
      const refusal = await response.json().catch(() => null);
      out.innerHTML = `<span class="err">${esc((refusal && refusal.refused) || `The server answered ${response.status}.`)}</span>`;
      return;
    }
    const tell = (message) => {
      told = runsTold(told, message);
      if (isRecord(message)) tellRows(message);
      prog.textContent = told.ended || told.broken ? '' : runsWords(told);
    };
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let kept = '';
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      const lines = runsLines(kept, read.value);
      kept = lines.kept;
      for (const message of lines.messages) tell(message);
    }
    // What ends without a line to end it is still a message: the last word of a server that failed.
    for (const message of runsLines(kept, '\n').messages) tell(message);
    out.innerHTML = told.ended ? endedHtml(told) : cutHtml(told, told.broken || 'The server stopped telling the run.');
    sayLastRun(told);
  } catch {
    out.innerHTML = cutHtml(told, stopping.signal.aborted ? '' : 'No answer from the server: it may have stopped.');
  } finally {
    prog.textContent = '';
    stopsRun = null;
    setRunning(false);
    settleRows();
  }
}

/** What a ▶ does: refuses while a run is under way, asks again for a database on another machine, runs. */
function goRuns(box, ref, button) {
  const health = served();
  const problem = $('.rn-bar .err', box);
  if (!health || health.protected) return;
  problem.textContent = '';
  if (running) problem.textContent = 'A run is under way: wait for it.';
  else if (onOtherMachine(health.target) && box.dataset.armed !== ref) {
    box.dataset.armed = ref;
    problem.textContent = `A run replaces what the database of ${servedHost()} holds, which is on another machine: ask again to run anyway.`;
    button.focus();
  } else {
    delete box.dataset.armed;
    sendRuns(box, ref);
  }
}

/** What folds the table and narrows it to the failures: on every runner, served or not. */
const VIEW = '<label class="rn-only"><input type="checkbox" data-bad> Failures only</label><button type="button" class="tb sm" data-unfold>Expand all</button><button type="button" class="tb sm" data-fold>Collapse all</button>';

/** The bar of a runner whose page cannot run: why, and the command of a terminal, with its button to copy. */
function barWithCommand(box, why) {
  const { runner, run } = runMeta();
  return `<div class="line"><span>${esc(why)}</span><span class="sp"></span>${VIEW}</div><div class="line"><pre class="cmd">${esc(runsCommand(box.dataset.module || '', runner, run && run.mode))}</pre><button type="button" class="tb sm" data-copy-run>Copy</button></div>`;
}

/** The bar of a runner whose page is served: the mode, what runs every case and what stops it, how all the cases stand, and what a run does to the database. */
function barThatRuns(box, health) {
  return `<div class="line">${modeHtml(health)}<button type="button" class="tb primary" data-go>${box.dataset.module ? 'Run this module' : 'Run every case'}</button><button type="button" class="tb" data-stop hidden>Stop</button><span class="rn-whole"></span><span class="prog" aria-live="polite"></span><span class="sp"></span>${VIEW}</div>
    <p class="m s">Each case starts from its Background, whose seed replaces what the database of <b class="mono">${esc(servedHost())}</b> holds. A ▶ runs the cases of its row alone.</p>
    <p class="err s" role="alert"></p>
    <div class="line outcome" aria-live="polite"></div>`;
}

/** The bar of a runner, once it is known whether the page is served; and the ▶ of its rows, when it is. */
async function fillBar(box) {
  const bar = $('.rn-bar', box);
  bar.innerHTML = `<div class="line"><span class="m">Asking whether this page is served by the explorer…</span><span class="sp"></span>${VIEW}</div>`;
  await servedKnown;
  const health = served();
  const only = box.classList.contains('only-bad');
  if (!health) bar.innerHTML = barWithCommand(box, whyNotServed(location.protocol));
  else bar.innerHTML = health.protected ? barWithCommand(box, whyNoRunHere(servedHost())) : barThatRuns(box, health);
  $('[data-bad]', bar).checked = only;
  box.classList.toggle('runs', Boolean(health) && !health.protected);
  paintWhole(box);
  setRunning(running);
}

/** A cell for what runs a row: its ▶, named after what it runs. A row that holds no case has nothing to run, and no ▶. */
function runCell(box, row) {
  if (!row.matches('.rn-case') && !casesUnder(box, row).length) return '<td class="rn-run"></td>';
  const what = row.matches('.rn-module') ? 'this module' : row.matches('.rn-op') ? 'this operation' : 'this case';
  return `<td class="rn-run"><button type="button" class="rn-go" title="Run ${what}" aria-label="Run ${what}: ${esc(txt($('.rn-what', row)))}">${PLAY}</button></td>`;
}

/** A runner made ready, once: its rows fold and open, say how they stand, and end with what runs them. */
function fillRunner(box) {
  box.dataset.filled = '1';
  for (const more of $$('tr.rn-more', box)) more.remove();
  // The name of a case opens it here, as the rest of its row does: the way to the case itself is in what opens.
  for (const named of $$('tr.rn-case .rn-what > a', box)) named.replaceWith(...named.childNodes);
  $('thead tr', box).insertAdjacentHTML('beforeend', '<th class="rn-run">Run</th>');
  for (const row of $$('tbody > tr', box)) {
    const group = !row.matches('.rn-case');
    $('.rn-name', row).insertAdjacentHTML('afterbegin', `<button type="button" class="rn-tw" aria-expanded="false" aria-label="${group ? 'Its cases' : 'What its run told'}: ${esc(txt($('.rn-what', row)))}">${CHEVRON}</button>`);
    row.insertAdjacentHTML('beforeend', runCell(box, row));
  }
  $('tbody', box).insertAdjacentHTML('beforeend', '<tr class="rn-none" hidden><td colspan="4" class="m">No case failed.</td></tr>');
  paintRunner(box);
  // A module shows its operations; an operation is folded, unless a case of it failed.
  for (const row of $$('tr.rn-module', box)) setOpen(row, true);
  for (const row of $$('tr.rn-op', box)) setOpen(row, row.classList.contains('bad'));
  showRunner(box);
  fillBar(box);
}

/** The runner of a page of tests, made ready the first time the page is shown. */
function addRunner(page) {
  for (const box of $$('.runner', page)) if (!box.dataset.filled) fillRunner(box);
}

document.addEventListener('click', (event) => {
  const box = event.target.closest('.runner');
  if (!box) return;
  const row = event.target.closest('tr.rn-module, tr.rn-op, tr.rn-case');
  const button = event.target.closest('button');
  if (button && button.matches('.rn-go')) goRuns(box, row.dataset.ref, button);
  else if (button && button.matches('[data-go]')) goRuns(box, box.dataset.scope || '', button);
  else if (button && button.matches('[data-stop]')) stopsRun && stopsRun();
  else if (button && button.matches('[data-show]')) location.reload();
  else if (button && button.matches('[data-copy-run]')) copy($('pre.cmd', button.closest('.rn-bar, .rn-detail')).textContent, 'Command copied');
  else if (button && button.matches('[data-unfold], [data-fold]')) {
    for (const one of $$('tr.rn-module, tr.rn-op', box)) setOpen(one, button.matches('[data-unfold]'));
    showRunner(box);
  } else if (row && (!button || button.matches('.rn-tw')) && !event.target.closest('a, input, select, label')) {
    if (row.matches('.rn-case')) toggleTold(box, row);
    else {
      setOpen(row, !row.classList.contains('open'));
      showRunner(box);
    }
  }
});

document.addEventListener('change', (event) => {
  const box = event.target.closest('.runner');
  if (!box || !event.target.matches('[data-bad]')) return;
  box.classList.toggle('only-bad', event.target.checked);
  showRunner(box);
});
