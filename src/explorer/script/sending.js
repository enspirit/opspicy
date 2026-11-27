// How a call leaves the page, and what it says of where it goes. Two ways: straight to the target
// of the Connection, with what the Connection carries; or, when the page is served and the
// Connection names no target, through the server, which signs in as an actor of the suite and
// calls the system it runs against. The page sends that server nothing of the Connection.

/** Whether calls go through the server of the page: it is served, and the Connection names no target. */
const throughServer = () => Boolean(served()) && !connection().target;

/** The target calls go to, the Connection's or else the server's. */
const callTarget = () => connection().target || (served() ? served().target : '');

/** What the panel of a call says of where it goes. */
function connectionLine(call) {
  const { target, token, headers, withheld } = connection();
  const carried = [token && 'your token', Object.keys(headers).length && `${Object.keys(headers).length} header${Object.keys(headers).length > 1 ? 's' : ''}`].filter(Boolean).join(' and ');
  const nothing = `with nothing to say who calls${withheld ? ': the token and the headers were saved for another target, and are not sent to this one' : ''}`;
  let where = target ? `Calls go to <b class="mono">${esc(target)}</b>, ${carried ? `with ${carried}` : nothing}.` : 'No target yet: say where calls go.';
  if (throughServer()) where = `Calls go through this server to <b class="mono">${esc(served().target)}</b>${call.actors.length ? ', signed in as the actor chosen' : ''}.`;
  return `${where} <button type="button" class="tb sm" data-conf>Connection</button>`;
}

/** The choice of who calls, when calls go through the server: the actors of the suite who may perform the operation, or a word that none may. */
function actorHtml(call) {
  if (!throughServer()) return '';
  if (!call.actors.length) return '<span class="m s">Nobody of the world may perform it: it is sent without an actor.</span>';
  return `<select aria-label="Call as" data-actor>${call.actors.map((name) => `<option value="${esc(name)}">as ${esc(name)}</option>`).join('')}</select>`;
}

/** An answer: its status, its time, and its body as it came, indented when it is JSON. */
function answerHtml(status, label, text) {
  return `<p><span class="status">${esc(status)}</span> <span class="m">${esc(label)}</span></p><pre class="out">${text ? esc(bodyText(text)) : '<span class="m">No body.</span>'}</pre>`;
}

/** Sends a call from the page, straight to the target, and shows what is answered: its status, its time and its body. */
async function sendCall(request, result) {
  const { target, token, headers } = connection();
  const url = `${target}${request.path}`;
  const sent = { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers, ...(hasBody(request) ? { 'Content-Type': 'application/json' } : {}) };
  const started = performance.now();
  result.innerHTML = '<p class="m">Calling…</p>';
  try {
    const response = await fetch(url, { method: request.method, headers: sent, body: hasBody(request) ? JSON.stringify(request.body) : undefined });
    result.innerHTML = answerHtml(response.status, `${response.statusText} · ${Math.round(performance.now() - started)} ms`, await response.text());
  } catch {
    result.innerHTML = `<p class="err">No answer from <span class="mono">${esc(url)}</span>. The server may be down, or may refuse calls from this page. The command to copy still works.</p>`;
  }
}

/** What the server of the page answered to a call: the answer of the system, or the sentence that says why not. */
function servedAnswerHtml(answer) {
  if (!answer) return '<p class="err">No answer from the server: it may have stopped.</p>';
  if (answer.status !== 200 || !answer.data) return `<p class="err">${esc((answer.data && answer.data.refused) || `The server answered ${answer.status}.`)}</p>`;
  const { status, seconds, body, actor } = answer.data;
  const who = actor ? ` · as ${actor}` : '';
  return answerHtml(status, `${secondsText(seconds)}${who}`, body);
}

/** Sends a call through the server of the page: the operation, its input, and the actor chosen, and nothing of the Connection. */
async function sendThrough(panel, input, result) {
  const actor = $('[data-actor]', panel.body);
  const body = { operation: panel.page, input: input === null || input === undefined ? {} : input, ...(actor ? { actor: actor.value } : {}) };
  result.innerHTML = '<p class="m">Calling…</p>';
  result.innerHTML = servedAnswerHtml(await serverFetch('/api/call', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, WAITS.call));
}
