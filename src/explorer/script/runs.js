// Running every case, of the suite or of one area: a panel at the top of the Tests page and of
// the tests page of each area. Not served, it says the command that does it in a terminal, to
// copy. Served, it says what a run does to the database, then asks the server, which tells each
// case as it is run: the panel says how far the run is, the case that is being run, and each
// case that failed as soon as it has, and it can be stopped. A run that ended is the report of
// the explorer, when it has one: the pages tell it once they are written again.
// What is decided (the command, what was told so far, the words) is in running.js.

/** A case, as a run of many names it: its operation and its sentence, leading to it. */
function runsCase(ref) {
  const entry = byAnchor.get(ref);
  return `<a href="#${esc(ref)}">${esc(entry ? `${entry.ctx} · ${entry.n}` : ref)}</a>`;
}

/** The cases that did not pass, each with what did not hold. */
const runsFailures = (told) =>
  told.failures.length ? `<ul class="failing">${told.failures.map((one) => `<li>${runsCase(one.ref)}${one.failed.length ? `<ul>${one.failed.map(failedLine).join('')}</ul>` : ''}</li>`).join('')}</ul>` : '';

/** What the panel says while cases are run: how far, how they went, the one that is being run, and those that failed. */
function runsDuring(told) {
  return `<progress max="${told.total || 1}" value="${told.done}" aria-label="Cases run"></progress>
    <div class="line"><span class="prog">${esc(runsWords(told))}</span><button type="button" class="tb sm" data-stop>Stop</button></div>
    <p class="m now">${told.now ? `Running ${runsCase(told.now)}…` : '&nbsp;'}</p>${runsFailures(told)}`;
}

/** What the panel says once a run ended: its result, its time, what failed, and whether it is kept. */
function runsEnded(told) {
  const { ended } = told;
  const verdict = runsVerdict(told);
  const stopped = ended.stopped ? `<p class="m">Stopped: ${told.done} of ${told.total} were run.</p>` : '';
  let kept = '<p class="m">Nothing keeps this run: serve the explorer with <span class="mono">--report=</span>, and its pages tell the last one.</p>';
  if (ended.report) kept = '<div class="line"><span>This run is the report of the explorer now.</span><button type="button" class="tb sm" data-show>Show it on every page</button></div>';
  else if (ended.unwritten) kept = `<p class="err">${esc(ended.unwritten)}</p>`;
  else if (ended.stopped) kept = '';
  return `<p><span class="res ${verdict.cls}">${verdict.glyph} ${esc(verdict.words)}</span> <span class="m">${esc(secondsText(ended.seconds))} · ${esc(told.mode)} mode</span></p>${stopped}${runsFailures(told)}${kept}`;
}

/** What the panel says of a run that did not get to its end: it was stopped from the page, or its server stopped telling. */
function runsCut(told, why) {
  return `<p class="${why ? 'err' : 'm'}">${esc(why || 'Stopped.')} ${told.done} of ${told.total} were run.</p>${runsFailures(told)}`;
}

/** Asks the server to run the cases, and tells each thing it says as it comes. Whatever comes, or nothing, the run is over at the end: another may start. */
async function sendRuns(box, health) {
  const mode = $('[data-mode]', box) ? $('[data-mode]', box).value : health.mode;
  const out = $('.outcome', box);
  const button = $('[data-go]', box);
  const stopping = new AbortController();
  let told = runsStart();
  running = true;
  button.disabled = true;
  out.innerHTML = '<p class="m">Starting…</p>';
  out.onclick = (event) => {
    if (event.target.closest('[data-stop]')) stopping.abort();
    if (event.target.closest('[data-show]')) location.reload();
  };
  try {
    const response = await fetch('/api/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...(box.dataset.runs ? { area: box.dataset.runs } : {}), mode: modeOfRun(health, mode) }), signal: stopping.signal });
    if (!(response.headers.get('content-type') || '').includes('ndjson')) {
      const refusal = await response.json().catch(() => null);
      out.innerHTML = `<p class="err">${esc((refusal && refusal.refused) || `The server answered ${response.status}.`)}</p>`;
      return;
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let kept = '';
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      const lines = runsLines(kept, read.value);
      kept = lines.kept;
      for (const message of [...lines.messages]) told = runsTold(told, message);
      if (!told.ended && !told.broken) out.innerHTML = runsDuring(told);
    }
    // What ends without a line to end it is still a message: the last word of a server that failed.
    for (const message of runsLines(kept, '\n').messages) told = runsTold(told, message);
    out.innerHTML = told.ended ? runsEnded(told) : runsCut(told, told.broken || 'The server stopped telling the run.');
  } catch {
    out.innerHTML = runsCut(told, stopping.signal.aborted ? '' : 'No answer from the server: it may have stopped.');
  } finally {
    running = false;
    button.disabled = false;
  }
}

/** What the panel says when nothing can be run from the page: why, and the command, with its button to copy. */
function runsCommandHtml(box, why) {
  const { runner, run } = runMeta();
  return `<p>${esc(why)}</p><pre class="cmd">${esc(runsCommand(box.dataset.area || '', runner, run && run.mode))}</pre><div class="line"><button type="button" class="tb sm" data-copy-run>Copy</button></div>`;
}

/** What the panel says before a run: what it runs, what that does to the database, the mode, and the button that runs. */
function runsBefore(box, health) {
  const what = box.dataset.area ? 'Every case of this area' : 'Every case of the suite';
  return `<p>${what} is run, one after the other. Each starts from its Background, whose seed replaces what the database of <b class="mono">${esc(servedHost())}</b> holds.</p>
    <div class="line">${modeHtml(health)}<button type="button" class="tb primary" data-go>${box.dataset.area ? 'Run this area' : 'Run every case'}</button><span class="err s" role="alert"></span></div>
    <div class="outcome" aria-live="polite"></div>`;
}

/** The button of a served panel: refuses while another run is under way, asks again for a database on another machine, runs. */
function goRuns(box, health) {
  const button = $('[data-go]', box);
  const problem = $('.err', box);
  const label = box.dataset.area ? 'Run this area' : 'Run every case';
  problem.textContent = '';
  if (running) problem.textContent = 'A run is under way: wait for it.';
  else if (onOtherMachine(health.target) && !button.dataset.armed) {
    button.dataset.armed = '1';
    button.textContent = `It replaces what the database of ${servedHost()} holds: run anyway`;
  } else {
    delete button.dataset.armed;
    button.textContent = label;
    sendRuns(box, health);
  }
}

/** Fills the panel of a page once it is known whether the page is served: once, for as long as the page is there. */
async function fillRuns(box) {
  box.dataset.filled = '1';
  box.classList.add('runbox');
  box.innerHTML = '<p class="m">Asking whether this page is served by the explorer…</p>';
  await servedKnown;
  const health = served();
  if (!health) box.innerHTML = runsCommandHtml(box, whyNotServed(location.protocol));
  else box.innerHTML = health.protected ? runsCommandHtml(box, whyNoRunHere(servedHost())) : runsBefore(box, health);
  const go = $('[data-go]', box);
  if (go) go.addEventListener('click', () => goRuns(box, health));
  const copying = $('[data-copy-run]', box);
  if (copying) copying.addEventListener('click', () => copy($('pre.cmd', box).textContent, 'Command copied'));
}

/** The panel of a page of tests, filled the first time the page is shown. */
function addRuns(page) {
  for (const box of $$('.runs[data-runs]', page)) if (!box.dataset.filled) fillRuns(box);
}
