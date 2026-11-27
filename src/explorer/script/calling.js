// How a call is made of an input: the parts of the route it fills, what is left to send, and the
// same call as a command to copy, with a placeholder wherever something is secret. Pure: nothing
// of the page is read, so the same text is held by a table of cases outside a browser, where it
// is also checked to address a call as the runner does (notation.ts).

/** The names a secret goes by: those elo-form makes a password field of, and no other for now. */
const SECRET = /password|passwd|secret/i;

/** A host that is this machine: a call that changes data anywhere else asks twice. */
const isLocal = (host) => /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(host) || host.endsWith('.localhost');

/** The path with its parts filled from the input, what is left of the input, and the parts it does not give, which stay as written. */
function addressedBy(path, input) {
  const given = isRecord(input) ? { ...input } : {};
  const missing = [];
  const filled = path.replace(/:(\w+)/g, (all, name) => {
    if (given[name] === undefined || given[name] === null) {
      missing.push(name);
      return all;
    }
    const part = encodeURIComponent(String(given[name]));
    delete given[name];
    return part;
  });
  return { path: filled, rest: input === null || input === undefined ? null : given, missing };
}

/** What is left of the input as a query, for a route that is only read. */
function queryOf(rest) {
  const pairs = Object.entries(rest || {}).filter(([, value]) => value !== undefined && value !== null);
  return pairs.length ? `?${pairs.map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(String(value))}`).join('&')}` : '';
}

/** What a call sends: the rest of the input is the query of a GET, and the body, as JSON, of any other. */
function requestOf(call, input) {
  const { path, rest, missing } = addressedBy(call.path, input);
  if (call.method === 'GET') return { method: 'GET', path: `${path}${queryOf(rest)}`, missing };
  return { method: call.method, path, body: rest || {}, missing };
}

/** A name, as the variable a command reads it from: `x-api-key` is `$X_API_KEY`. */
const variableOf = (name) => `$${name.replace(/[^A-Za-z0-9]+/g, '_').toUpperCase()}`;

/** Whether a value holds something under a name a secret goes by. */
const holdsSecret = (value) => (Array.isArray(value) ? value.some(holdsSecret) : isRecord(value) && Object.entries(value).some(([name, one]) => (SECRET.test(name) && typeof one === 'string') || holdsSecret(one)));

/** The same value, with a variable in place of each secret: a command that is copied holds none. */
function masked(value) {
  if (Array.isArray(value)) return value.map(masked);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([name, one]) => [name, SECRET.test(name) && typeof one === 'string' ? variableOf(name) : masked(one)]));
}

/** A text as one word of a shell that reads nothing in it: single quotes, and `'\''` for a quote inside. */
const plainWord = (text) => `'${text.replace(/'/g, "'\\''")}'`;

/** A text as one word of a shell, in which each `$NAME` is still read by the shell. */
const shellWord = (text) =>
  text
    .split(/(\$[A-Z][A-Z0-9_]*)/)
    .map((piece, at) => (at % 2 ? `"${piece}"` : piece ? plainWord(piece) : ''))
    .join('');

/**
 * The call as a curl command. Nothing secret is in it: the token is `$TOKEN`, the value of each
 * other header a variable named after it, and so is each secret of the input. No target is `$TARGET`.
 */
function curlOf(call, input, connection) {
  const request = requestOf(call, masked(input));
  const url = `${connection.target || '$TARGET'}${request.path.replace(/%24([A-Z][A-Z0-9_]*)/g, '$$$1')}`;
  const headers = ['Accept: application/json', ...(connection.token ? ['Authorization: Bearer $TOKEN'] : []), ...connection.headers.map((name) => `${name}: ${variableOf(name)}`), ...(request.body ? ['Content-Type: application/json'] : [])];
  const body = request.body ? [`-d ${shellWord(JSON.stringify(request.body))}`] : [];
  return [`curl -X ${request.method} ${shellWord(url)}`, ...headers.map((header) => `-H ${shellWord(header)}`), ...body].join(' \\\n  ');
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

/** What keeps a call from being sent, as a sentence: a part of the route not given, no target, a target that is no address; nothing when it may go. */
function whyNotSent(request, target) {
  if (request.missing.length) return `The route takes ${request.missing.join(', ')} from the input: give it.`;
  if (!target) return 'Say where calls go first: Connection.';
  try {
    new URL(target);
    return '';
  } catch {
    return 'The target is not an address.';
  }
}
