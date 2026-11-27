// "Call it yourself": on the page of an operation, a fold, closed, built the first time it opens.
// A form for the input, made by elo-form from the type of the input, beside the same input as
// JSON, each following the other; a case to start from; the call sent to the target of the
// connection, and the same call as a command to copy. What a call is made of is calling.js.

const CALLS = JSON.parse($('#calls').textContent);

let eloFormKit = null;
/** elo-form, read the first time a form is asked for: the page holds it as a text, and most readers never call anything. */
function formKit() {
  if (!eloFormKit) eloFormKit = new Function(`${$('#elo-form').textContent}\nreturn EloForm;`)();
  return eloFormKit;
}

/** The fold of an operation's page, added once, after what the page says of its input and its output. */
function addCall(page) {
  if (!CALLS[page.id] || $(':scope > details.try', page)) return;
  const fold = document.createElement('details');
  fold.className = 'fold try';
  fold.innerHTML = '<summary class="fold-title">Call it yourself</summary><div class="body"></div>';
  $(':scope > details.fold', page).after(fold);
  fold.addEventListener('toggle', () => {
    if (!fold.open || fold.dataset.built) return;
    fold.dataset.built = '1';
    buildCall(page, $('.body', fold));
  });
}

/** The cases of a page that send data: one whose input is an expression is known only to a run. */
const casesOf = (page) =>
  $$('tr.citizen[data-request]', page)
    .map((row) => ({ name: (byAnchor.get(row.id) || { n: row.id }).n, request: JSON.parse(row.dataset.request) }))
    .filter((one) => 'input' in one.request);

function callHtml(call, cases) {
  const from = cases.length ? `<select aria-label="Start from a case"><option value="">Start from a case…</option>${cases.map((one, at) => `<option value="${at}">${esc(one.name)}</option>`).join('')}</select>` : '';
  return `<p class="conf"></p>
    <div class="grid"><div class="fields"></div><label class="json">The input, as JSON<textarea spellcheck="false">{}</textarea></label></div>
    <div class="bar">${from}<button type="button" class="tb primary" data-send>Send ${esc(call.method)}</button><button type="button" class="tb" data-curl>Copy as curl</button><span class="err s" role="alert"></span></div>
    <div class="result" aria-live="polite"></div>`;
}

/** The form of an input, by elo-form; none for an operation that is given nothing, or for a type it cannot show. */
function formOf(call, fields, onChange) {
  if (!call.input) {
    fields.innerHTML = '<p class="m s">It is given nothing.</p>';
    return null;
  }
  try {
    const form = formKit().eloForm(call.input.source, { type: call.input.type, onChange });
    fields.append(form.element);
    return form;
  } catch {
    fields.innerHTML = '<p class="m s">This input cannot be shown as a form: write it as JSON.</p>';
    return null;
  }
}

/** What the panel of a call says of the connection. */
function connectionLine() {
  const { target, token, headers } = connection();
  const carried = [token && 'your token', Object.keys(headers).length && `${Object.keys(headers).length} header${Object.keys(headers).length > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
  const where = target ? `Calls go to <b class="mono">${esc(target)}</b>, ${carried ? `with ${carried}` : 'with nothing to say who calls'}.` : 'No target yet: say where calls go.';
  return `${where} <button type="button" class="tb sm" data-conf>Connection</button>`;
}

function answerHtml(response, text, ms) {
  let shown = text;
  try {
    shown = JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    /* not JSON: shown as it came */
  }
  return `<p><span class="status">${response.status}</span> <span class="m">${esc(response.statusText)} · ${ms} ms</span></p><pre class="out">${shown ? esc(shown) : '<span class="m">No body.</span>'}</pre>`;
}

/** Sends a call from the page, and shows what is answered: its status, its time and its body. */
async function sendCall(request, result) {
  const { target, token, headers } = connection();
  const url = `${target}${request.path}`;
  const sent = { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers, ...(request.body ? { 'Content-Type': 'application/json' } : {}) };
  const started = performance.now();
  result.innerHTML = '<p class="m">Calling…</p>';
  try {
    const response = await fetch(url, { method: request.method, headers: sent, body: request.body ? JSON.stringify(request.body) : undefined });
    result.innerHTML = answerHtml(response, await response.text(), Math.round(performance.now() - started));
  } catch {
    result.innerHTML = `<p class="err">No answer from <span class="mono">${esc(url)}</span>. The server may be down, or may refuse calls from this page. The command to copy still works.</p>`;
  }
}

/** What the JSON side says, as `{ value }`; nothing when it does not parse. */
function saidAsJson(panel) {
  try {
    return { value: JSON.parse(panel.json.value || 'null') };
  } catch {
    return null;
  }
}

/** Whatever was about to be sent is not any more: the input, or where it goes, changed. */
function disarm(panel) {
  panel.armed = false;
  panel.button.textContent = `Send ${panel.call.method}`;
  panel.problem.textContent = '';
}

/** The form changed: the JSON follows it, unless it already says the same. A form with a secret in it hides the JSON for good. */
function followForm(panel, form) {
  const raw = form.getRaw();
  const now = saidAsJson(panel);
  if (!now || JSON.stringify(now.value) !== JSON.stringify(raw)) panel.json.value = JSON.stringify(raw === null ? {} : raw, null, 2);
  if ($('input[type=password]', form.element)) panel.side.hidden = true;
  disarm(panel);
}

/** The JSON changed: the form follows it, when it parses. */
function followJson(panel) {
  disarm(panel);
  const now = saidAsJson(panel);
  if (!now) panel.problem.textContent = 'The JSON does not parse.';
  else if (panel.form) panel.form.setValue(now.value);
}

/** The input as it is now, as `{ value }`: what the form holds when the JSON is not shown, what the JSON says otherwise; nothing when it does not parse. */
function inputOf(panel) {
  if (!panel.call.input) return { value: null };
  if (panel.side.hidden && panel.form) return { value: panel.form.getRaw() };
  const now = saidAsJson(panel);
  if (!now) panel.problem.textContent = 'The JSON does not parse: nothing is sent.';
  return now;
}

/** Fills the form and the JSON with what a case sends. */
function startFrom(panel, kase) {
  panel.json.value = JSON.stringify(kase.request.input, null, 2);
  if (panel.form) panel.form.setValue(kase.request.input);
  disarm(panel);
}

function copyCurl(panel) {
  const now = inputOf(panel);
  if (!now) return;
  const { target, token, headers } = connection();
  copy(curlOf(panel.call, now.value, { target, token: Boolean(token), headers: Object.keys(headers) }), 'Copied, with a variable in place of what is secret');
}

/** Sends the call, unless something keeps it: a part of the route not given, no target, or data changed on another machine, which is asked twice. */
function trySend(panel) {
  const now = inputOf(panel);
  if (!now) return;
  const request = requestOf(panel.call, now.value);
  const { target } = connection();
  if (request.missing.length) panel.problem.textContent = `The route takes ${request.missing.join(', ')} from the input: give it.`;
  else if (!target) panel.problem.textContent = 'Say where calls go first: Connection.';
  else if (!hostOf(target)) panel.problem.textContent = 'The target is not an address.';
  else if (panel.call.method !== 'GET' && !isLocal(new URL(target).hostname) && !panel.armed) {
    panel.armed = true;
    panel.button.textContent = `It changes data on ${hostOf(target)}: send anyway`;
  } else {
    disarm(panel);
    sendCall(request, $('.result', panel.body));
  }
}

/** The panel of a call, built in the fold of an operation's page. */
function buildCall(page, body) {
  const call = CALLS[page.id];
  const cases = casesOf(page);
  body.innerHTML = callHtml(call, cases);
  const panel = { call, body, side: $('.json', body), json: $('.json textarea', body), problem: $('.err', body), button: $('[data-send]', body), armed: false, form: null };
  panel.form = formOf(call, $('.fields', body), (form) => followForm(panel, form));
  panel.side.hidden = !call.input;
  if (panel.form) followForm(panel, panel.form);
  const say = () => {
    $('.conf', body).innerHTML = connectionLine();
    disarm(panel);
  };
  say();
  document.addEventListener('opspicy:connection', say);
  panel.json.addEventListener('input', () => followJson(panel));
  body.addEventListener('change', (event) => {
    if (event.target.matches('.bar select') && event.target.value !== '') startFrom(panel, cases[event.target.value]);
  });
  $('[data-curl]', body).addEventListener('click', () => copyCurl(panel));
  panel.button.addEventListener('click', () => trySend(panel));
}
