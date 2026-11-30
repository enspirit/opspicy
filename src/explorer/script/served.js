// Whether the page is served: by the server of the explorer, which answers a few calls from the
// same origin (running a case, calling an operation, saving the review). The page finds out by
// asking `api/health` once, when it came over http(s); a file asks nothing. The API is asked
// beside the page, `api/…` from where it is, so that an explorer served under a path of a larger
// site (`/spec/`) asks its own server there, and not whatever is at the root. What it answers
// (`name`, `target`, `protected`, `modes`, `mode`) is kept, and `opspicy:served` tells when it is
// known. A page that is not served says so with nothing, and reads as it always did.

let health = null;

/**
 * How long the server is given to answer, in milliseconds: its health at once, a call or the
 * review in the time one takes, a run in the time of the longest case. One that has not answered
 * by then is told as one that does not answer: nothing on the page waits for ever.
 */
const WAITS = { health: 4_000, call: 60_000, review: 15_000, run: 600_000 };

/** What the server said of itself; nothing when the page is not served, or while it is not known. */
const served = () => health;

/** What the server answered: its status and its JSON (nothing when it was not JSON); nothing at all when it did not answer, or not within the time it is given. */
async function serverFetch(path, init, within) {
  try {
    const response = await fetch(path, { ...init, signal: AbortSignal.timeout(within) });
    let data = null;
    try {
      data = await response.json();
    } catch {
      /* not JSON */
    }
    return { status: response.status, data };
  } catch {
    return null;
  }
}

/** Asked once; settled when it is known whether the page is served, with the answer or with nothing. */
const servedKnown = (async () => {
  if (!/^https?:$/.test(location.protocol)) return null;
  const answer = await serverFetch('api/health', {}, WAITS.health);
  health = healthOf(answer, META.name);
  document.dispatchEvent(new Event('opspicy:served'));
  return health;
})();

/** The host of the system the suite runs against, as the server says it. */
const servedHost = () => {
  try {
    return health ? new URL(health.target).host : '';
  } catch {
    return '';
  }
};
