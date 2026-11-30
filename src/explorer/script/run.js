// Running one case: a ▶ at the end of each row that is about a case (the examples and
// counterexamples of an operation's page, the rows of the tests), which opens a panel under it.
// Not served, the panel says the command that runs the case in a terminal, to copy. Served, it
// says which Background the run starts from, and what that does to the database, then runs the
// case on the server and tells the result, the answer, what did not hold and the whole log.
// What is decided (the command, the words) is in running.js.

/** The `#meta` of the document, read when it is asked for. */
const runMeta = () => JSON.parse($('#meta').textContent);

/** Whether a run is under way: the server runs one at a time, and so does the page. */
let running = false;

/** The ▶ of a row that is about a case, between ƒ and ✎ by the order of the parts. */
ROW_TOOLS.push((row, about) => (about && about.startsWith('case-') ? '<button type="button" class="rb run" title="Run this case" aria-label="Run this case" aria-expanded="false">▶</button>' : ''));

/** The row that holds the run panel of a case's row, among those that belong to it. */
const runRowOf = (row) => {
  for (let next = row.nextElementSibling; next && next.matches(SECONDARY); next = next.nextElementSibling) if (next.classList.contains('run-row')) return next;
  return null;
};

/** A row for the panel, after the formaldef of the row and before its note. */
function addRunRow(row) {
  const runRow = document.createElement('tr');
  const cell = document.createElement('td');
  runRow.className = 'run-row';
  cell.colSpan = row.cells.length;
  cell.innerHTML = '<div class="runbox"></div>';
  runRow.append(cell);
  let after = row;
  while (after.nextElementSibling && after.nextElementSibling.matches(SECONDARY) && !after.nextElementSibling.matches('.note-row')) after = after.nextElementSibling;
  after.after(runRow);
  return runRow;
}

/** What the panel says when nothing can be run from the page: why, and the command, with its button to copy. */
function commandHtml(ref, why) {
  const entry = byAnchor.get(ref);
  const { runner, run } = runMeta();
  if (!entry) return '<p class="err">This case is not in the index of the document: nothing says how to run it.</p>';
  return `<p>${esc(why)}</p><pre class="cmd">${esc(runCommand(entry, runner, run && run.mode))}</pre><div class="line"><button type="button" class="tb sm" data-copy-run>Copy</button></div>`;
}

/** Whether the system the suite runs against is on another machine, or cannot be told. */
const onOtherMachine = (target) => {
  try {
    return !isLocal(new URL(target).hostname);
  } catch {
    return true;
  }
};

/** The Background the case starts from, as its own row says it. */
const backgroundOf = (ref) => {
  const row = document.getElementById(ref);
  try {
    return JSON.parse(row.dataset.request).background || '';
  } catch {
    return '';
  }
};

/** The mode of a run: said when the server has one, chosen when it has two. */
const modeHtml = (health) =>
  health.modes && health.modes.length > 1
    ? `<label>Mode <select data-mode>${health.modes.map((mode) => `<option${mode === health.mode ? ' selected' : ''}>${esc(mode)}</option>`).join('')}</select></label>`
    : `<span>It runs in the <b>${esc(health.mode)}</b> mode.</span>`;

/** What the panel says before a run: where it starts from, what it does to the database, the mode, and the button that runs it. */
function beforeHtml(ref, health) {
  const background = backgroundOf(ref);
  const from = background ? `the Background <b class="mono">${esc(background)}</b>` : 'its Background';
  return `<p>It starts from ${from}: its seed replaces what the database of <b class="mono">${esc(servedHost())}</b> holds.</p>
    <div class="line">${modeHtml(health)}<button type="button" class="tb primary" data-go>Run this case</button><span class="err s" role="alert"></span></div>
    <div class="outcome" aria-live="polite"></div>`;
}

/** A line for what did not hold: the clause it names, as a link to it, and what it says. */
function failedLine(one) {
  const entry = one.ref && byAnchor.get(one.ref);
  const label = entry ? `${entry.ctx} · ${entry.w}` : one.ref;
  return `<li>${one.ref ? `<a href="#${esc(one.ref)}">${esc(label)}</a>: ` : ''}${esc(one.says)}</li>`;
}

/** What the system answered to the case: its status, and its body as text. */
function systemSaid(answer) {
  if (!answer) return '<p class="m">The system gave no answer.</p>';
  const body = bodyText(answer.body);
  return `<p><span class="status">${esc(answer.status)}</span></p>${body ? `<pre class="out">${esc(body)}</pre>` : '<p class="m">No body.</p>'}`;
}

/** What a run answered, in words: its result and time, the mode, the answer of the system, what did not hold, the log. */
function ranHtml(done) {
  const verdict = verdictOf(done.result);
  const failed = (done.failed || []).length ? `<ul>${done.failed.map(failedLine).join('')}</ul>` : '';
  const log = (done.log || []).join('\n');
  return `<p><span class="res ${verdict.cls}">${verdict.glyph} ${verdict.word}</span> <span class="m">${esc(secondsText(done.seconds))} · ${esc(done.mode)} mode</span></p>${systemSaid(done.answer)}${failed}<details><summary>Full log</summary><pre>${esc(log)}</pre></details>`;
}

/** What the page says of what the server answered to a run: a refusal's sentence, no answer at all, or the run. */
function answeredHtml(answer) {
  if (!answer) return '<p class="err">No answer from the server: it may have stopped.</p>';
  if (answer.status !== 200 || !answer.data) return `<p class="err">${esc((answer.data && answer.data.refused) || `The server answered ${answer.status}.`)}</p>`;
  return ranHtml(answer.data);
}

/** Sends the case to the server, and tells what comes back. Whatever comes back, or nothing, the run is over: another may start. */
async function sendRun(box, ref, health) {
  const mode = $('[data-mode]', box) ? $('[data-mode]', box).value : health.mode;
  const out = $('.outcome', box);
  const button = $('[data-go]', box);
  running = true;
  button.disabled = true;
  out.innerHTML = '<p class="m">Running…</p>';
  try {
    const answer = await serverFetch('api/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ case: ref, mode: modeOfRun(health, mode) }) }, WAITS.run);
    out.innerHTML = answeredHtml(answer);
    // The table of the tests says it too: the case has a row there, which tells its last run.
    if (answer && answer.status === 200 && isRecord(answer.data)) tellRows({ is: 'ran', ref, ...answer.data });
  } catch {
    out.innerHTML = '<p class="err">What the server answered is not the telling of a run.</p>';
  } finally {
    running = false;
    button.disabled = false;
  }
}

/** The button of a served panel: refuses while another run is under way, asks again for a database on another machine, runs. */
function goRun(box, ref, health) {
  const button = $('[data-go]', box);
  const problem = $('.err', box);
  problem.textContent = '';
  if (running) problem.textContent = 'A run is under way: wait for it.';
  else if (onOtherMachine(health.target) && !button.dataset.armed) {
    button.dataset.armed = '1';
    button.textContent = `It replaces what the database of ${servedHost()} holds: run anyway`;
  } else {
    delete button.dataset.armed;
    button.textContent = 'Run this case';
    sendRun(box, ref, health);
  }
}

/** Fills a panel once it is known whether the page is served, and says it is asking until then. */
async function fillRun(box, ref) {
  box.innerHTML = '<p class="m">Asking whether this page is served by the explorer…</p>';
  await servedKnown;
  const health = served();
  // A server whose database is somebody's refuses every run: the panel says so, rather than offer one to be refused.
  if (!health) box.innerHTML = commandHtml(ref, whyNotServed(location.protocol));
  else box.innerHTML = health.protected ? commandHtml(ref, whyNoRunHere(servedHost())) : beforeHtml(ref, health);
  const go = $('[data-go]', box);
  if (go) go.addEventListener('click', () => goRun(box, ref, health));
  const copying = $('[data-copy-run]', box);
  if (copying) copying.addEventListener('click', () => copy($('pre.cmd', box).textContent, 'Command copied'));
}

/** Opens the panel of a row, or closes it when it is open. */
function toggleRun(row) {
  const button = $('.rb.run', row);
  const open = runRowOf(row);
  if (open) open.remove();
  else fillRun($('.runbox', addRunRow(row)), aboutOf(row));
  button.setAttribute('aria-expanded', String(!open));
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button.rb.run');
  if (button) toggleRun(button.closest('tr'));
});
