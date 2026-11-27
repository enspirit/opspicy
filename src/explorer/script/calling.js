// How a call is made of an input: the parts of the route it fills, what is left to send, and the
// same call as a command to copy, with a placeholder wherever something is secret. Pure: nothing
// of the page is read, so the same text is held by a table of cases outside a browser, where it
// is also checked to address a call as the runner does (notation.ts).

/** The names a secret goes by: those elo-form makes a password field of, and no other for now. */
const SECRET = /password|passwd|secret/i;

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

/**
 * A name, as the variable a command reads it from: `x-api-key` is `X_API_KEY`. A shell reads a
 * letter or `_` first, then letters, digits and `_`: a name that begins with a digit begins with
 * `_` (`9-lives` is `_9_LIVES`, since `$9` is something else), and one with no letter and no
 * digit is `VALUE`.
 */
function variableOf(name) {
  const word = name.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase();
  if (!/[A-Z0-9]/.test(word)) return 'VALUE';
  return /^[A-Z_]/.test(word) ? word : `_${word}`;
}

/**
 * A mark none of the texts holds. Where a command reads a variable is said with it while the
 * command is put together (`opspicy.0.TOKEN.`), so that what the command wrote itself is told
 * from what a value happens to say: a `$HOME` typed in a field is a text, not a variable.
 */
function markFor(...texts) {
  let n = 0;
  while (texts.some((text) => text.includes(`opspicy.${n}.`))) n += 1;
  return `opspicy.${n}.`;
}

/** Where a variable stands in a text of the command, until the command is written; `bare` where what it stands for is no text, and takes no quotes of JSON. */
const standsFor = (mark, name, bare = false) => `${mark}${bare ? 'bare.' : ''}${variableOf(name)}.`;

/**
 * The same value, with the place of a variable where each secret was: a command that is copied
 * holds none. Under a name a secret goes by, everything is one: a text, a number, a yes or a no,
 * and each of them down a list or a record, its variable named after the way to it (the second
 * of `apiSecrets` is `APISECRETS_1`, the `next` of `password` is `PASSWORD_NEXT`).
 */
function masked(value, mark, under = '') {
  if (Array.isArray(value)) return value.map((one, at) => masked(one, mark, under && `${under}_${at}`));
  if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, masked(one, mark, under ? `${under}_${name}` : SECRET.test(name) ? name : '')]));
  if (!under || value === null || value === undefined) return value;
  return standsFor(mark, under, typeof value !== 'string');
}

/** A text of the command, in which a variable that stands for no text has lost the quotes JSON gave its place: the shell gives a number as one. */
const unquoted = (text, mark) => text.replace(new RegExp(`"?${mark.replace(/\./g, '\\.')}bare\\.([A-Z0-9_]+\\.)"?`, 'g'), `${mark}$1`);

/** A text as one word of a shell that reads nothing in it: single quotes, and `'\''` for a quote inside. */
const plainWord = (text) => `'${text.replace(/'/g, "'\\''")}'`;

/** A text as one word of a shell, which reads a variable where the mark says one stands (`"$NAME"`) and nothing anywhere else: no `$`, no backtick, no quote. */
const shellWord = (text, mark) =>
  text
    .split(new RegExp(`${mark.replace(/\./g, '\\.')}([A-Z0-9_]+)\\.`))
    .map((piece, at) => (at % 2 ? `"$${piece}"` : piece ? plainWord(piece) : ''))
    .join('');

/**
 * The call as a curl command. Nothing secret is in it: the token is `$TOKEN`, the value of each
 * other header a variable named after it, and so is each secret of the input. No target is
 * `$TARGET`. Those are all the shell reads in it: the mark is one the call itself, as it would be
 * sent, does not hold.
 */
function curlOf(call, input, connection) {
  const sent = requestOf(call, input);
  const mark = markFor(connection.target, connection.headers.join('\n'), sent.path, JSON.stringify(sent.body) || '');
  const word = (text) => shellWord(unquoted(text, mark), mark);
  const request = requestOf(call, masked(input, mark));
  const url = `${connection.target || standsFor(mark, 'TARGET')}${request.path}`;
  const headers = ['Accept: application/json', ...(connection.token ? [`Authorization: Bearer ${standsFor(mark, 'TOKEN')}`] : []), ...connection.headers.map((name) => `${name}: ${standsFor(mark, name)}`), ...(hasBody(request) ? ['Content-Type: application/json'] : [])];
  const body = hasBody(request) ? [`-d ${word(JSON.stringify(request.body))}`] : [];
  return [`curl -X ${request.method} ${word(url)}`, ...headers.map((header) => `-H ${word(header)}`), ...body].join(' \\\n  ');
}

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

/** What keeps a call from being sent, as a sentence: a part of the route not given or refused, no target, a target that is no address; nothing when it may go. */
function whyNotSent(request, target) {
  if (request.missing.length) return `The route takes ${request.missing.join(', ')} from the input: give it.`;
  if (whyNoCall(request)) return whyNoCall(request);
  if (!target) return 'Say where calls go first: Connection.';
  try {
    new URL(target);
    return '';
  } catch {
    return 'The target is not an address.';
  }
}
