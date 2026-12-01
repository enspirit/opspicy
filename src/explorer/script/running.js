// What running one case is made of, apart from the page: the command that runs it in a terminal,
// and how the answer of a run is told in words. Pure: nothing of the page is read, so the same
// text is held by a table of cases outside a browser (it reads copying.js, for the shell).

/**
 * What a server of the explorer says of itself, when an answer is that: a 200 whose record names
 * this specification, the system as a text and the runs it makes as a list. Nothing otherwise:
 * any host may answer 200 at `/api/health`, and a page published there is not served by the explorer.
 */
function healthOf(answer, name) {
  const data = answer && answer.status === 200 ? answer.data : null;
  const told = isRecord(data) && data.name === name && typeof data.target === 'string' && Array.isArray(data.modes) && data.modes.every((mode) => typeof mode === 'string');
  return told ? data : null;
}

/** What a case is, as the runner is narrowed by `ROBUST=`: `no` for an example, `only` for a counterexample, `generated` for one a condition gives. */
function robustOf(entry) {
  if (entry.w.startsWith('example')) return 'no';
  return entry.w.includes('from a condition') ? 'generated' : 'only';
}

/**
 * The command that runs one case, from the entry of the index that tells it (`ctx` is its
 * operation, `n` its `when`, `w` what it is), the `runner` of the document, and the mode of the
 * last run: the fast one is asked when it was the last, or when there has been none. The name of
 * an operation is a text of the specification as its `when` is, and is quoted as one.
 */
function runCommand(entry, runner, lastMode) {
  const fast = lastMode === undefined || lastMode === null || lastMode === 'fast';
  return [`O=${plainWord(entry.ctx)}`, `CASE=${plainWord(entry.n)}`, `ROBUST=${robustOf(entry)}`, ...(fast ? ['FAST=yes'] : []), runner].join(' ');
}

/** Why nothing can be run from this page, as one sentence: it was opened as a file, or it is not served. */
const whyNotServed = (protocol) => (protocol === 'file:' ? 'This page was opened as a file: nothing can be run from it. From a terminal:' : 'This page is not served by the explorer, so nothing can be run from it. From a terminal:');

/** Why a server of the explorer runs no case, as one sentence: nothing told it that the database of the system may be emptied, which a run begins by doing. */
const whyNoRunHere = (host) => `This server runs no case: its configuration does not say that the database of ${host} may be emptied, and a run begins by replacing what it holds. From a terminal, where it may be:`;

/** The result of a run, in a glyph and a word, so that colour is never the only thing that says it. */
function verdictOf(result) {
  if (result === 'passed') return { glyph: '✓', word: 'passed', cls: 'ok' };
  if (result === 'failed') return { glyph: '✗', word: 'failed', cls: 'ko' };
  return { glyph: '✗', word: 'could not be run', cls: 'ko' };
}

/** A time of a run, in seconds, as it reads: `0.04 s`, `1.2 s`, `38 s`. */
function secondsText(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value)) return '';
  if (value < 0.1) return `${Math.round(value * 100) / 100} s`;
  return `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)} s`;
}

/** A body of an answer, as text to read: JSON indented, a text as it is, nothing as nothing. */
function bodyText(body) {
  if (body === null || body === undefined || body === '') return '';
  if (typeof body !== 'string') return JSON.stringify(body, null, 2);
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

/** The mode a run takes: the one asked when the server runs it, else the one it takes when none is asked. */
const modeOfRun = (health, asked) => (health.modes && health.modes.includes(asked) ? asked : health.mode);

/**
 * The command that runs every case, of the suite or of one module: the module is asked by its
 * directory, as the runner narrows a run, and the fast run when it was the last, or when there
 * has been none.
 */
function runsCommand(module, runner, lastMode) {
  const fast = lastMode === undefined || lastMode === null || lastMode === 'fast';
  return [...(module ? [`O=${plainWord(`${module}/`)}`] : []), ...(fast ? ['FAST=yes'] : []), runner].join(' ');
}

/** What a run of many cases has told, before it told anything. */
const runsStart = () => ({ mode: '', total: 0, done: 0, passed: 0, failed: 0, errors: 0, now: '', failures: [], ended: null, broken: '' });

/**
 * What a run of many cases has told, once it told one thing more: what is to be run, the case
 * that is being run, a case that was, with what did not hold when something did not, and the end.
 * What is no message of a run is the server saying it failed: the run is broken, and says so.
 */
function runsTold(told, message) {
  if (!isRecord(message)) return told;
  if (message.is === 'started') return { ...told, mode: String(message.mode || ''), total: Number(message.cases) || 0 };
  if (message.is === 'running') return { ...told, now: String(message.ref || '') };
  if (message.is === 'ran') {
    const result = message.result === 'passed' ? 'passed' : message.result === 'failed' ? 'failed' : 'errors';
    const failures = result === 'passed' ? told.failures : [...told.failures, { ref: String(message.ref || ''), result: message.result, failed: Array.isArray(message.failed) ? message.failed : [] }];
    return { ...told, done: told.done + 1, [result]: told[result] + 1, now: '', failures };
  }
  if (message.is === 'ended') return { ...told, now: '', ended: message };
  return typeof message.refused === 'string' ? { ...told, now: '', broken: message.refused } : told;
}

/**
 * The messages a server sent, a line of JSON each, as they come in pieces that end anywhere: the
 * lines that are whole, and what is kept for the piece that ends the last one. A line that is no
 * JSON is not a message, and is left out.
 */
function runsLines(kept, piece) {
  const lines = (kept + piece).split('\n');
  const rest = lines.pop();
  const messages = [];
  for (const line of lines) {
    try {
      if (line.trim()) messages.push(JSON.parse(line));
    } catch {
      /* not a message */
    }
  }
  return { messages, kept: rest };
}

/** How far a run of many cases is, in words: how many of how many, and how they went. */
function runsWords(told) {
  const went = [`${told.passed} passed`, `${told.failed} failed`, ...(told.errors ? [`${told.errors} could not be run`] : [])];
  return `${told.done} of ${told.total} run · ${went.join(' · ')}`;
}

/** The result of a run of many cases, in a glyph and words: what failed first, since it is what is looked for. */
function runsVerdict(told) {
  const bad = told.failed + told.errors;
  const words = [...(told.failed ? [`${told.failed} failed`] : []), ...(told.errors ? [`${told.errors} could not be run`] : []), `${told.passed} passed`].join(', ');
  return { glyph: bad ? '✗' : '✓', words, cls: bad ? 'ko' : 'ok' };
}

/** What is asked of the server so that it runs what a row names: a module, an operation or a case, by its anchor; the whole suite, by none. */
function runsScope(ref) {
  if (ref.startsWith('module-')) return { module: ref };
  if (ref.startsWith('op-')) return { operation: ref };
  return ref.startsWith('case-') ? { case: ref } : {};
}

/** The cases a run is about to run, by their anchors, as its first message names them under their operations. */
const runsQueued = (message) => (isRecord(message) && Array.isArray(message.operations) ? message.operations.flatMap((one) => (isRecord(one) && Array.isArray(one.cases) ? one.cases.map(String) : [])) : []);

/** How a case stands, in a glyph and a word: what the last run decided of it, or where a run that is under way is with it. */
function caseStanding(state) {
  if (state === 'queued') return { glyph: '·', word: 'queued', cls: 'nr' };
  if (state === 'running') return { glyph: '◌', word: 'running…', cls: 'on' };
  return state === 'passed' || state === 'failed' || state === 'error' ? verdictOf(state) : { glyph: '○', word: 'not run', cls: 'nr' };
}

/**
 * How the cases of a row stand together, from how each does: how many passed and how many did
 * not, of how many, as counts, as shares of a bar and in words. A case that waits for a run, or
 * is being run, is not counted as run: the bar of its row grows again as the run gets to it.
 */
function rowStanding(states) {
  const count = (what) => states.filter((one) => one === what).length;
  const [total, passed, failed, errors] = [states.length, count('passed'), count('failed'), count('error')];
  const ran = passed + failed + errors;
  const share = (of) => (total ? `${Math.round((of / total) * 1000) / 10}%` : '0%');
  const words = [...(failed ? [`${failed} failed`] : []), ...(errors ? [`${errors} could not be run`] : []), `${ran} / ${total}`].join(' · ');
  return { total, passed, bad: failed + errors, ran, busy: states.some((one) => one === 'queued' || one === 'running'), passedShare: share(passed), badShare: share(failed + errors), words };
}

/** What did not hold, as a list of what each says and the clause it is said of: a run tells it so, and the document keeps the sentences alone. */
function failedOf(text) {
  try {
    const kept = JSON.parse(text || '[]');
    return Array.isArray(kept) ? kept.map((one) => (typeof one === 'string' ? { says: one } : one)).filter((one) => isRecord(one) && typeof one.says === 'string') : [];
  } catch {
    return [];
  }
}

/** The time of a case, or of several together, as a column of them reads: in milliseconds under a second, in seconds from there. */
function timeText(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value)) return '';
  return value < 1000 ? `${Math.round(value)} ms` : secondsText(value / 1000);
}
