// How a call is made of an input: the parts of the route it fills, what is left to send, and
// what keeps it from going. Pure: nothing of the page is read, so the same text is held by a
// table of cases outside a browser, where it is also checked to address a call as the runner
// does (notation.ts). The same call as a command to copy is copying.js.

/** A host that is this machine: a call that changes data anywhere else asks twice. */
const isLocal = (host) => /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(host) || host.endsWith('.localhost');

/** What a part of a route cannot be: the address would then lead elsewhere, since nothing encodes a dot (`/api/nothing/../boards` is `/api/boards`). */
const LEADS_ELSEWHERE = ['.', '..'];

/**
 * The path with its parts filled from the input, and what is left of the input. A part is one
 * the input itself gives, by its own name (`Object.hasOwn`): one it does not give is `missing`,
 * one it gives as `.` or `..` is `refused`, and both stay as written. An input that is no record
 * (a list, a text, a number) fills no part, and is left whole.
 */
function addressedBy(path, input) {
  const given = isRecord(input) ? { ...input } : {};
  const missing = [];
  const refused = [];
  const filled = path.replace(/:(\w+)/g, (all, name) => {
    const part = Object.hasOwn(given, name) ? given[name] : null;
    const told = part === undefined || part === null ? missing : LEADS_ELSEWHERE.includes(String(part)) ? refused : null;
    if (told) return told.push(name) && all;
    delete given[name];
    return encodeURIComponent(String(part));
  });
  const rest = input === null || input === undefined ? null : isRecord(input) ? given : input;
  return { path: filled, rest, missing, refused };
}

/** What is left of the input as a query, for a route that is only read: a name and a value each. What is no record has none, and says nothing there. */
function queryOf(rest) {
  const pairs = Object.entries(isRecord(rest) ? rest : {}).filter(([, value]) => value !== undefined && value !== null);
  return pairs.length ? `?${pairs.map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`).join('&')}` : '';
}

/** What a call sends: the rest of the input is the query of a GET, and the body, as JSON, of any other; nothing left is an empty record there. */
function requestOf(call, input) {
  const { path, rest, missing, refused } = addressedBy(call.path, input);
  if (call.method === 'GET') return { method: 'GET', path: `${path}${queryOf(rest)}`, missing, refused };
  return { method: call.method, path, body: rest === null ? {} : rest, missing, refused };
}

/** Whether a call has a body: one that is `0`, `false` or an empty text is one. */
const hasBody = (request) => request.body !== undefined;

/** The headers of a connection, from what was typed: a line each, `Name: value`. Lines that are not are told. */
function headersOf(text) {
  const headers = {};
  const problems = [];
  for (const line of text.split('\n').map((one) => one.trim()).filter(Boolean)) {
    const [, name, value] = line.match(/^([A-Za-z0-9!#$%&'*+.^_`|~-]+)\s*:\s*(.*)$/) || [];
    if (name) headers[name] = value;
    else problems.push(line);
  }
  return { headers, problems };
}

/** The headers read back from the browser: a value by its name, each a text; what is not is left out. */
const headersKept = (value) => Object.fromEntries(Object.entries(isRecord(value) ? value : {}).filter(([, one]) => typeof one === 'string'));

/**
 * What a call carries to a target, of what the tab keeps: the token and the headers, when they
 * were saved for that target; nothing of them when they were saved for another, which `withheld`
 * then says. The target is kept where another page of the same origin can rewrite it: what is
 * secret goes where its reader sent it, and nowhere else.
 */
function carriedTo(target, kept) {
  const token = asText(kept.token);
  const headers = headersKept(kept.headers);
  if (kept.target === target) return { token, headers, withheld: false };
  return { token: '', headers: {}, withheld: Boolean(token) || Object.keys(headers).length > 0 };
}

/** Whether a call asks twice before it is sent: it changes data (it is not a GET) on a host that is not this machine. */
function asksTwice(method, target) {
  try {
    return method !== 'GET' && !isLocal(new URL(target).hostname);
  } catch {
    return false;
  }
}

/** What keeps a call from being a call, wherever it would go, as a sentence: a part of the route given as `.` or `..`, which the runner refuses too; nothing otherwise. */
const whyNoCall = (request) => (request.refused.length ? `The route cannot take "." or ".." for ${request.refused.join(', ')}: the call would go elsewhere.` : '');

/** What keeps a call from being sent, as a sentence: a part of the route not given or refused, no target, a target that is none; nothing when it may go. */
function whyNotSent(request, target) {
  if (request.missing.length) return `The route takes ${request.missing.join(', ')} from the input: give it.`;
  if (whyNoCall(request)) return whyNoCall(request);
  return target ? whyNoTarget(target) : 'Say where calls go first: Connection.';
}

/** Why a text is no target, as a sentence: it is no address, or one a page cannot call (`localhost:3000` is an address whose scheme is `localhost:`); nothing when it is one. */
function whyNoTarget(text) {
  try {
    return ['http:', 'https:'].includes(new URL(text).protocol) ? '' : 'A target begins with http:// or https://.';
  } catch {
    return 'The target is not an address.';
  }
}
