// A call as a command to copy: curl, with a variable wherever something is secret, and nothing
// else that a shell reads. Pure: what a call is made of is calling.js, and the same text is held
// by a table of cases outside a browser, and by a real shell given the command.

/** The names a secret goes by: those elo-form makes a password field of, and no other for now. */
const SECRET = /password|passwd|secret/i;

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
